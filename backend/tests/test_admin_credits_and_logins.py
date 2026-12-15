"""Tests for Admin AI Credits visibility, adjustments, and persistent Login / Failed Login tracking."""

import uuid

import pytest
from app.database import AsyncSessionLocal, create_tables
from app.models.core import AIRequest, AuditLog, SubscriptionPlan, User, UserRole
from app.security.auth import hash_password
from app.services.ai_credits import _guest_store_lock, _load_guest_store
from sqlalchemy import desc, select


@pytest.mark.asyncio
async def test_login_attempts_persistence_and_admin_listing(
    async_client,
    sync_db,
    mock_user,
    auth_headers,
    admin_auth_headers,
):
    await create_tables()

    # Non-admin users must not access admin login logs
    forbidden_res = await async_client.get(
        "/api/admin/security/login-attempts",
        headers=auth_headers,
    )
    assert forbidden_res.status_code == 403

    unknown_email = f"missing_{uuid.uuid4().hex[:8]}@example.com"
    inactive_email = f"disabled_{uuid.uuid4().hex[:8]}@example.com"
    inactive_user = User(
        id=f"inact_{uuid.uuid4().hex[:10]}",
        email=inactive_email,
        username=f"disabled_{uuid.uuid4().hex[:8]}",
        hashed_password=hash_password("DisabledPass123!"),
        full_name="Disabled Test Account",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=False,
        is_email_verified=True,
    )
    sync_db.add(inactive_user)
    sync_db.commit()

    # 1. Unknown account attempt -> 401 + logged as failed / unknown_account
    res_unknown = await async_client.post(
        "/api/auth/login",
        json={"email": unknown_email, "password": "WrongPassword1!"},
        headers={"X-Forwarded-For": "198.51.100.77", "User-Agent": "ProbeBot/2.0"},
    )
    assert res_unknown.status_code == 401

    # 2. Valid account with wrong password -> 401 + logged as failed / invalid_password
    res_wrong = await async_client.post(
        "/api/auth/login",
        json={"email": mock_user.email, "password": "WrongPassword1!"},
        headers={"X-Forwarded-For": "203.0.113.55", "User-Agent": "ChromeTest/128.0"},
    )
    assert res_wrong.status_code == 401

    # 3. Deactivated account with right password -> 400 + logged as failed / account_disabled
    res_disabled = await async_client.post(
        "/api/auth/login",
        json={"email": inactive_email, "password": "DisabledPass123!"},
        headers={"X-Forwarded-For": "203.0.113.88", "User-Agent": "EdgeTest/128.0"},
    )
    assert res_disabled.status_code == 400

    # 4. Valid login -> 200 + logged as success
    res_ok = await async_client.post(
        "/api/auth/login",
        json={"email": mock_user.email, "password": "StrongPassword123!"},
        headers={"X-Forwarded-For": "192.0.2.10", "User-Agent": "FirefoxTest/128.0"},
    )
    assert res_ok.status_code == 200

    # Check failed logins filter via Admin endpoint
    failed_res = await async_client.get(
        "/api/admin/security/login-attempts",
        params={"status": "failed", "search": unknown_email},
        headers=admin_auth_headers,
    )
    assert failed_res.status_code == 200
    failed_data = failed_res.json()
    assert failed_data["total"] >= 1
    first_unknown = failed_data["items"][0]
    assert first_unknown["identifier"] == unknown_email
    assert first_unknown["status"] == "failed"
    assert first_unknown["failure_reason"] == "unknown_account"
    assert first_unknown["ip_address"] == "198.51.100.77"
    assert first_unknown["user_id"] is None

    # Check invalid password failure for mock_user
    wrong_pw_res = await async_client.get(
        "/api/admin/security/login-attempts",
        params={"status": "failed", "search": mock_user.email},
        headers=admin_auth_headers,
    )
    assert wrong_pw_res.status_code == 200
    wrong_items = wrong_pw_res.json()["items"]
    assert any(
        item["failure_reason"] == "invalid_password" and item["matched_username"] == mock_user.username
        for item in wrong_items
    )

    # Check disabled failure
    disabled_res = await async_client.get(
        "/api/admin/security/login-attempts",
        params={"status": "failed", "search": inactive_email},
        headers=admin_auth_headers,
    )
    assert disabled_res.status_code == 200
    assert any(item["failure_reason"] == "account_disabled" for item in disabled_res.json()["items"])

    # Check success filter + overall summary
    success_res = await async_client.get(
        "/api/admin/security/login-attempts",
        params={"status": "success", "search": mock_user.email},
        headers=admin_auth_headers,
    )
    assert success_res.status_code == 200
    success_data = success_res.json()
    assert success_data["summary"]["success_count"] >= 1
    assert success_data["summary"]["failed_count"] >= 3
    assert success_data["summary"]["unique_failed_ips"] >= 1
    assert any(item["matched_username"] == mock_user.username for item in success_data["items"])


