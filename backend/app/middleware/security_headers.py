"""ConvertXAI — Strict Security Headers with Dynamic CSP Nonce Middleware."""

import secrets

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforce strict security headers across all API responses with dynamic CSP nonces."""

    async def dispatch(self, request: Request, call_next):
        nonce = secrets.token_urlsafe(16)
        request.state.csp_nonce = nonce

        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()"
        response.headers["X-CSP-Nonce"] = nonce
        response.headers["Reporting-Endpoints"] = 'csp-endpoint="/api/security/csp-report"'

        is_inline_file_preview = request.url.path.startswith(
            ("/api/files/download/", "/api/social/file/")
        ) and request.query_params.get("inline", "").lower() in ("1", "true", "yes")

        if "content-security-policy" in response.headers:
            # Preserve stricter per-route CSP headers (e.g., sandbox on file downloads)
            pass
        elif request.url.path in ("/docs", "/redoc", "/openapi.json"):
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; "
                f"script-src 'self' 'nonce-{nonce}' 'unsafe-eval' https://cdn.jsdelivr.net; "
                f"style-src 'self' 'nonce-{nonce}' https://cdn.jsdelivr.net https://fonts.googleapis.com; "
                "img-src 'self' data: https:; "
                "font-src 'self' https://fonts.gstatic.com data:; "
                "connect-src 'self' ws: wss: https:; "
                "worker-src 'self' blob:; "
                "frame-ancestors 'self'; "
                "report-uri /api/security/csp-report; "
                "report-to csp-endpoint;"
            )
        elif is_inline_file_preview:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self' blob: data:; "
                "img-src 'self' blob: data: https:; "
                "media-src 'self' blob: data:; "
                "object-src 'self' blob: data:; "
                "worker-src 'self' blob:; "
                "frame-ancestors 'self'; "
                "base-uri 'self'; "
                "form-action 'self';"
            )
        else:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; "
                f"script-src 'self' 'nonce-{nonce}' https://checkout.razorpay.com https://js.razorpay.com https://js.stripe.com; "
                f"style-src 'self' 'nonce-{nonce}' https://fonts.googleapis.com; "
                "img-src 'self' data: https:; "
                "font-src 'self' https://fonts.gstatic.com; "
                "connect-src 'self' ws: wss: https:; "
                "frame-src https://api.razorpay.com https://checkout.razorpay.com https://js.stripe.com; "
                "frame-ancestors 'self'; "
                "object-src 'none'; "
                "base-uri 'self'; "
                "form-action 'self'; "
                "report-uri /api/security/csp-report; "
                "report-to csp-endpoint;"
            )
        if settings.app_env in ("production", "staging") or settings.is_production or settings.enforce_https:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"
        return response
