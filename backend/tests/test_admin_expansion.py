"""
ConvertXAI — Integration and Unit Tests for Admin Panel Expansion (Phase 2)
Tests: Support Tickets, Tool Management, Security Center, and System Settings.
"""

import uuid

import pytest
from app.api.admin import (
    IPBanRequest,
    SystemSettingsUpdate,
    TicketReplyRequest,
    TicketStatusUpdate,
    ToolUpdateRequest,
    add_ip_ban,
    get_security_overview,
    get_system_settings,
    list_admin_tools,
    list_ip_bans,
    list_security_sessions,
    list_support_tickets,
    remove_ip_ban,
    reply_ticket,
    revoke_security_session,
    update_admin_tool,
    update_system_settings,
    update_ticket_status,
)
from app.database import AsyncSessionLocal, create_tables
from app.models.core import Session, SubscriptionPlan, SupportTicket, User, UserRole
from app.security.auth import hash_password


async def get_test_admin() -> User:
    await create_tables()
    admin_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        admin = User(
            id=admin_id,
            email=f"admin_{uuid.uuid4().hex[:6]}@convertxai.com",
            username=f"admin_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("AdminPass123!"),
            role=UserRole.ADMIN.value,
            plan=SubscriptionPlan.ENTERPRISE.value,
            is_active=True,
        )
        db.add(admin)
        await db.commit()
        await db.refresh(admin)
        return admin


@pytest.mark.asyncio
async def test_support_tickets_lifecycle():
    admin = await get_test_admin()
    async with AsyncSessionLocal() as db:
        # Seed test tickets for lifecycle test using short CNAI-XXXXX IDs
        ticket1 = SupportTicket(
            user_id=admin.id,
            user_email=admin.email,
            user_name="Admin User",
            subject="Test Inquiry",
            priority="normal",
            status="open",
            message="Need help with document conversions.",
        )
        ticket2 = SupportTicket(
            user_id=admin.id,
            user_email=admin.email,
            user_name="Admin User",
            subject="Quota issue",
            priority="high",
            status="in_progress",
            message="Batch limit hit.",
        )
        ticket3 = SupportTicket(
            user_id=admin.id,
            user_email=admin.email,
            user_name="Admin User",
            subject="Bug report",
            priority="low",
            status="resolved",
            message="Issue resolved.",
        )
        db.add_all([ticket1, ticket2, ticket3])
        await db.commit()

        # 1. List tickets (triggers demo seed if empty)
        res = await list_support_tickets(page=1, per_page=10, _=admin, db=db)
        assert res["total"] >= 3
        ticket_id = res["items"][0]["id"]

        # 2. Update status and priority
        update_req = TicketStatusUpdate(status="resolved", priority="urgent")
        updated = await update_ticket_status(ticket_id, update_req, admin=admin, db=db)
        assert updated["status"] == "resolved"
        assert updated["priority"] == "urgent"

        # 3. Add admin reply
        reply_req = TicketReplyRequest(reply="We verified your quota and reset your batch limits.")
        replied = await reply_ticket(ticket_id, reply_req, admin=admin, db=db)
        assert replied["status"] == "in_progress"
        assert "verified your quota" in replied["admin_notes"]


@pytest.mark.asyncio
async def test_tool_management_toggle():
    admin = await get_test_admin()
    async with AsyncSessionLocal() as db:
        # 1. List tools
        res = await list_admin_tools(_=admin)
        assert res["total"] >= 20
        assert any(t["id"] == "pdf-merge" for t in res["items"])

        # 2. Toggle tool availability
        update_req = ToolUpdateRequest(enabled=False, min_plan="enterprise")
        updated = await update_admin_tool("pdf-merge", update_req, admin=admin, db=db)
        assert updated["tool"]["enabled"] is False
        assert updated["tool"]["min_plan"] == "enterprise"

        # Re-enable
        reset_req = ToolUpdateRequest(enabled=True, min_plan="free")
        reset = await update_admin_tool("pdf-merge", reset_req, admin=admin, db=db)
        assert reset["tool"]["enabled"] is True