@pytest.mark.asyncio
async def test_admin_credits_overview_and_user_credit_adjustment(
    async_client,
    sync_db,
    mock_user,
    auth_headers,
    admin_auth_headers,
):
    await create_tables()

    # Non-admin users must not access admin credit endpoints
    forbidden = await async_client.get("/api/admin/credits/overview", headers=auth_headers)
    assert forbidden.status_code == 403

    mock_user.ai_requests_used = 15
    sync_db.add(
        AIRequest(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            request_type="summarize:2cr",
            prompt="Summarize Q4 board memo",
            response="Consumed 2 AI credits",
        )
    )
    sync_db.commit()

    temp_guest_sid = f"gt_test_{uuid.uuid4().hex[:8]}"
    with _guest_store_lock:
        store = _load_guest_store()
        store[temp_guest_sid] = {
            "sid": temp_guest_sid,
            "upload_used": True,
            "questions_used": 1,
            "processes_completed": 1,
            "uploaded_doc_ids": ["doc_1"],
            "last_process": "ask_document",
            "updated_at": "2026-11-28T10:30:00+00:00",
        }

    try:
        overview_res = await async_client.get(
            "/api/admin/credits/overview",
            params={"search": mock_user.email},
            headers=admin_auth_headers,
        )
        assert overview_res.status_code == 200
        payload = overview_res.json()

        assert payload["summary"]["total_credits_consumed"] >= 15
        assert payload["summary"]["guest_trials_total"] >= 1
        assert len(payload["users"]) == 1
        u_row = payload["users"][0]
        assert u_row["id"] == mock_user.id
        assert u_row["credits_used"] == 15
        assert u_row["credits_limit"] == 500  # pro plan limit
        assert u_row["credits_remaining"] == 485

        assert any(
            act["user_id"] == mock_user.id and act["process"] == "summarize" and act["credits"] == 2
            for act in payload["recent_activity"]
        )
        assert any(g["sid"] == temp_guest_sid and g["exhausted"] is True for g in payload["guest_trials"])

        # Refund 5 credits (15 -> 10 used)
        refund_res = await async_client.patch(
            f"/api/admin/credits/users/{mock_user.id}",
            json={"action": "refund_credits", "amount": 5, "reason": "Support credit refund"},
            headers=admin_auth_headers,
        )
        assert refund_res.status_code == 200
        assert refund_res.json()["new_used"] == 10
        assert refund_res.json()["user"]["credits_remaining"] == 490

        # Reset credits (10 -> 0 used)
        reset_res = await async_client.patch(
            f"/api/admin/credits/users/{mock_user.id}",
            json={"action": "reset", "amount": 0, "reason": "Admin cycle reset"},
            headers=admin_auth_headers,
        )
        assert reset_res.status_code == 200
        assert reset_res.json()["new_used"] == 0

        async with AsyncSessionLocal() as db:
            audit_row = (
                (
                    await db.execute(
                        select(AuditLog)
                        .where(AuditLog.action == "ADMIN_UPDATE_USER_CREDITS")
                        .order_by(desc(AuditLog.created_at))
                    )
                )
                .scalars()
                .first()
            )
            assert audit_row is not None
            assert mock_user.email in (audit_row.details or "")
    finally:
        with _guest_store_lock:
            store = _load_guest_store()
            store.pop(temp_guest_sid, None)
