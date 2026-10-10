"""
DocuFlow AI — Webhook Dispatch Service
Sends signed HTTP POST requests to configured developer webhook endpoints.
"""
import hmac
import hashlib
import json
import logging
import httpx
from datetime import datetime, timezone

logger = logging.getLogger("docuflow.webhooks")


def generate_webhook_signature(payload: str, secret: str) -> str:
    """Generate an HMAC SHA-256 signature for the webhook payload."""
    return hmac.new(
        secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()


def dispatch_webhook_sync(db, user_id: str, event_type: str, payload_data: dict) -> bool:
    """
    Synchronously query webhook endpoints for a user and dispatch the event.
    Designed to be called from a Celery worker.
    """
    from app.models import WebhookEndpoint
    
    # Wrap in standard event envelope
    event_payload = {
        "event": event_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "data": payload_data
    }
    payload_str = json.dumps(event_payload, separators=(',', ':'))

    endpoints = db.query(WebhookEndpoint).filter(
        WebhookEndpoint.user_id == user_id,
        WebhookEndpoint.is_active == True
    ).all()

    if not endpoints:
        return False

    success_count = 0
    with httpx.Client(timeout=10.0) as client:
        for endpoint in endpoints:
            # Check if this endpoint is subscribed to this event
            subscribed_events = [e.strip() for e in endpoint.events.split(",")]
            if "*" not in subscribed_events and event_type not in subscribed_events:
                continue

            signature = generate_webhook_signature(payload_str, endpoint.secret)
            headers = {
                "Content-Type": "application/json",
                "X-DocuFlow-Signature": signature,
                "X-DocuFlow-Event": event_type,
                "User-Agent": "DocuFlow-Webhook-Dispatcher/1.0"
            }

            try:
                response = client.post(endpoint.url, content=payload_str, headers=headers)
                response.raise_for_status()
                logger.info(f"Webhook delivered to {endpoint.url} for event {event_type}")
                success_count += 1
            except Exception as e:
                logger.error(f"Failed to deliver webhook to {endpoint.url}: {str(e)}")
                # We could implement a Dead Letter Queue or Retry logic here in a real production app.

    return success_count > 0