@pytest.mark.asyncio
async def test_security_center_sessions_and_ip_bans():
    admin = await get_test_admin()
    async with AsyncSessionLocal() as db:
        # Create a session for admin
        sess_id = str(uuid.uuid4())
        session = Session(
            id=sess_id,
            user_id=admin.id,
            refresh_token="test_token",
            ip_address="192.168.1.100",
            user_agent="PyTest TestClient",
            expires_at=admin.created_at,
        )
        db.add(session)
        await db.commit()

        # 1. Get security overview
        overview = await get_security_overview(_=admin, db=db)
        assert overview["active_sessions"] >= 1

        # 2. List sessions
        sessions_res = await list_security_sessions(page=1, per_page=10, _=admin, db=db)
        assert any(s["id"] == sess_id for s in sessions_res["items"])

        # 3. Revoke session
        revoked = await revoke_security_session(sess_id, admin=admin, db=db)
        assert revoked["message"] == "Session terminated successfully"

        # 4. IP Ban lifecycle
        test_ip = f"203.0.113.{uuid.uuid4().int % 250}"
        ban_req = IPBanRequest(ip_address=test_ip, reason="Automated bot attack")
        banned = await add_ip_ban(ban_req, admin=admin, db=db)
        assert banned["ip_address"] == test_ip

        # List bans
        bans = await list_ip_bans(_=admin, db=db)
        assert any(b["ip_address"] == test_ip for b in bans)

        # Unban
        unbanned = await remove_ip_ban(test_ip, admin=admin, db=db)
        assert "unbanned" in unbanned["message"]


@pytest.mark.asyncio
async def test_system_settings_retrieval_and_update():
    admin = await get_test_admin()
    async with AsyncSessionLocal() as db:
        # 1. Get settings
        settings_res = await get_system_settings(admin=admin)
        assert "storage_provider" in settings_res
        assert "ai_provider" in settings_res

        # 2. Update settings
        update_req = SystemSettingsUpdate(max_upload_size_mb=250, banner_message="Scheduled maintenance tonight")
        updated = await update_system_settings(update_req, admin=admin, db=db)
        assert updated["settings"]["max_upload_size_mb"] == 250
        assert updated["settings"]["banner_message"] == "Scheduled maintenance tonight"


@pytest.mark.asyncio
async def test_tool_registry_canonical_ids_and_download_gating():
    from app.models import SubscriptionPlan, User, UserRole
    from app.security.plan_limits import check_tool_access, check_tool_operational
    from app.services.tool_registry import resolve_tool_id, tool_registry
    from fastapi import HTTPException

    # Canonical IDs align with frontend catalog + resolve legacy aliases
    assert resolve_tool_id("ai-ask-document") == "ask-document"
    assert resolve_tool_id("ai-invoice") == "invoice-ai"
    assert resolve_tool_id("ai-resume") == "resume-ai"
    assert resolve_tool_id("social-downloader") == "social-media-downloader"
    assert resolve_tool_id("batch_convert") == "batch-converter"

    tools_by_id = {t["id"]: t for t in tool_registry.get_all_tools()}
    assert "ask-document" in tools_by_id
    assert "invoice-ai" in tools_by_id
    assert "social-media-downloader" in tools_by_id

    free_user = User(
        id="free_u",
        email="free@test.com",
        username="freeu",
        hashed_password="x",
        role=UserRole.USER,
        plan=SubscriptionPlan.FREE,
        is_active=True,
    )
    pro_user = User(
        id="pro_u",
        email="pro@test.com",
        username="prou",
        hashed_password="x",
        role=UserRole.USER,
        plan=SubscriptionPlan.PRO,
        is_active=True,
    )

    # Processing check stays open on enabled pro tool; download access requires Pro
    check_tool_operational(free_user, "batch-converter")
    with pytest.raises(HTTPException) as exc_info:
        check_tool_access(free_user, "batch-converter")
    assert exc_info.value.status_code == 403
    check_tool_access(pro_user, "batch-converter")

    # Individual maintenance mode persists across get_all_tools reads and can be restored
    try:
        tool_registry.update_tool("pdf-split", {"maintenance_mode": True, "maintenance_reason": "Upgrade test"})
        reloaded = {t["id"]: t for t in tool_registry.get_all_tools()}
        assert reloaded["pdf-split"]["maintenance_mode"] is True
        with pytest.raises(HTTPException) as maint_exc:
            check_tool_operational(free_user, "pdf-split")
        assert maint_exc.value.status_code == 503
    finally:
        tool_registry.update_tool("pdf-split", {"maintenance_mode": False, "maintenance_reason": ""})


