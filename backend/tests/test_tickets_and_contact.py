"""Tests for short CNAI-XXXXX ticket IDs, complaint/compliance email delivery, tracking lookup, and admin replies."""

import re
from unittest.mock import AsyncMock, patch
from urllib.parse import quote

import pytest
from app.database import AsyncSessionLocal, create_tables
from app.models.core import SupportTicket, UserNotification
from sqlalchemy import select


@pytest.mark.asyncio
async def test_contact_complaint_generates_cnai_5digit_id_and_tracks_flexibly(
    async_client,
    mock_user,
    auth_headers,
):
    await create_tables()

    # 1. Submit Complaint & Compliance Report when email delivery succeeds
    with (
        patch(
            "app.services.email.email_service.EmailService.send_contact_confirmation_email",
            new=AsyncMock(return_value={"success": True, "message": "Sent"}),
        ) as mock_conf,
        patch(
            "app.services.email.email_service.EmailService.send_admin_contact_alert",
            new=AsyncMock(return_value={"success": True, "message": "Sent"}),
        ) as mock_alert,
    ):
        res = await async_client.post(
            "/api/contact",
            json={
                "name": "Compliance Receiver",
                "email": mock_user.email,
                "subject": "Complaint & Compliance Report",
                "message": "Please verify compliance retention details for our workspace.",
            },
        )
        assert res.status_code == 200
        body = res.json()
        tid = body["ticket_id"]
        assert re.fullmatch(r"CNAI-\d{5}", tid)
        assert body["confirmation_sent"] is True
        assert body["confirmation_error"] is None
        assert body["admin_alert_sent"] is True
        mock_conf.assert_awaited_once()
        mock_alert.assert_awaited_once()

    digits = tid.split("-", 1)[1]

    # 2. Verify flexible public tracking variants + complaint priority escalation
    for variant in (tid, quote(f"#{tid}", safe=""), f"CNAI{digits}", digits):
        track = await async_client.get(f"/api/contact/ticket/{variant}")
        assert track.status_code == 200
        t_data = track.json()["ticket"]
        assert t_data["id"] == tid
        assert t_data["priority"] == "high"

    # 3. Submit when SMTP fails -> confirmation_sent=False honestly reported
    with (
        patch(
            "app.services.email.email_service.EmailService.send_contact_confirmation_email",
            new=AsyncMock(return_value={"success": False, "error": "SMTP not configured"}),
        ),
        patch(
            "app.services.email.email_service.EmailService.send_admin_contact_alert",
            new=AsyncMock(return_value={"success": False, "error": "SMTP not configured"}),
        ),
    ):
        fail_res = await async_client.post(
            "/api/contact",
            json={
                "name": "Offline Test",
                "email": mock_user.email,
                "subject": "Complaint follow-up",
                "message": "Testing honest email status reporting.",
            },
        )
        assert fail_res.status_code == 200
        fail_body = fail_res.json()
        assert re.fullmatch(r"CNAI-\d{5}", fail_body["ticket_id"])
        assert fail_body["confirmation_sent"] is False
        assert fail_body["confirmation_error"] == "SMTP not configured"


@pytest.mark.asyncio
async def test_admin_ticket_reply_and_status_updates_email_receiver_and_notify_user(
    async_client,
    sync_db,
    mock_user,
    admin_auth_headers,
):
    await create_tables()

    ticket = SupportTicket(
        user_id=mock_user.id,
        user_email=mock_user.email,
        user_name="Receiver Name",
        subject="Complaint & Compliance Report",
        message="Need official compliance update.",
        status="open",
        priority="high",
    )
    sync_db.add(ticket)
    sync_db.commit()
    sync_db.refresh(ticket)
    assert re.fullmatch(r"CNAI-\d{5}", ticket.id)

    # 1. Status update sends email + returns email_sent=True
    with patch(
        "app.services.email.email_service.email_service.send_ticket_reply_notification",
        new=AsyncMock(return_value={"success": True, "message": "Sent"}),
    ) as mock_reply_mail:
        st_res = await async_client.patch(
            f"/api/admin/tickets/{ticket.id}/status",
            json={"status": "in_progress", "notify_user": True},
            headers=admin_auth_headers,
        )
        assert st_res.status_code == 200
        assert st_res.json()["email_sent"] is True
        mock_reply_mail.assert_awaited_once()

    # 2. Admin reply sends email + reports honest error if SMTP fails
    with patch(
        "app.services.email.email_service.email_service.send_ticket_reply_notification",
        new=AsyncMock(return_value={"success": False, "error": "SMTP blocked"}),
    ) as mock_fail_mail:
        rep_res = await async_client.post(
            f"/api/admin/tickets/{ticket.id}/reply",
            json={"reply": "Compliance review completed.", "status": "resolved", "notify_user": True},
            headers=admin_auth_headers,
        )
        assert rep_res.status_code == 200
        rep_body = rep_res.json()
        assert rep_body["status"] == "resolved"
        assert rep_body["email_sent"] is False
        assert rep_body["email_error"] == "SMTP blocked"
        mock_fail_mail.assert_awaited_once()

    # 3. Registered receiver received persisted in-app notifications
    async with AsyncSessionLocal() as db:
        notifs = (
            (await db.execute(select(UserNotification).where(UserNotification.user_id == mock_user.id))).scalars().all()
        )
        assert any(ticket.id in (n.title or "") for n in notifs)


@pytest.mark.asyncio
async def test_unconfigured_email_never_exposes_smtp_secrets_or_env(
    async_client,
):
    """When SMTP credentials are missing/placeholders, public API must never expose .env or SMTP_USER/SMTP_PASSWORD."""
    await create_tables()
    from app.config import settings
    from app.services.email.email_service import EmailService

    real_svc = EmailService()
    with (
        patch("app.api.contact.get_email_service", return_value=real_svc),
        patch.object(settings, "testing", False),
        patch.dict("os.environ", {"convertxai_TESTING": ""}, clear=False),
        patch.object(settings, "smtp_host", "smtp.gmail.com"),
        patch.object(settings, "smtp_user", "REPLACE_WITH_SMTP_USER"),
        patch.object(settings, "smtp_password", "REPLACE_WITH_NEW_ROTATED_APP_PASSWORD"),
    ):
        res = await async_client.post(
            "/api/contact",
            json={
                "name": "Security Check User",
                "email": "sec_check@gmail.com",
                "subject": "Complaint / Compliance Report",
                "message": "Ensuring error output never exposes server secrets.",
            },
        )
        assert res.status_code == 200
        raw_text = res.text.lower()
        for forbidden in (".env", "smtp_user", "smtp_password", "app password", "gmail smtp", "badcredentials"):
            assert forbidden not in raw_text

        body = res.json()
        assert re.fullmatch(r"CNAI-\d{5}", body["ticket_id"])
        assert body["confirmation_sent"] is False
        assert "email sending failed" in body["message"].lower()
        assert "regret the inconvenience" in body["message"].lower()
        assert "email sending failed" in (body["confirmation_error"] or "").lower()
