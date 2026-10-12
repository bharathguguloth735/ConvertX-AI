"""
DocuFlow AI — Admin API Composite Barrel Router
Aggregates modular sub-routers:
- admin_users: user directory, activation, subscription plans, active sessions, IP bans
- admin_ops: payment transactions, refunds, student verifications, support tickets
- admin_system: platform analytics, background jobs, audit logs, tool switches, system diagnostics & settings
"""
import uuid
from fastapi import APIRouter
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog

# Import modular sub-routers & functions
from app.api.admin_users import (
    router as admin_users_router,
    list_users,
    toggle_user_activation,
    change_user_plan,
    get_security_overview,
    list_security_sessions,
    revoke_security_session,
    list_ip_bans,
    add_ip_ban,
    remove_ip_ban,
    IPBanRequest,
)
from app.api.admin_ops import (
    router as admin_ops_router,
    get_payments,
    refund_payment,
    list_student_verifications,
    review_student_verification,
    list_support_tickets,
    update_ticket_status,
    reply_ticket,
    RefundPaymentRequest,
    StudentReviewRequest,
    TicketStatusUpdate,
    TicketReplyRequest,
)
from app.api.admin_system import (
    router as admin_system_router,
    get_analytics,
    list_jobs,
    get_audit_logs,
    system_status,
    get_email_status,
    send_test_notification,
    list_admin_tools,
    update_admin_tool,
    get_system_settings,
    update_system_settings,
    ToolUpdateRequest,
    SystemSettingsUpdate,
)

router = APIRouter(prefix="/api/admin", tags=["Admin"])

# Mount modular sub-routers
router.include_router(admin_users_router)
router.include_router(admin_ops_router)
router.include_router(admin_system_router)


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing sensitive contents."""
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


__all__ = [
    "router",
    "audit",
    # Schemas
    "RefundPaymentRequest",
    "StudentReviewRequest",
    "TicketStatusUpdate",
    "TicketReplyRequest",
    "ToolUpdateRequest",
    "IPBanRequest",
    "SystemSettingsUpdate",
    # User & Security functions
    "list_users",
    "toggle_user_activation",
    "change_user_plan",
    "get_security_overview",
    "list_security_sessions",
    "revoke_security_session",
    "list_ip_bans",
    "add_ip_ban",
    "remove_ip_ban",
    # Operations functions
    "get_payments",
    "refund_payment",
    "list_student_verifications",
    "review_student_verification",
    "list_support_tickets",
    "update_ticket_status",
    "reply_ticket",
    # System functions
    "get_analytics",
    "list_jobs",
    "get_audit_logs",
    "system_status",
    "get_email_status",
    "send_test_notification",
    "list_admin_tools",
    "update_admin_tool",
    "get_system_settings",
    "update_system_settings",
]
