"""Tests for workspace Gmail invitation dispatch, preview, inbox, resend, cancel, accept, and decline (Not Interested)."""

import uuid
from unittest.mock import AsyncMock, patch

import pytest
from app.config import settings
from app.database import AsyncSessionLocal, create_tables
from app.models.core import SubscriptionPlan, User, UserNotification, UserRole
from app.security.auth import create_access_token, hash_password
from app.services.email.email_service import EmailService
from sqlalchemy import select


@pytest.mark.asyncio
async def test_email_service_rejects_placeholder_smtp_credentials():
    svc = EmailService()
    with (
        patch.object(settings, "smtp_host", "smtp.gmail.com"),
        patch.object(settings, "smtp_user", "REPLACE_WITH_SMTP_USER"),
        patch.object(settings, "smtp_password", "REPLACE_WITH_SMTP_PASSWORD"),
    ):
        assert svc.is_configured is False
        res = await svc.verify_smtp_connection()
        assert res["connected"] is False
        assert "smtp credentials missing" in res["message"].lower()


@pytest.mark.asyncio
async def test_workspace_invitation_full_lifecycle_accept_decline_resend_cancel(
    async_client,
    sync_db,
    mock_user,
    auth_headers,
):
    await create_tables()

    # Create a separate recipient user account so we also test in-app notifications & inbox
    recip_uid = uuid.uuid4().hex[:10]
    recipient = User(
        id=f"usr_rec_{recip_uid}",
        email=f"invitee_{recip_uid}@gmail.com",
        username=f"invitee_{recip_uid}",
        hashed_password=hash_password("StrongPassword123!"),
        full_name="Invited Collaborator",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
        is_email_verified=True,
    )
    sync_db.add(recipient)
    sync_db.commit()
    sync_db.refresh(recipient)

    recip_token = create_access_token({"sub": recipient.id, "email": recipient.email, "role": recipient.role})
    recip_headers = {"Authorization": f"Bearer {recip_token}"}

    # 1. Owner creates a workspace
    ws_res = await async_client.post(
        "/api/workspaces",
        json={"name": f"Gmail Team {recip_uid}"},
        headers=auth_headers,
    )
    assert ws_res.status_code in (200, 201)
    ws_id = ws_res.json()["workspace"]["id"]

    # 2. Invite when email succeeds -> returns email_sent=True + Not Interested/Accept links + notification
    with patch(
        "app.services.email.email_service.email_service.send_workspace_invitation",
        new=AsyncMock(return_value={"success": True, "message": "Email dispatched"}),
    ) as mock_send:
        inv1_res = await async_client.post(
            f"/api/workspaces/{ws_id}/invites",
            json={"email": recipient.email, "role": "member"},
            headers=auth_headers,
        )
        assert inv1_res.status_code in (200, 201)
        inv1_body = inv1_res.json()
        assert inv1_body["email_sent"] is True
        assert inv1_body["email_error"] is None
        assert "action=accept" in inv1_body["accept_url"]
        assert "action=decline" in inv1_body["decline_url"]
        token1 = inv1_body["invite"]["token"]
        inv1_id = inv1_body["invite"]["id"]
        mock_send.assert_awaited_once()

    # Recipient received persistent in-app notification
    recip_notifs = await async_client.get("/api/jobs/notifications", headers=recip_headers)
    assert recip_notifs.status_code == 200
    assert any("/workspace/invite?token=" in (n.get("action_url") or "") for n in recip_notifs.json()["items"])

    # 3. Public preview endpoint (unauthenticated) returns full metadata
    prev_res = await async_client.get(
        "/api/workspaces/invites/preview",
        params={"token": token1},
    )
    assert prev_res.status_code == 200
    prev_body = prev_res.json()
    assert prev_body["invited_email"] == recipient.email
    assert prev_body["status"] == "pending"
    assert prev_body["workspace_id"] == ws_id

    # 4. Recipient sees invite in /api/workspaces/invites/mine
    mine_res = await async_client.get("/api/workspaces/invites/mine", headers=recip_headers)
    assert mine_res.status_code == 200
    assert any(item["invite_token"] == token1 for item in mine_res.json()["items"])

    # 5. Owner resends invitation email cleanly
    with patch(
        "app.services.email.email_service.email_service.send_workspace_invitation",
        new=AsyncMock(return_value={"success": True, "message": "Email dispatched"}),
    ) as mock_resend:
        resend_res = await async_client.post(
            f"/api/workspaces/{ws_id}/invites/{inv1_id}/resend",
            headers=auth_headers,
        )
        assert resend_res.status_code == 200
        assert resend_res.json()["email_sent"] is True
        mock_resend.assert_awaited_once()

    # 6. Receiver clicks "Not Interested" (public POST /invites/decline without auth!)
    decline_res = await async_client.post(
        "/api/workspaces/invites/decline",
        json={"invite_token": token1},
    )
    assert decline_res.status_code == 200
    assert decline_res.json()["status"] == "declined"

    # Reserved seat was released and invite disappeared from recipient inbox
    ws_detail = await async_client.get(f"/api/workspaces/{ws_id}", headers=auth_headers)
    assert ws_detail.status_code == 200
    assert ws_detail.json()["workspace"]["pending_invites_count"] == 0

    mine_after_decline = await async_client.get("/api/workspaces/invites/mine", headers=recip_headers)
    assert not any(item["invite_token"] == token1 for item in mine_after_decline.json()["items"])

    # Owner received in-app notification about Not Interested response
    async with AsyncSessionLocal() as db:
        owner_notifs = (
            (await db.execute(select(UserNotification).where(UserNotification.user_id == mock_user.id))).scalars().all()
        )
        assert any(
            "declined" in (n.event_type or "").lower() or "not interested" in (n.message or "").lower()
            for n in owner_notifs
        )

    # 7. Invite when SMTP is failing honestly returns email_sent=False + error, and owner can cancel invite
    with patch(
        "app.services.email.email_service.email_service.send_workspace_invitation",
        new=AsyncMock(return_value={"success": False, "error": "SMTP not configured"}),
    ):
        inv2_res = await async_client.post(
            f"/api/workspaces/{ws_id}/invites",
            json={"email": recipient.email, "role": "viewer"},
            headers=auth_headers,
        )
        assert inv2_res.status_code in (200, 201)
        inv2_body = inv2_res.json()
        assert inv2_body["email_sent"] is False
        assert inv2_body["email_error"] == "SMTP not configured"
        inv2_id = inv2_body["invite"]["id"]

    cancel_res = await async_client.delete(
        f"/api/workspaces/{ws_id}/invites/{inv2_id}",
        headers=auth_headers,
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["success"] is True

    # 8. Third invite -> receiver accepts via POST /invites/accept and becomes member
    with patch(
        "app.services.email.email_service.email_service.send_workspace_invitation",
        new=AsyncMock(return_value={"success": True, "message": "Email dispatched"}),
    ):
        inv3_res = await async_client.post(
            f"/api/workspaces/{ws_id}/invites",
            json={"email": recipient.email, "role": "admin"},
            headers=auth_headers,
        )
        assert inv3_res.status_code in (200, 201)
        token3 = inv3_res.json()["invite"]["token"]

    accept_res = await async_client.post(
        "/api/workspaces/invites/accept",
        json={"invite_token": token3},
        headers=recip_headers,
    )
    assert accept_res.status_code == 200
    assert accept_res.json()["workspace_id"] == ws_id
    assert accept_res.json()["role"] == "admin"

    recip_ws = await async_client.get("/api/workspaces", headers=recip_headers)
    assert recip_ws.status_code == 200
    assert any(w["id"] == ws_id for w in recip_ws.json()["workspaces"])


@pytest.mark.asyncio
async def test_email_service_handles_gmail_app_password_spaces_and_local_admin_fallback():
    svc = EmailService()
    with (
        patch.object(settings, "smtp_host", "smtp.gmail.com"),
        patch.object(settings, "smtp_user", "real.owner@gmail.com"),
        patch.object(settings, "smtp_password", "abcd efgh ijkl mnop"),
        patch.object(settings, "first_admin_email", "admin@convertxai.local"),
    ):
        assert svc.is_configured is True
        assert svc._normalized_smtp_password() == "abcdefghijklmnop"
        assert svc._resolve_admin_recipient() == "real.owner@gmail.com"
