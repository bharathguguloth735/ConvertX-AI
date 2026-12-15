"""
ConvertXAI — API Audit Trail & Payload Logging Middleware
Provides structured, SOC2/GDPR-compliant audit logging for API requests and responses
with enterprise-grade recursive redaction of sensitive credentials and PII.
"""

import json
import time
from typing import Any, List, Set

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, StreamingResponse

from app.config import settings
from app.core.logging import get_logger
from app.security.rate_limiter import extract_client_ip

logger = get_logger("convertxai.audit")

# Sensitive keys to redact unconditionally (case-insensitive)
SENSITIVE_KEYS: Set[str] = {
    "password",
    "current_password",
    "new_password",
    "confirm_password",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "app_secret_key",
    "jwt_secret",
    "stripe_secret_key",
    "stripe_webhook_secret",
    "turnstile_secret_key",
    "client_secret",
    "google_client_secret",
    "facebook_client_secret",
    "ai_api_key",
    "api_key",
    "authorization",
    "cookie",
    "set-cookie",
    "credit_card",
    "card_number",
    "cvv",
    "cvc",
    "ssn",
    "pin",
}


def redact_sensitive_data(data: Any) -> Any:
    """
    Recursively sanitize objects, dictionaries, and lists, replacing any sensitive
    keys or values with '[REDACTED]'.
    """
    if isinstance(data, dict):
        sanitized = {}
        for key, value in data.items():
            key_lower = str(key).lower().replace("-", "_")
            if any(sensitive in key_lower for sensitive in SENSITIVE_KEYS):
                sanitized[key] = "[REDACTED]"
            elif isinstance(value, (dict, list)):
                sanitized[key] = redact_sensitive_data(value)
            elif isinstance(value, str) and ("bearer " in value.lower() or len(value) > 2000):
                sanitized[key] = "[REDACTED_OR_TRUNCATED]"
            else:
                sanitized[key] = value
        return sanitized
    elif isinstance(data, list):
        return [redact_sensitive_data(item) for item in data]
    return data


class AuditTrailMiddleware(BaseHTTPMiddleware):
    """
    Enterprise audit trail middleware that logs sanitized request and response
    payloads for administrative, compliance, and forensic analysis.
    """

    EXCLUDED_PATHS = {
        "/health",
        "/health/live",
        "/health/ready",
        "/api/health",
        "/api/health/live",
        "/metrics",
        "/docs",
        "/redoc",
        "/openapi.json",
        "/favicon.ico",
    }

    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip audit logging for health checks and documentation endpoints
        path = request.url.path
        if any(path.startswith(exc) for exc in self.EXCLUDED_PATHS):
            return await call_next(request)

        if not getattr(settings, "audit_log_payloads", True):
            return await call_next(request)

        start_time = time.perf_counter()
        client_ip = extract_client_ip(request)
        request_id = getattr(request.state, "request_id", request.headers.get("X-Request-ID", "unknown"))

        # Extract sanitized request body
        sanitized_request_payload: Any = None
        content_type = request.headers.get("content-type", "").lower()
        max_bytes = getattr(settings, "audit_log_max_payload_bytes", 8192)

        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            if "application/json" in content_type:
                try:
                    body_bytes = await request.body()

                    # Replay body stream for downstream handlers
                    async def receive():
                        return {"type": "http.request", "body": body_bytes}

                    request = Request(request.scope, receive)

                    if len(body_bytes) <= max_bytes:
                        raw_json = json.loads(body_bytes.decode("utf-8", errors="replace"))
                        sanitized_request_payload = redact_sensitive_data(raw_json)
                    else:
                        sanitized_request_payload = {
                            "_meta": f"Payload size ({len(body_bytes)} bytes) exceeds max audit limit ({max_bytes} bytes)"
                        }
                except Exception:
                    sanitized_request_payload = {"_error": "Failed to decode JSON request payload"}
            elif "multipart/form-data" in content_type:
                sanitized_request_payload = {
                    "_type": "multipart/form-data",
                    "_note": "Binary upload omitted from audit log",
                }
            elif "application/x-www-form-urlencoded" in content_type:
                try:
                    body_bytes = await request.body()

                    async def receive():
                        return {"type": "http.request", "body": body_bytes}

                    request = Request(request.scope, receive)
                    sanitized_request_payload = {"_type": "form-urlencoded", "_length": len(body_bytes)}
                except Exception:
                    pass
            else:
                sanitized_request_payload = {"_type": content_type or "unknown"}

        # Attempt to extract user identifier if token is present
        user_id = "anonymous"
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
            try:
                from app.security.auth import decode_token

                payload = decode_token(token)
                user_id = payload.get("sub", "anonymous")
            except Exception:
                pass

        # Execute downstream pipeline
        response = await call_next(request)

        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

        # Inspect response if JSON and within size bounds
        sanitized_response_payload: Any = None
        resp_content_type = response.headers.get("content-type", "").lower()

        # Only capture response body for non-streaming small JSON responses
        if "application/json" in resp_content_type and not isinstance(response, StreamingResponse):
            try:
                # Read response chunks
                resp_body_chunks = [chunk async for chunk in response.body_iterator]
                response.body_iterator = _async_chunk_iterator(resp_body_chunks)
                full_resp_body = b"".join(resp_body_chunks)

                if len(full_resp_body) <= max_bytes:
                    parsed_resp = json.loads(full_resp_body.decode("utf-8", errors="replace"))
                    sanitized_response_payload = redact_sensitive_data(parsed_resp)
                else:
                    sanitized_response_payload = {
                        "_meta": f"Response size ({len(full_resp_body)} bytes) exceeds max audit limit"
                    }
            except Exception:
                sanitized_response_payload = None

        # Emit audit trail structured event
        logger.info(
            "api_audit_trail",
            request_id=request_id,
            client_ip=client_ip,
            user_id=user_id,
            method=request.method,
            path=path,
            status_code=response.status_code,
            duration_ms=duration_ms,
            request_payload=sanitized_request_payload,
            response_payload=sanitized_response_payload,
        )

        return response


async def _async_chunk_iterator(chunks: List[bytes]):
    for chunk in chunks:
        yield chunk
