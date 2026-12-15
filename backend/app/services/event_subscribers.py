"""
ConvertXAI — Built-In Domain Event Subscribers
Wires decoupled consumers onto the CloudEvents EventBus:
1. WebSocket Fan-Out: bridges `ai.convertx.job.*` events to connected WebSockets.
2. Webhook Dispatch: enqueues signed developer webhooks for terminal domain events.
3. Structured Audit Telemetry: records all published CloudEvents in observability logs.
"""

from __future__ import annotations

import logging
from typing import Dict

from app.core.event_bus import CloudEvent, EventBus, EventTypes, event_bus

logger = logging.getLogger("convertxai.event_subscribers")

_WEBHOOK_EVENT_MAP: Dict[str, str] = {
    EventTypes.JOB_COMPLETED: "job.completed",
    EventTypes.JOB_FAILED: "job.failed",
    EventTypes.BATCH_COMPLETED: "batch.completed",
    EventTypes.BATCH_FAILED: "batch.failed",
    EventTypes.PAYMENT_VERIFIED: "payment.verified",
}


async def _handle_job_websocket_fanout(event: CloudEvent) -> None:
    """Forward CloudEvent job progress/state changes to local WebSocket connections."""
    from app.services.websocket_manager import job_progress_manager

    data = event.data or {}
    if data.get("skip_ws"):
        return
    job_id = str(data.get("job_id") or event.subject or "")
    if not job_id:
        return

    status = str(data.get("status") or event.type.rsplit(".", 1)[-1])
    payload = {
        "job_id": job_id,
        "id": job_id,
        "status": status,
        "progress": data.get("progress", 100 if status == "completed" else 0),
        "done": data.get("done", status in ("completed", "failed", "cancelled")),
        "output_file_id": data.get("output_file_id"),
        "error_message": data.get("error_message"),
        "result": data.get("result"),
        "event_id": event.id,
        "event_type": event.type,
    }
    await job_progress_manager.broadcast_to_job(job_id, payload)


def _handle_webhook_dispatch_sync(event: CloudEvent) -> None:
    """Enqueue developer webhooks cleanly from terminal CloudEvents."""
    webhook_event = _WEBHOOK_EVENT_MAP.get(event.type)
    if not webhook_event:
        return

    data = event.data or {}
    user_id = data.get("user_id")
    if not user_id or data.get("skip_webhook"):
        return

    payload = {k: v for k, v in data.items() if k not in ("user_id", "skip_webhook")}
    try:
        from app.workers.webhook_tasks import dispatch_webhook_task

        dispatch_webhook_task.delay(str(user_id), webhook_event, payload)
    except Exception as exc:
        logger.warning("Failed to enqueue webhook task for %s: %s", webhook_event, exc)


def _handle_event_telemetry_sync(event: CloudEvent) -> None:
    """Emit structured observability telemetry for every CloudEvent."""
    try:
        from app.utils.observability import log_event

        log_event(
            event.type,
            cloud_event_id=event.id,
            source=event.source,
            subject=event.subject,
            correlation_id=event.correlation_id,
        )
    except Exception:
        pass


_PUSH_NOTIFICATION_TITLES: Dict[str, tuple[str, str]] = {
    EventTypes.JOB_COMPLETED: ("Job Completed", "success"),
    EventTypes.JOB_FAILED: ("Job Failed", "error"),
    EventTypes.BATCH_COMPLETED: ("Batch Processing Complete", "success"),
    EventTypes.BATCH_FAILED: ("Batch Processing Failed", "error"),
    EventTypes.PAYMENT_VERIFIED: ("Subscription Upgraded", "success"),
    EventTypes.AUTH_USER_REGISTERED: ("Welcome to ConvertXAI", "info"),
}


async def _handle_user_push_notification(event: CloudEvent) -> None:
    """Deliver persistent & real-time WebSocket push notifications on key domain CloudEvents."""
    meta = _PUSH_NOTIFICATION_TITLES.get(event.type)
    if not meta:
        return

    data = event.data or {}
    user_id = data.get("user_id")
    if not user_id:
        return

    from app.services.notification_service import create_and_push_notification

    title, severity = meta
    tool_label = data.get("tool_type") or "conversion"
    action_url = "/dashboard/subscription"
    if event.type == EventTypes.JOB_COMPLETED:
        message = f"Your {tool_label} job finished and is ready to download."
        action_url = "/dashboard/files"
    elif event.type == EventTypes.JOB_FAILED:
        err = data.get("error_message") or "Unexpected processing error"
        message = f"Your {tool_label} job failed: {str(err)[:140]}"
        action_url = "/dashboard/files"
    elif event.type == EventTypes.BATCH_COMPLETED:
        count = data.get("processed_files", 0)
        message = f"Batch conversion complete ({count} files packaged)."
        action_url = "/dashboard/files"
    elif event.type == EventTypes.BATCH_FAILED:
        message = f"Batch processing failed: {str(data.get('error_message') or 'Unknown error')[:140]}"
        action_url = "/dashboard/files"
    elif event.type == EventTypes.AUTH_USER_REGISTERED:
        message = "Your account is active with 20 free AI credits to explore all tools."
        action_url = "/tools"
    else:
        plan = str(data.get("plan", "pro")).upper()
        message = f"Your {plan} plan payment is verified and active."

    output_file_id = data.get("output_file_id")
    if output_file_id:
        action_url = "/dashboard/files"

    await create_and_push_notification(
        user_id=str(user_id),
        title=title,
        message=message,
        severity=severity,
        event_type=event.type,
        notification_id=event.id,
        job_id=data.get("job_id") or event.subject,
        output_file_id=output_file_id,
        action_url=action_url,
        timestamp=event.time,
    )


def register_default_event_subscribers(bus: EventBus = event_bus) -> None:
    """Idempotently register all default platform event subscribers."""
    bus.subscribe(
        "ai.convertx.job.*",
        _handle_job_websocket_fanout,
        name="websocket_job_fanout",
        scope="all",
    )
    for event_type in _PUSH_NOTIFICATION_TITLES:
        bus.subscribe(
            event_type,
            _handle_user_push_notification,
            name="user_ws_push_notifier",
            scope="all",
        )
    for event_type in _WEBHOOK_EVENT_MAP:
        bus.subscribe(
            event_type,
            _handle_webhook_dispatch_sync,
            name="developer_webhook_dispatcher",
            scope="local",
        )
    bus.subscribe(
        "*",
        _handle_event_telemetry_sync,
        name="telemetry_event_logger",
        scope="all",
    )
