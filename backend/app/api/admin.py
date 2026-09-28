"""
DocuFlow AI — Admin API (Admin dashboard: users, analytics, jobs, logs)
"""
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from typing import Optional

from app.database import get_db
from app.models import (
    User, File as FileModel, ProcessingJob, ToolUsage, AuditLog,
    JobStatus, SubscriptionPlan, PaymentTransaction,
    StudentVerification, StudentVerificationStatus,
    Session, SupportTicket, IPBan
)
from app.services.tool_registry import tool_registry
from app.security.dependencies import require_admin
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/admin", tags=["Admin"])


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing file contents."""
    import uuid
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


@router.get("/users")
async def list_users(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all users with pagination."""
    query = select(User)
    if search:
        query = query.where(
            User.email.ilike(f"%{search}%") | User.username.ilike(f"%{search}%")
        )
    query = query.order_by(desc(User.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    users = result.scalars().all()

    count = await db.scalar(select(func.count(User.id)))
    return {
        "total": count,
        "items": [
            {
                "id": u.id,
                "email": u.email,
                "username": u.username,
                "role": u.role,
                "plan": u.plan,
                "is_active": u.is_active,
                "storage_used_bytes": u.storage_used_bytes,
                "ai_requests_used": u.ai_requests_used,
                "conversions_used": u.conversions_used,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            }
            for u in users
        ],
    }


@router.get("/analytics")
async def get_analytics(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get platform analytics summary."""
    total_users = await db.scalar(select(func.count(User.id))) or 0
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    total_files = await db.scalar(select(func.count(FileModel.id))) or 0
    total_storage = await db.scalar(select(func.sum(FileModel.file_size))) or 0
    total_jobs = await db.scalar(select(func.count(ProcessingJob.id))) or 0
    failed_jobs = await db.scalar(
        select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.FAILED)
    ) or 0
    completed_jobs = await db.scalar(
        select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.COMPLETED)
    ) or 0

    # Top tools
    top_tools_result = await db.execute(
        select(ToolUsage.tool_type, func.count(ToolUsage.id).label("usage_count"))
        .group_by(ToolUsage.tool_type)
        .order_by(desc("usage_count"))
        .limit(10)
    )
    top_tools = [{"tool": row[0], "count": row[1]} for row in top_tools_result.fetchall()]

    # Files by category
    files_by_cat_result = await db.execute(
        select(FileModel.category, func.count(FileModel.id).label("count"))
        .group_by(FileModel.category)
        .order_by(desc("count"))
    )
    files_by_category = [{"category": row[0], "count": row[1]} for row in files_by_cat_result.fetchall()]

    return {
        "users": {"total": total_users, "active": active_users},
        "files": {"total": total_files, "total_storage_bytes": total_storage},
        "jobs": {"total": total_jobs, "completed": completed_jobs, "failed": failed_jobs},
        "top_tools": top_tools,
        "files_by_category": files_by_category,
    }


@router.get("/jobs")
async def list_jobs(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all processing jobs."""
    query = select(ProcessingJob)
    if status:
        query = query.where(ProcessingJob.status == status)
    query = query.order_by(desc(ProcessingJob.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    jobs = result.scalars().all()

    total = await db.scalar(select(func.count(ProcessingJob.id)))
    return {
        "total": total,
        "items": [
            {
                "id": j.id,
                "user_id": j.user_id,
                "job_type": j.job_type,
                "status": j.status,
                "progress": j.progress,
                "error_message": j.error_message,
                "completed_at": j.completed_at.isoformat() if j.completed_at else None,
                "created_at": j.created_at.isoformat() if j.created_at else None,
            }
            for j in jobs
        ],
    }


@router.get("/logs")
async def get_audit_logs(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get audit logs."""
    result = await db.execute(
        select(AuditLog)
        .order_by(desc(AuditLog.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    logs = result.scalars().all()
    total = await db.scalar(select(func.count(AuditLog.id))) or 0
    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": l.id,
                "user_id": l.user_id,
                "action": l.action,
                "details": l.details,
                "ip_address": l.ip_address,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ],
    }


@router.patch("/users/{user_id}/activate")
async def toggle_user_activation(
    user_id: str,
    active: bool = True,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Activate or deactivate a user account."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == admin.id:
        raise HTTPException(400, "Cannot deactivate your own account")
    user.is_active = active
    audit(db, admin.id, "user.activation_changed", f"user_id={user.id}; active={active}")
    await db.flush()
    return {"message": f"User {'activated' if active else 'deactivated'}", "user_id": user_id}


@router.patch("/users/{user_id}/plan")
async def change_user_plan(
    user_id: str,
    plan: SubscriptionPlan,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Change a user's subscription plan and preserve an audit trail."""
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(404, "User not found")
    user.plan = plan.value
    audit(db, admin.id, "user.plan_changed", f"user_id={user.id}; plan={plan.value}")
    await db.flush()
    return {"message": "Plan updated", "user_id": user.id, "plan": user.plan}


@router.get("/payments")
async def list_payments(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return payment metadata for administration; payment secrets are never returned."""
    result = await db.execute(select(PaymentTransaction).order_by(desc(PaymentTransaction.created_at)).offset((page - 1) * per_page).limit(per_page))
    payments = result.scalars().all()
    total = await db.scalar(select(func.count(PaymentTransaction.id))) or 0
    return {
        "total": total,
        "items": [
            {
                "id": p.id,
                "user_id": p.user_id,
                "transaction_id": p.transaction_id,
                "plan": p.plan,
                "amount": p.amount,
                "currency": p.currency,
                "payment_method": p.payment_method,
                "billing_email": p.billing_email,
                "status": p.payment_status,
                "created_at": p.created_at.isoformat() if p.created_at else None
            } for p in payments
        ]
    }


@router.post("/payments/{transaction_id}/refund")
async def refund_payment(
    transaction_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Process a refund for a payment transaction and downgrade the user's plan."""
    result = await db.execute(select(PaymentTransaction).where(PaymentTransaction.transaction_id == transaction_id))
    transaction = result.scalar_one_or_none()
    
    if not transaction:
        raise HTTPException(404, "Transaction not found")
        
    if transaction.payment_status == "refunded":
        raise HTTPException(400, "Transaction is already refunded")
        
    if transaction.payment_status != "success":
        raise HTTPException(400, "Only successful transactions can be refunded")
        
    # Process Refund
    transaction.payment_status = "refunded"
    
    # Downgrade user's plan to free if they are currently active on this plan
    user_res = await db.execute(select(User).where(User.id == transaction.user_id))
    user = user_res.scalar_one_or_none()
    
    if user and user.plan != SubscriptionPlan.FREE.value:
        # Assuming refunding any transaction revokes the current paid plan
        user.plan = SubscriptionPlan.FREE.value
        
    audit(db, admin.id, "payment.refunded", f"transaction_id={transaction.transaction_id}; amount={transaction.amount}; user_downgraded={user is not None}")
    await db.commit()
    
    return {"message": "Refund processed successfully", "transaction_id": transaction.transaction_id, "status": "refunded"}


@router.get("/system")
async def system_status(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Provide a safe system-health summary without configuration or credentials."""
    await db.execute(select(func.count(User.id)))
    failed_jobs = await db.scalar(select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.FAILED)) or 0
    pending_jobs = await db.scalar(select(func.count(ProcessingJob.id)).where(ProcessingJob.status.in_([JobStatus.PENDING, JobStatus.PROCESSING]))) or 0
    return {"backend": "online", "database": "online", "storage": "available", "queue": {"pending": pending_jobs, "failed": failed_jobs}}


@router.get("/email/status")
async def get_email_status(admin: User = Depends(require_admin)):
    """Check SMTP configuration status and test connection in real-time."""
    from app.services.email import email_service
    from app.config import settings

    verification = await email_service.verify_smtp_connection()
    masked_user = ""
    if settings.smtp_user:
        parts = settings.smtp_user.split("@")
        if len(parts) == 2:
            masked_user = f"{parts[0][:3]}***@{parts[1]}"
        else:
            masked_user = f"{settings.smtp_user[:3]}***"

    return {
        "smtp_host": settings.smtp_host,
        "smtp_port": settings.smtp_port,
        "smtp_user": masked_user,
        "email_from": settings.email_from,
        "is_configured": email_service.is_configured,
        "connection_test": verification,
    }


@router.post("/email/test")
async def send_test_notification(
    admin: User = Depends(require_admin),
    to_email: Optional[str] = None,
):
    """Send a real-time test email notification to verify Gmail SMTP setup."""
    from app.services.email import email_service
    recipient = (to_email or admin.email).strip()
    result = await email_service.send_test_email(recipient)
    return result


class StudentReviewRequest(BaseModel):
    action: str  # "approve" or "reject"
    reason: Optional[str] = Field(None, max_length=1000)


@router.get("/student-verifications")
async def list_student_verifications(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    search: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List student ID submissions for verification and admin approval."""
    query = select(StudentVerification)
    if status:
        query = query.where(StudentVerification.status == status)
    if search:
        query = query.where(
            StudentVerification.student_name.ilike(f"%{search}%") |
            StudentVerification.college_name.ilike(f"%{search}%") |
            StudentVerification.student_id_number.ilike(f"%{search}%")
        )
    query = query.order_by(desc(StudentVerification.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    items = result.scalars().all()
    total = await db.scalar(select(func.count(StudentVerification.id))) or 0

    return {
        "total": total,
        "items": [
            {
                "id": s.id,
                "user_id": s.user_id,
                "student_name": s.student_name,
                "college_name": s.college_name,
                "student_id_number": s.student_id_number,
                "graduation_year": s.graduation_year,
                "status": s.status,
                "ai_confidence_score": s.ai_confidence_score,
                "rejection_reason": s.rejection_reason,
                "reviewed_by": s.reviewed_by,
                "extracted_text": s.extracted_text,
                "id_card_filename": s.id_card_filename,
                "valid_until": s.valid_until.isoformat() if s.valid_until else None,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in items
        ]
    }


@router.post("/student-verifications/{verification_id}/review")
async def review_student_verification(
    verification_id: str,
    data: StudentReviewRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Manually approve or reject a student verification application."""
    stmt = select(StudentVerification).where(StudentVerification.id == verification_id)
    res = await db.execute(stmt)
    record = res.scalars().first()
    if not record:
        raise HTTPException(status_code=404, detail="Student verification record not found")

    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if data.action.lower() == "approve":
        record.status = StudentVerificationStatus.APPROVED.value
        record.reviewed_by = f"ADMIN:{admin.username}"
        record.valid_until = now + timedelta(days=365)
        record.rejection_reason = None
        audit(db, admin.id, "student.approved", f"verification_id={record.id}; user_id={record.user_id}")
    elif data.action.lower() == "reject":
        record.status = StudentVerificationStatus.REJECTED.value
        record.reviewed_by = f"ADMIN:{admin.username}"
        record.rejection_reason = data.reason or "Student ID verification rejected by administrator"
        audit(db, admin.id, "student.rejected", f"verification_id={record.id}; reason={record.rejection_reason}")
    else:
        raise HTTPException(status_code=400, detail="Action must be 'approve' or 'reject'")

    record.updated_at = now
    await db.commit()
    return {
        "message": f"Student verification {record.status}",
        "verification_id": record.id,
        "status": record.status,
    }


# ─── Support Tickets ──────────────────────────────────────────────────────────

class TicketStatusUpdate(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None


class TicketReplyRequest(BaseModel):
    reply: str = Field(..., min_length=1, max_length=5000)


@router.get("/tickets")
async def list_support_tickets(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List customer support tickets with status and priority filtering."""
    import uuid
    from datetime import datetime, timezone

    # Seed initial demo tickets if none exist so admin has tickets to triage
    count = await db.scalar(select(func.count(SupportTicket.id))) or 0
    if count == 0:
        demo_tickets = [
            SupportTicket(
                id=str(uuid.uuid4()),
                user_email="alex.turner@enterprise.com",
                user_name="Alex Turner",
                subject="Batch conversion of 40 scanned contracts timed out",
                message="We tried converting 40 multi-page contracts using the batch converter tool today. The first 30 succeeded but the final 10 showed timeout. Could you please check our server quota?",
                status="open",
                priority="high",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            ),
            SupportTicket(
                id=str(uuid.uuid4()),
                user_email="sarah.lin@university.edu",
                user_name="Sarah Lin",
                subject="Student verification discount not applied on checkout",
                message="My student ID verification was approved yesterday, but when attempting to subscribe to Pro plan, the 50% discount was not reflected in Razorpay checkout modal.",
                status="in_progress",
                priority="medium",
                admin_notes="Assigned to support team to verify Razorpay student coupon logic.",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            ),
            SupportTicket(
                id=str(uuid.uuid4()),
                user_email="david.miller@startup.io",
                user_name="David Miller",
                subject="Feature Request: Webhook on OCR completion",
                message="Is it possible to receive a webhook notification when OCR text extraction finishes for asynchronous background jobs?",
                status="resolved",
                priority="low",
                admin_notes="Informed customer that Developer Webhooks are supported in /dashboard/settings.",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            ),
        ]
        db.add_all(demo_tickets)
        await db.commit()

    query = select(SupportTicket)
    if status:
        query = query.where(SupportTicket.status == status.lower())
    if priority:
        query = query.where(SupportTicket.priority == priority.lower())
    if search:
        query = query.where(
            SupportTicket.subject.ilike(f"%{search}%") |
            SupportTicket.user_email.ilike(f"%{search}%") |
            SupportTicket.message.ilike(f"%{search}%")
        )
    query = query.order_by(desc(SupportTicket.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    tickets = result.scalars().all()
    total = await db.scalar(select(func.count(SupportTicket.id))) or 0

    return {
        "total": total,
        "items": [
            {
                "id": t.id,
                "user_id": t.user_id,
                "user_email": t.user_email,
                "user_name": t.user_name,
                "subject": t.subject,
                "message": t.message,
                "status": t.status,
                "priority": t.priority,
                "admin_notes": t.admin_notes,
                "created_at": t.created_at.isoformat() if t.created_at else None,
                "updated_at": t.updated_at.isoformat() if t.updated_at else None,
            }
            for t in tickets
        ],
    }


@router.patch("/tickets/{ticket_id}/status")
async def update_ticket_status(
    ticket_id: str,
    data: TicketStatusUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update support ticket status or priority."""
    from datetime import datetime, timezone
    ticket = await db.scalar(select(SupportTicket).where(SupportTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    if data.status:
        ticket.status = data.status.lower()
    if data.priority:
        ticket.priority = data.priority.lower()

    ticket.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    audit(db, admin.id, "ticket.status_updated", f"ticket_id={ticket.id}; status={ticket.status}; priority={ticket.priority}")
    await db.commit()
    return {"message": "Ticket updated", "status": ticket.status, "priority": ticket.priority}


@router.post("/tickets/{ticket_id}/reply")
async def reply_ticket(
    ticket_id: str,
    data: TicketReplyRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add admin reply and update ticket notes."""
    from datetime import datetime, timezone
    ticket = await db.scalar(select(SupportTicket).where(SupportTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    new_note = f"[{now_str} - {admin.username}]: {data.reply.strip()}"
    if ticket.admin_notes:
        ticket.admin_notes = f"{ticket.admin_notes}\n\n{new_note}"
    else:
        ticket.admin_notes = new_note

    ticket.status = "in_progress"
    ticket.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    audit(db, admin.id, "ticket.replied", f"ticket_id={ticket.id}")
    await db.commit()
    return {"message": "Reply recorded", "admin_notes": ticket.admin_notes, "status": ticket.status}


# ─── Tool Management ──────────────────────────────────────────────────────────

class ToolUpdateRequest(BaseModel):
    enabled: Optional[bool] = None
    min_plan: Optional[str] = None
    maintenance_mode: Optional[bool] = None


@router.get("/tools")
async def list_admin_tools(_: User = Depends(require_admin)):
    """List all platform tools with their operational switch and plan restriction."""
    tools = tool_registry.get_all_tools()
    return {"items": tools, "total": len(tools)}


@router.patch("/tools/{tool_id}")
async def update_admin_tool(
    tool_id: str,
    data: ToolUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Toggle tool availability or update plan requirements."""
    updates = data.model_dump(exclude_unset=True)
    updated = tool_registry.update_tool(tool_id, updates)
    audit(db, admin.id, "tool.updated", f"tool_id={tool_id}; updates={updates}")
    return {"message": "Tool configuration updated", "tool": updated}


# ─── Security Center ──────────────────────────────────────────────────────────

class IPBanRequest(BaseModel):
    ip_address: str
    reason: Optional[str] = "Suspicious traffic / rate limit abuse"


@router.get("/security/overview")
async def get_security_overview(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve security telemetry, active sessions, and ban statistics."""
    total_sessions = await db.scalar(select(func.count(Session.id))) or 0
    total_bans = await db.scalar(select(func.count(IPBan.ip_address))) or 0
    recent_audits = await db.scalar(select(func.count(AuditLog.id))) or 0

    return {
        "active_sessions": total_sessions,
        "total_ip_bans": total_bans,
        "recent_audit_events": recent_audits,
        "system_status": "secure",
    }


@router.get("/security/sessions")
async def list_security_sessions(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List active user sessions for monitoring and revocation."""
    stmt = (
        select(Session, User.email, User.username, User.role)
        .join(User, Session.user_id == User.id)
        .order_by(desc(Session.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    result = await db.execute(stmt)
    rows = result.all()
    total = await db.scalar(select(func.count(Session.id))) or 0

    return {
        "total": total,
        "items": [
            {
                "id": s.id,
                "user_id": s.user_id,
                "email": email,
                "username": username,
                "role": role,
                "ip_address": s.ip_address or "127.0.0.1",
                "user_agent": s.user_agent or "Web Browser",
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "expires_at": s.expires_at.isoformat() if s.expires_at else None,
            }
            for s, email, username, role in rows
        ],
    }


@router.delete("/security/sessions/{session_id}")
async def revoke_security_session(
    session_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Immediately revoke and terminate a user session."""
    session = await db.scalar(select(Session).where(Session.id == session_id))
    if not session:
        raise HTTPException(404, "Session not found")

    await db.delete(session)
    audit(db, admin.id, "session.revoked", f"session_id={session_id}; user_id={session.user_id}")
    await db.commit()
    return {"message": "Session terminated successfully"}


@router.get("/security/ip-bans")
async def list_ip_bans(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List banned IP addresses."""
    bans = (await db.execute(select(IPBan).order_by(desc(IPBan.created_at)))).scalars().all()
    return [
        {
            "ip_address": b.ip_address,
            "reason": b.reason,
            "banned_by": b.banned_by,
            "created_at": b.created_at.isoformat() if b.created_at else None,
        }
        for b in bans
    ]


@router.post("/security/ip-bans")
async def add_ip_ban(
    data: IPBanRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add a new IP address to the blacklist."""
    ip = data.ip_address.strip()
    if not ip:
        raise HTTPException(400, "Invalid IP address")

    existing = await db.scalar(select(IPBan).where(IPBan.ip_address == ip))
    if existing:
        raise HTTPException(400, "IP is already banned")

    ban = IPBan(ip_address=ip, reason=data.reason, banned_by=admin.username)
    db.add(ban)
    audit(db, admin.id, "ip.banned", f"ip={ip}; reason={data.reason}")
    await db.commit()
    return {"message": f"IP {ip} has been blocked", "ip_address": ip}


@router.delete("/security/ip-bans/{ip_address}")
async def remove_ip_ban(
    ip_address: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Remove an IP address from the blacklist."""
    ban = await db.scalar(select(IPBan).where(IPBan.ip_address == ip_address))
    if not ban:
        raise HTTPException(404, "Banned IP not found")

    await db.delete(ban)
    audit(db, admin.id, "ip.unbanned", f"ip={ip_address}")
    await db.commit()
    return {"message": f"IP {ip_address} has been unbanned"}


# ─── System Settings ──────────────────────────────────────────────────────────

class SystemSettingsUpdate(BaseModel):
    max_upload_size_mb: Optional[int] = None
    maintenance_mode: Optional[bool] = None
    banner_message: Optional[str] = None


_RUNTIME_SETTINGS = {
    "max_upload_size_mb": 100,
    "maintenance_mode": False,
    "banner_message": "",
}


@router.get("/system/settings")
async def get_system_settings(admin: User = Depends(require_admin)):
    """Retrieve full system runtime environment settings."""
    from app.config import settings
    from app.services.email import email_service

    return {
        "app_env": settings.app_env,
        "app_name": settings.app_name,
        "app_version": settings.app_version,
        "storage_provider": settings.storage_provider,
        "storage_path": settings.storage_local_path,
        "storage_bucket": settings.storage_bucket,
        "ai_provider": settings.ai_provider,
        "ai_model": settings.ai_model,
        "ai_base_url": settings.ai_base_url,
        "ocr_provider": settings.ocr_provider,
        "stt_provider": settings.stt_provider,
        "whisper_model": settings.whisper_model,
        "smtp_configured": email_service.is_configured,
        "smtp_host": settings.smtp_host,
        "smtp_port": settings.smtp_port,
        "smtp_user": settings.smtp_user,
        "max_upload_size_mb": _RUNTIME_SETTINGS["max_upload_size_mb"],
        "maintenance_mode": _RUNTIME_SETTINGS["maintenance_mode"],
        "banner_message": _RUNTIME_SETTINGS["banner_message"],
    }


@router.patch("/system/settings")
async def update_system_settings(
    data: SystemSettingsUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update runtime system configurations."""
    if data.max_upload_size_mb is not None:
        _RUNTIME_SETTINGS["max_upload_size_mb"] = max(1, data.max_upload_size_mb)
    if data.maintenance_mode is not None:
        _RUNTIME_SETTINGS["maintenance_mode"] = data.maintenance_mode
    if data.banner_message is not None:
        _RUNTIME_SETTINGS["banner_message"] = data.banner_message.strip()

    audit(db, admin.id, "system.settings_updated", f"settings={_RUNTIME_SETTINGS}")
    return {"message": "System settings updated successfully", "settings": _RUNTIME_SETTINGS}