@pytest.mark.asyncio
async def test_admin_analytics_aggregation_supports_datetime_and_postgres_safe_queries(
    mock_admin, admin_auth_headers, async_client
):
    """Analytics endpoint avoids dialect-specific func.substr(timestamp) errors and populates trends accurately."""
    from datetime import datetime, timezone

    from app.api.admin_system import _to_date_key
    from app.models.core import PaymentTransaction
    from app.models.student import StudentVerification

    aware_dt = datetime(2026, 12, 17, 19, 30, 0, tzinfo=timezone.utc)
    naive_dt = datetime(2026, 12, 17, 12, 0, 0)
    assert _to_date_key(aware_dt, "%Y-%m-%d") == "2026-12-17"
    assert _to_date_key(naive_dt, "%Y-%m") == "2026-12"
    assert _to_date_key("2026-12-17 19:30:00", "%Y-%m-%d") == "2026-12-17"

    async with AsyncSessionLocal() as db:
        db.add(
            PaymentTransaction(
                id=str(uuid.uuid4()),
                order_id=f"ORD_{uuid.uuid4().hex[:8]}",
                transaction_id=f"TXN_{uuid.uuid4().hex[:8]}",
                user_id=mock_admin.id,
                plan="pro",
                amount=499.0,
                currency="INR",
                payment_method="upi",
                payment_status="success",
            )
        )
        db.add(
            StudentVerification(
                id=str(uuid.uuid4()),
                user_id=mock_admin.id,
                student_name="Test Scholar",
                college_name="Osmania University",
                student_id_number=f"OSM_{uuid.uuid4().hex[:6]}",
                id_card_filename="id.png",
                id_card_path="student_ids/id.png",
                ai_confidence_score=0.85,
                status="approved",
            )
        )
        await db.commit()

    res = await async_client.get("/api/admin/analytics?refresh=true", headers=admin_auth_headers)
    assert res.status_code == 200
    payload = res.json()
    assert payload["users"]["total"] >= 1
    assert len(payload["users"]["daily_trend"]) == 30
    assert len(payload["users"]["monthly_trend"]) == 12
    assert payload["revenue"]["gross_revenue"] >= 499.0
    assert payload["students"]["active_verified"] >= 1


