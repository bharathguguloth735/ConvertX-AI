"""Tests for persistent DB notifications, REST HTTP hydration, read/clear, and PDF studio notifications."""

import uuid

import pytest
from app.database import AsyncSessionLocal, create_tables
from app.models.core import UserNotification
from app.services.notification_service import create_and_push_notification
from sqlalchemy import select


@pytest.mark.asyncio
async def test_user_notifications_persist_and_sync_across_rest(
    async_client,
    mock_user,
    auth_headers,
):
    await create_tables()

    notif_id = f"ntf_{uuid.uuid4().hex[:10]}"
    await create_and_push_notification(
        user_id=mock_user.id,
        title="PDF Edited & Flattened",
        message="contract_signed.pdf is ready for download.",
        severity="success",
        event_type="pdf.sign_and_fill.completed",
        notification_id=notif_id,
        action_url="/dashboard/files",
    )

    # HTTP GET loads persisted notification even without WebSocket
    list_res = await async_client.get("/api/jobs/notifications", headers=auth_headers)
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["unread_count"] >= 1
    assert any(item["id"] == notif_id and item["read"] is False for item in body["items"])

    # Mark single notification read persists to DB
    read_one = await async_client.post(f"/api/jobs/notifications/{notif_id}/read", headers=auth_headers)
    assert read_one.status_code == 200
    assert read_one.json()["updated"] >= 1

    async with AsyncSessionLocal() as db:
        row = (await db.execute(select(UserNotification).where(UserNotification.id == notif_id))).scalar_one_or_none()
        assert row is not None
        assert row.is_read is True

    # Clear all removes DB rows cleanly
    clear_res = await async_client.delete("/api/jobs/notifications", headers=auth_headers)
    assert clear_res.status_code == 200
    assert clear_res.json()["deleted"] >= 1

    after_res = await async_client.get("/api/jobs/notifications", headers=auth_headers)
    assert after_res.status_code == 200
    assert after_res.json()["unread_count"] == 0
    assert not any(item["id"] == notif_id for item in after_res.json()["items"])
