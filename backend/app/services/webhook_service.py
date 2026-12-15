"""
ConvertXAI — Webhook Dispatch Service
Sends signed HTTP POST requests to configured developer webhook endpoints.
"""

import hashlib
import hmac
import json
import logging
from datetime import datetime, timezone

import httpx

logger = logging.getLogger("convertxai.webhooks")


def generate_webhook_signature(payload: str, secret: str) -> str:
    """Generate an HMAC SHA-256 signature for the webhook payload."""
    return hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()


def dispatch_webhook_sync(db, user_id: str, event_type: str, payload_data: dict) -> bool:
    """
    Synchronously query webhook endpoints for a user and dispatch the event.
    Designed to be called from a Celery worker.
    """
    from app.models import WebhookEndpoint

    # Wrap in standard event envelope
    event_payload = {"event": event_type, "timestamp": datetime.now(timezone.utc).isoformat(), "data": payload_data}
    payload_str = json.dumps(event_payload, separators=(",", ":"))

    endpoints = (
        db.query(WebhookEndpoint).filter(WebhookEndpoint.user_id == user_id, WebhookEndpoint.is_active == True).all()
    )

    if not endpoints:
        return False

    success_count = 0
    from app.security.url_safety import validate_external_url

    with httpx.Client(timeout=10.0, follow_redirects=False) as client:
        for endpoint in endpoints:
            # Check if this endpoint is subscribed to this event
            subscribed_events = [e.strip() for e in endpoint.events.split(",")]
            if "*" not in subscribed_events and event_type not in subscribed_events:
                continue

            try:
                safe_url = validate_external_url(endpoint.url, allow_http=True, resolve_dns=True)
            except ValueError as exc:
                logger.warning(f"Blocked unsafe webhook destination {endpoint.url}: {exc}")
                continue

            signature = generate_webhook_signature(payload_str, endpoint.secret)
            headers = {
                "Content-Type": "application/json",
                "X-ConvertXAI-Signature": signature,
                "X-ConvertXAI-Event": event_type,
                "User-Agent": "ConvertXAI-Webhook-Dispatcher/1.0",
            }

            try:
                response = client.post(safe_url, content=payload_str, headers=headers)
                response.raise_for_status()
                logger.info(f"Webhook delivered to {safe_url} for event {event_type}")
                success_count += 1
            except Exception as e:
                logger.error(f"Failed to deliver webhook to {endpoint.url}: {str(e)}")
                # We could implement a Dead Letter Queue or Retry logic here in a real production app.

    return success_count > 0
