"""
ConvertXAI — Admin API Composite Barrel Router
Aggregates modular sub-routers:
- admin_users: user directory, activation, subscription plans, active sessions, IP bans
- admin_ops: payment transactions, refunds, student verifications, support tickets
- admin_system: platform analytics, background jobs, audit logs, tool switches, system diagnostics & settings
"""

import uuid

from fastapi import APIRouter
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin_careers import (
    router as admin_careers_router,
)
from app.api.admin_credits import (
    AdjustUserCreditsRequest,
)
from app.api.admin_credits import (
    router as admin_credits_router,
)
from app.api.admin_employees import (
    router as admin_employees_router,
)
from app.api.admin_ops import (
    RefundPaymentRequest,
    StudentReviewRequest,
    TicketReplyRequest,
    TicketStatusUpdate,
    get_payments,
    list_student_verifications,
    list_support_tickets,
    refund_payment,
    reply_ticket,
    review_student_verification,
    update_ticket_status,
)
from app.api.admin_ops import (
    router as admin_ops_router,
)
from app.api.admin_system import (
    SystemSettingsUpdate,
    ToolUpdateRequest,
    get_analytics,
    get_audit_logs,
    get_email_status,
    get_system_settings,
    list_admin_tools,
    list_jobs,
    send_test_notification,
    system_status,
    update_admin_tool,
    update_system_settings,
)
from app.api.admin_system import (
    router as admin_system_router,
)
from app.api.admin_uploads import (
    router as admin_uploads_router,
)
from app.api.admin_users import (
    IPBanRequest,
    add_ip_ban,
    change_user_plan,
    get_security_overview,
    list_ip_bans,
    list_security_sessions,
    list_users,
    remove_ip_ban,
    revoke_security_session,
    toggle_user_activation,
)

# Import modular sub-routers & functions
from app.api.admin_users import (
    router as admin_users_router,
)
from app.models import AuditLog

router = APIRouter(prefix="/api/admin", tags=["Admin"])

# Mount modular sub-routers
router.include_router(admin_users_router)
router.include_router(admin_ops_router)
router.include_router(admin_system_router)
router.include_router(admin_credits_router)
router.include_router(admin_employees_router)
router.include_router(admin_careers_router)
router.include_router(admin_uploads_router)


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing sensitive contents."""
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


__all__ = [
    "router",
    "audit",
    # Schemas
    "RefundPaymentRequest",
    "AdjustUserCreditsRequest",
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
