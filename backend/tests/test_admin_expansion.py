"""
DocuFlow AI — Integration and Unit Tests for Admin Panel Expansion (Phase 2)
Tests: Support Tickets, Tool Management, Security Center, and System Settings.
"""
import pytest
import uuid
from app.database import create_tables, AsyncSessionLocal
from app.models.core import User, UserRole, SubscriptionPlan, Session, SupportTicket, IPBan
from app.security.auth import hash_password
from app.api.admin import (
    list_support_tickets, update_ticket_status, reply_ticket,
    TicketStatusUpdate, TicketReplyRequest,
    list_admin_tools, update_admin_tool, ToolUpdateRequest,
    get_security_overview, list_security_sessions, revoke_security_session,
    list_ip_bans, add_ip_ban, remove_ip_ban, IPBanRequest,
    get_system_settings, update_system_settings, SystemSettingsUpdate,
)


async def get_test_admin() -> User:
    await create_tables()
    admin_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        admin = User(
            id=admin_id,
            email=f"admin_{uuid.uuid4().hex[:6]}@docuflow.ai",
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
