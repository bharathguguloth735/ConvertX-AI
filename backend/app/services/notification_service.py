"""
ConvertXAI — Persistent User Notification Service
Stores in-app notifications in the database and fans them out in real time
over connected user WebSockets via `job_progress_manager`.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.core import UserNotification
from app.services.websocket_manager import job_progress_manager

logger = logging.getLogger("convertxai.notifications")


def _to_utc_iso(dt: Optional[datetime]) -> str:
    if not dt:
        return datetime.now(timezone.utc).isoformat()
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat()
    return dt.astimezone(timezone.utc).isoformat()


def serialize_notification(row: UserNotification) -> Dict[str, Any]:
    """Serialize a `UserNotification` DB model to the frontend push payload schema."""
    return {
        "id": row.id,
        "event_type": row.event_type,
        "title": row.title,
        "message": row.message,
        "severity": row.severity,
        "job_id": row.job_id,
        "output_file_id": row.output_file_id,
        "action_url": row.action_url,
        "timestamp": _to_utc_iso(row.created_at),
        "read": bool(row.is_read),
    }


async def create_and_push_notification(
    *,
    user_id: str,
    title: str,
    message: str,
    severity: str = "info",
    event_type: str = "system.notification",
    notification_id: Optional[str] = None,
    job_id: Optional[str] = None,
    output_file_id: Optional[str] = None,
    action_url: Optional[str] = None,
    timestamp: Optional[str] = None,
) -> Dict[str, Any]:
    """Persist a user notification cleanly in DB and push it over live WebSockets."""
    uid = str(user_id or "").strip()
    nid = str(notification_id or uuid.uuid4())
    now = datetime.now(timezone.utc)
    payload: Dict[str, Any] = {
        "id": nid,
        "event_type": event_type[:120],
        "title": title[:200],
        "message": message[:1000],
        "severity": severity[:20],
        "job_id": job_id,
        "output_file_id": output_file_id,
        "action_url": action_url[:255] if action_url else None,
        "timestamp": timestamp or now.isoformat(),
        "read": False,
    }
    if not uid or uid.startswith("guest"):
        return payload

    try:
        async with AsyncSessionLocal() as db:
            existing = (
                await db.execute(select(UserNotification).where(UserNotification.id == nid))
            ).scalar_one_or_none()
            if existing is None:
                db.add(
                    UserNotification(
                        id=nid,
                        user_id=uid,
                        event_type=payload["event_type"],
                        title=payload["title"],
                        message=payload["message"],
                        severity=payload["severity"],
                        job_id=job_id,
                        output_file_id=output_file_id,
                        action_url=payload["action_url"],
                        is_read=False,
                        created_at=now.replace(tzinfo=None),
                    )
                )
                await db.commit()
    except Exception as exc:
        logger.debug("Could not persist user notification %s for %s: %s", nid, uid, exc)

    await job_progress_manager.notify_user(uid, payload)
    return payload


async def fetch_user_notifications(
    db: Optional[AsyncSession],
    user_id: str,
    limit: int = 50,
) -> List[Dict[str, Any]]:
    """Load merged notifications from persistent DB storage and live in-memory buffer."""
    uid = str(user_id or "").strip()
    if not uid or uid.startswith("guest"):
        return []

    items_by_id: Dict[str, Dict[str, Any]] = {}
    ordered: List[Dict[str, Any]] = []

    try:
        if db is not None:
            res = await db.execute(
                select(UserNotification)
                .where(UserNotification.user_id == uid)
                .order_by(desc(UserNotification.created_at))
                .limit(limit)
            )
            for row in res.scalars().all():
                serialized = serialize_notification(row)
                items_by_id[serialized["id"]] = serialized
                ordered.append(serialized)
        else:
            async with AsyncSessionLocal() as temp_db:
                res = await temp_db.execute(
                    select(UserNotification)
                    .where(UserNotification.user_id == uid)
                    .order_by(desc(UserNotification.created_at))
                    .limit(limit)
                )
                for row in res.scalars().all():
                    serialized = serialize_notification(row)
                    items_by_id[serialized["id"]] = serialized
                    ordered.append(serialized)
    except Exception as exc:
        logger.debug("Failed reading DB notifications for %s: %s", uid, exc)

    for mem_item in job_progress_manager.get_user_notifications(uid):
        mid = str(mem_item.get("id") or "")
        if not mid:
            continue
        if mid not in items_by_id:
            items_by_id[mid] = mem_item
            ordered.append(mem_item)
        elif mem_item.get("read"):
            items_by_id[mid]["read"] = True

    ordered.sort(key=lambda item: str(item.get("timestamp") or ""), reverse=True)
    return ordered[:limit]


async def mark_notifications_read(
    db: AsyncSession,
    user_id: str,
    notification_id: Optional[str] = None,
) -> int:
    """Mark one or all notifications as read across DB and live WebSocket memory buffer."""
    uid = str(user_id or "").strip()
    mem_updated = job_progress_manager.mark_notification_read(uid, notification_id)
    db_updated = 0
    try:
        stmt = (
            update(UserNotification)
            .where(UserNotification.user_id == uid, UserNotification.is_read == False)  # noqa: E712
            .values(is_read=True)
        )
        if notification_id:
            stmt = stmt.where(UserNotification.id == notification_id)
        res = await db.execute(stmt)
        db_updated = int(res.rowcount or 0)
        await db.commit()
    except Exception as exc:
        logger.debug("Failed marking DB notifications read for %s: %s", uid, exc)
    return max(db_updated, mem_updated)


async def clear_user_notifications(db: AsyncSession, user_id: str) -> int:
    """Clear all notifications for a user across DB and live memory buffer."""
    uid = str(user_id or "").strip()
    job_progress_manager.clear_user_notifications(uid)
    deleted = 0
    try:
        res = await db.execute(delete(UserNotification).where(UserNotification.user_id == uid))
        deleted = int(res.rowcount or 0)
        await db.commit()
    except Exception as exc:
        logger.debug("Failed clearing DB notifications for %s: %s", uid, exc)
    return deleted