@pytest.mark.asyncio
async def test_admin_payments_records_and_filters_success_and_failed_transactions(
    mock_user, auth_headers, mock_admin, admin_auth_headers, async_client
):
    """Failed payments record cleanly without upgrading the user, coexist with retries, and filter in /admin/payments."""
    order_res = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "pro", "billing_name": "Retry Tester", "billing_email": mock_user.email},
    )
    assert order_res.status_code == 200
    order_data = order_res.json()

    # 1. Record a gateway failure for that order
    fail_txn_id = f"pay_fail_{uuid.uuid4().hex[:10]}"
    fail_res = await async_client.post(
        "/api/payments/record-failure",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "transaction_id": fail_txn_id,
            "plan_id": "pro",
            "amount": 499.0,
            "currency": "INR",
            "payment_method": "Razorpay",
            "billing_name": "Retry Tester",
            "billing_email": mock_user.email,
            "error_code": "BAD_REQUEST_ERROR",
            "error_description": "Insufficient balance in account",
            "error_reason": "payment_failed",
        },
    )
    assert fail_res.status_code == 200
    assert fail_res.json()["status"] == "failed"

    # 2. Retry succeeds on the exact same order_id without IntegrityError
    ok_txn_id = f"pay_ok_{uuid.uuid4().hex[:10]}"
    ok_res = await async_client.post(
        "/api/payments/verify",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "order_token": order_data["order_token"],
            "transaction_id": ok_txn_id,
            "plan_id": "pro",
            "amount": 499.0,
            "payment_method": "Razorpay",
            "billing_name": "Retry Tester",
            "billing_email": mock_user.email,
        },
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["success"] is True

    # 3. Webhook payment.failed also records failed attempt instead of marking success
    wh_fail_txn = f"pay_whfail_{uuid.uuid4().hex[:10]}"
    wh_res = await async_client.post(
        "/api/payments/webhook",
        json={
            "event": "payment.failed",
            "payload": {
                "payment": {
                    "entity": {
                        "id": wh_fail_txn,
                        "order_id": f"order_{uuid.uuid4().hex[:8]}",
                        "amount": 199900,
                        "currency": "INR",
                        "method": "upi",
                        "status": "failed",
                        "error_code": "GATEWAY_ERROR",
                        "error_description": "UPI bank timeout",
                        "notes": {"plan_id": "business", "billing_email": "wh@example.com"},
                    }
                }
            },
        },
    )
    assert wh_res.status_code == 200
    assert wh_res.json()["status"] == "recorded_failure"

    # 4. Admin /payments lists All, Success, Failed, and supports ?status= filter
    all_res = await async_client.get("/api/admin/payments", headers=admin_auth_headers)
    assert all_res.status_code == 200
    all_payload = all_res.json()
    assert all_payload["summary"]["success"] >= 1
    assert all_payload["summary"]["failed"] >= 2
    assert all_payload["summary"]["all"] >= all_payload["summary"]["success"] + all_payload["summary"]["failed"]
    txn_ids_all = {item["transaction_id"] for item in all_payload["items"]}
    assert fail_txn_id in txn_ids_all
    assert ok_txn_id in txn_ids_all
    assert wh_fail_txn in txn_ids_all

    failed_only = await async_client.get("/api/admin/payments?status=failed", headers=admin_auth_headers)
    assert failed_only.status_code == 200
    failed_items = failed_only.json()["items"]
    assert all(item["status"] == "failed" for item in failed_items)
    assert any(item["transaction_id"] == fail_txn_id for item in failed_items)

    success_only = await async_client.get("/api/admin/payments?status=success", headers=admin_auth_headers)
    assert success_only.status_code == 200
    success_items = success_only.json()["items"]
    assert all(item["status"] == "success" for item in success_items)
    assert any(item["transaction_id"] == ok_txn_id for item in success_items)


@pytest.mark.asyncio
async def test_admin_jobs_returns_real_summary_and_handles_empty_or_queued_jobs(
    mock_admin, admin_auth_headers, async_client
):
    """GET /api/admin/jobs returns real status summary counts and supports status filtering without fake rows."""
    res = await async_client.get("/api/admin/jobs", headers=admin_auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data["items"], list)
    assert set(data["summary"].keys()) >= {"all", "pending", "processing", "completed", "failed"}
    assert data["total"] == data["summary"]["all"]

    # Also verify pdf_convert_task parses JSON-string options cleanly without AttributeError
    import json

    from app.models.core import ProcessingJob
    from app.services.storage.storage_service import storage
    from app.workers.pdf_tasks import pdf_convert_task

    called = {"storage": False}

    def _fake_download(_path: str) -> bytes:
        called["storage"] = True
        return b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"

    job_id = f"job_str_{uuid.uuid4().hex[:8]}"
    async with AsyncSessionLocal() as db:
        db.add(
            ProcessingJob(
                id=job_id,
                user_id=mock_admin.id,
                job_type="to_txt",
                status="pending",
                progress=0,
                options=json.dumps({"operation": "to_txt", "original_filename": "note.pdf"}),
            )
        )
        await db.commit()

    orig_dl = storage.download_sync
    orig_ul = storage.upload_sync
    storage.download_sync = _fake_download
    storage.upload_sync = lambda *_args, **_kwargs: None
    try:
        try:
            pdf_convert_task.run(job_id, "uploads/note.pdf", mock_admin.id, json.dumps({"operation": "to_txt", "original_filename": "note.pdf"}))
        except Exception as exc:
            assert "has no attribute 'get'" not in str(exc)
    finally:
        storage.download_sync = orig_dl
        storage.upload_sync = orig_ul
    assert called["storage"] is True

    after_res = await async_client.get("/api/admin/jobs", headers=admin_auth_headers)
    assert after_res.status_code == 200
    assert any(item["id"] == job_id for item in after_res.json()["items"])
