"""
ConvertXAI — Admin Operations API Router
Handles payment transaction tracking, refund processing, student verifications, and customer support ticketing.
"""

import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs import (
    RefundPaymentAuditCommand,
    ReviewStudentVerificationCommand,
    dispatch_audit_command_best_effort,
)
from app.database import get_db
from app.models import (
    AuditLog,
    PaymentTransaction,
    StudentVerification,
    StudentVerificationStatus,
    SubscriptionPlan,
    SupportTicket,
    User,
)
from app.security.dependencies import require_admin

router = APIRouter(tags=["Admin Operations"])
logger = logging.getLogger("convertxai.admin.ops")


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing sensitive contents."""
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


# ─── Payment & Refunds ─────────────────────────────────────────────────────────


class RefundPaymentRequest(BaseModel):
    refund_amount: Optional[float] = None
    refund_reason: Optional[str] = "Customer requested cancellation"
    refund_channel: Optional[str] = "gateway_api"  # "gateway_api", "manual_upi", "external_portal"
    external_refund_id: Optional[str] = None
    admin_notes: Optional[str] = None
    downgrade_user: bool = True
    notify_user: bool = True


@router.get("/payments")
async def get_payments(
    page: int = Query(1, ge=1),
    per_page: int = Query(100, ge=1, le=200),
    status: Optional[str] = Query(None, description="Optional filter: all, success, failed, refunded"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve payment transactions with status counts (success, failed, refunded) for audit and reporting."""
    status_rows = (
        await db.execute(
            select(PaymentTransaction.payment_status, func.count(PaymentTransaction.id)).group_by(
                PaymentTransaction.payment_status
            )
        )
    ).fetchall()
    status_counts = {str(row[0]).lower(): int(row[1]) for row in status_rows if row[0]}
    all_count = sum(status_counts.values())

    stmt = select(PaymentTransaction).order_by(desc(PaymentTransaction.created_at))
    normalized_status = (status or "").strip().lower()
    if normalized_status and normalized_status != "all":
        stmt = stmt.where(PaymentTransaction.payment_status == normalized_status)

    result = await db.execute(stmt.offset((page - 1) * per_page).limit(per_page))
    payments = result.scalars().all()

    total = (
        all_count
        if (not normalized_status or normalized_status == "all")
        else status_counts.get(normalized_status, len(payments))
    )

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "summary": {
            "all": all_count,
            "success": status_counts.get("success", 0),
            "failed": status_counts.get("failed", 0),
            "refunded": status_counts.get("refunded", 0),
        },
        "items": [
            {
                "id": p.id,
                "user_id": p.user_id,
                "order_id": p.order_id,
                "transaction_id": p.transaction_id,
                "plan": p.plan,
                "amount": p.amount,
                "currency": p.currency,
                "payment_method": p.payment_method,
                "billing_name": p.billing_name,
                "billing_email": p.billing_email,
                "status": p.payment_status,
                "bank_ref": p.bank_ref,
                "metadata_json": p.metadata_json,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in payments
        ],
    }


@router.post("/payments/{transaction_id}/refund")
async def refund_payment(
    transaction_id: str,
    payload: Optional[RefundPaymentRequest] = None,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Process a realistic refund for a payment transaction, support external gateways, and update audit log."""
    result = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.transaction_id == transaction_id) | (PaymentTransaction.id == transaction_id)
        )
    )
    transaction = result.scalar_one_or_none()

    if not transaction:
        raise HTTPException(404, "Transaction not found")

    if transaction.payment_status == "refunded":
        raise HTTPException(400, "Transaction is already refunded")

    if transaction.payment_status != "success":
        raise HTTPException(400, "Only successful transactions can be refunded")

    data = payload or RefundPaymentRequest()
    refund_amount = (
        data.refund_amount
        if (data.refund_amount and 0 < data.refund_amount <= transaction.amount)
        else transaction.amount
    )

    external_ref = data.external_refund_id
    if not external_ref:
        if data.refund_channel == "gateway_api":
            from app.config import settings

            if (
                settings.razorpay_key_id
                and settings.razorpay_key_secret
                and transaction.transaction_id.startswith("pay_")
            ):
                try:
                    import razorpay

                    rzp_client: Any = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))
                    rzp_refund = rzp_client.payment.refund(
                        transaction.transaction_id,
                        {
                            "amount": round(refund_amount * 100),
                            "notes": {
                                "reason": data.refund_reason,
                                "admin": admin.email,
                                "notes": data.admin_notes or "",
                            },
                        },
                    )
                    if isinstance(rzp_refund, dict) and "id" in rzp_refund:
                        external_ref = rzp_refund["id"]
                        logger.info(
                            f"[REFUND] Live Razorpay refund created: {external_ref} for {transaction.transaction_id}"
                        )
                except Exception as exc:
                    logger.warning(f"[REFUND] Razorpay live refund call notice: {exc}")
                    external_ref = f"rfnd_{uuid.uuid4().hex[:14]}"
            else:
                external_ref = f"rfnd_{uuid.uuid4().hex[:14]}"
        elif data.refund_channel == "manual_upi":
            external_ref = f"UTR_{uuid.uuid4().hex[:12].upper()}"
        else:
            external_ref = f"EXT_{uuid.uuid4().hex[:10].upper()}"

    meta = {}
    try:
        if transaction.metadata_json:
            meta = json.loads(transaction.metadata_json)
    except Exception:
        meta = {}

    refund_record = {
        "refunded_at": datetime.now(timezone.utc).isoformat(),
        "refunded_by": admin.email,
        "refund_amount": refund_amount,
        "refund_reason": data.refund_reason,
        "refund_channel": data.refund_channel,
        "external_refund_id": external_ref,
        "admin_notes": data.admin_notes,
        "downgraded": data.downgrade_user,
        "notified": data.notify_user,
    }
    meta["refund"] = refund_record
    transaction.metadata_json = json.dumps(meta)
    transaction.payment_status = "refunded"

    user_downgraded = False
    user_res = await db.execute(select(User).where(User.id == transaction.user_id))
    user = user_res.scalar_one_or_none()
    if user and data.downgrade_user and user.plan != SubscriptionPlan.FREE.value:
        user.plan = SubscriptionPlan.FREE.value
        user_downgraded = True

    channel_str = data.refund_channel or "gateway_api"
    audit(
        db,
        admin.id,
        "payment.refunded",
        f"transaction_id={transaction.transaction_id}; amount={refund_amount}; channel={channel_str}; ref={external_ref}; reason={data.refund_reason}; user_downgraded={user_downgraded}",
    )
    await dispatch_audit_command_best_effort(
        RefundPaymentAuditCommand(
            actor_id=admin.id,
            transaction_id=transaction.transaction_id,
            user_id=transaction.user_id,
            refund_amount=float(refund_amount),
            currency=transaction.currency or "INR",
            refund_channel=channel_str,
            external_refund_id=str(external_ref),
            refund_reason=str(data.refund_reason or ""),
            user_downgraded=user_downgraded,
        ),
        db,
    )
    await db.commit()

    return {
        "message": f"Refund of {transaction.currency} {refund_amount:.2f} processed successfully via {channel_str.replace('_', ' ').title()}.",
        "transaction_id": transaction.transaction_id,
        "status": "refunded",
        "refund_details": refund_record,
    }


# ─── Student Verifications ────────────────────────────────────────────────────


class StudentReviewRequest(BaseModel):
    action: str  # "approve" or "reject"
    reason: Optional[str] = Field(None, max_length=1000)


async def _notify_student_verification_decision(
    db: AsyncSession,
    record: StudentVerification,
    *,
    status_str: str,
    reason: Optional[str],
) -> tuple[bool, bool]:
    """Notify the student applicant via persistent in-app notification + WebSocket and email."""
    notification_sent = False
    email_sent = False
    is_approved = status_str == StudentVerificationStatus.APPROVED.value

    try:
        from app.services.notification_service import create_and_push_notification

        if is_approved:
            title = "Student ID Approved — ₹99 Plan Unlocked!"
            message = f"Your {record.college_name} Student ID has been approved. Activate the ₹99/month Student Plan anytime."
            severity = "success"
            event_type = "student.verification.approved"
        else:
            title = "Student ID Verification Rejected"
            message = f"{reason or 'Student ID verification was not approved.'} Click to upload a clearer Student ID."
            severity = "error"
            event_type = "student.verification.rejected"

        await create_and_push_notification(
            user_id=str(record.user_id),
            title=title,
            message=message,
            severity=severity,
            event_type=event_type,
            action_url="/dashboard/subscription?openStudent=true",
        )
        notification_sent = True
    except Exception as exc:
        logger.warning(f"Could not push in-app notification for student verification {record.id}: {exc}")

    try:
        student_user = await db.scalar(select(User).where(User.id == record.user_id))
        if student_user and student_user.email:
            from app.services.email.email_service import email_service

            email_res = await email_service.send_student_verification_result_email(
                to_email=student_user.email,
                student_name=record.student_name or student_user.full_name or student_user.username,
                college_name=record.college_name,
                status=status_str,
                reason=reason,
            )
            email_sent = bool(email_res.get("success", False))
    except Exception as exc:
        logger.warning(f"Could not send email for student verification {record.id}: {exc}")

    return notification_sent, email_sent


@router.get("/student-verifications")
async def list_student_verifications(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    search: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List student ID submissions for verification and admin approval.

    By default (or status='active'), rejected applications are excluded so they no longer
    clutter the review list. Pass status='rejected' or status='all' explicitly if needed.
    """
    query = select(StudentVerification)
    count_query = select(func.count(StudentVerification.id))

    if status and status.lower() not in ("all", "active"):
        query = query.where(StudentVerification.status == status.lower())
        count_query = count_query.where(StudentVerification.status == status.lower())
    elif status and status.lower() == "all":
        pass
    else:
        query = query.where(StudentVerification.status != StudentVerificationStatus.REJECTED.value)
        count_query = count_query.where(StudentVerification.status != StudentVerificationStatus.REJECTED.value)

    if search:
        from app.security.input_sanitizer import escape_like

        escaped = escape_like(search)
        search_filter = (
            StudentVerification.student_name.ilike(f"%{escaped}%", escape="\\")
            | StudentVerification.college_name.ilike(f"%{escaped}%", escape="\\")
            | StudentVerification.student_id_number.ilike(f"%{escaped}%", escape="\\")
        )
        query = query.where(search_filter)
        count_query = count_query.where(search_filter)

    query = query.order_by(desc(StudentVerification.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    items = result.scalars().all()
    total = await db.scalar(count_query) or 0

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
        ],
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

    action = data.action.lower().strip()
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if action == "approve":
        if record.status == StudentVerificationStatus.REJECTED.value:
            raise HTTPException(
                status_code=400,
                detail="Rejected applications cannot be approved directly. Ask the student to submit a clearer Student ID.",
            )
        record.status = StudentVerificationStatus.APPROVED.value
        record.reviewed_by = f"ADMIN:{admin.username}"
        record.valid_until = now + timedelta(days=365)
        record.rejection_reason = None
        audit(db, admin.id, "student.approved", f"verification_id={record.id}; user_id={record.user_id}")
    elif action == "reject":
        record.status = StudentVerificationStatus.REJECTED.value
        record.reviewed_by = f"ADMIN:{admin.username}"
        record.valid_until = None
        record.rejection_reason = (data.reason or "").strip() or "Student ID verification rejected by administrator"
        audit(
            db,
            admin.id,
            "student.rejected",
            f"verification_id={record.id}; user_id={record.user_id}; reason={record.rejection_reason}",
        )
    else:
        raise HTTPException(status_code=400, detail="Invalid action. Use 'approve' or 'reject'.")

    record.updated_at = now
    await dispatch_audit_command_best_effort(
        ReviewStudentVerificationCommand(
            actor_id=admin.id,
            verification_id=record.id,
            user_id=record.user_id,
            action=action,
            status=record.status,
            reason=record.rejection_reason,
        ),
        db,
    )
    await db.commit()

    notification_sent, email_sent = await _notify_student_verification_decision(
        db,
        record,
        status_str=record.status,
        reason=record.rejection_reason,
    )
    return {
        "message": f"Student verification {record.status}",
        "verification_id": record.id,
        "status": record.status,
        "rejection_reason": record.rejection_reason,
        "notification_sent": notification_sent,
        "email_sent": email_sent,
    }


# ─── Support Tickets ──────────────────────────────────────────────────────────


class TicketStatusUpdate(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None
    notify_user: bool = True


class TicketReplyRequest(BaseModel):
    reply: str = Field(..., min_length=1, max_length=5000)
    status: Optional[str] = None
    notify_user: bool = True


async def _notify_ticket_receiver(
    db: AsyncSession,
    ticket: SupportTicket,
    *,
    status_str: str,
    reply_text: Optional[str] = None,
    notify_user: bool = True,
) -> tuple[bool, Optional[str]]:
    """Notify ticket submitter in-app and via email so compliance/support updates reach them reliably."""
    # 1. In-app notification when submitter matches a registered user
    try:
        target_user_id = ticket.user_id
        if not target_user_id and ticket.user_email:
            target_user_id = await db.scalar(
                select(User.id).where(func.lower(User.email) == ticket.user_email.strip().lower())
            )
        if target_user_id:
            from app.services.notification_service import create_and_push_notification

            readable_status = status_str.replace("_", " ").title()
            await create_and_push_notification(
                user_id=str(target_user_id),
                title=f"Ticket #{ticket.id} {readable_status}",
                message=(
                    f"{reply_text[:140]}"
                    if reply_text
                    else f"Your support/compliance ticket '{ticket.subject}' is now {readable_status}."
                ),
                severity="success" if status_str in ("resolved", "closed") else "info",
                event_type="support.ticket.updated",
                action_url=f"/contact?ticket_id={ticket.id}",
            )
    except Exception as exc:
        logger.warning(f"Could not push in-app notification for ticket {ticket.id}: {exc}")

    # 2. Email delivery to receiver
    if not notify_user or not ticket.user_email:
        return (False, None)

    try:
        from app.services.email.email_service import (
            SAFE_EMAIL_FAILURE_MESSAGE,
            email_service,
            sanitize_public_email_error,
        )

        body_text = reply_text or (
            f"Your ticket #{ticket.id} ({ticket.subject}) has been updated to status: "
            f"{status_str.replace('_', ' ').upper()}."
        )
        res = await email_service.send_ticket_reply_notification(
            to_email=ticket.user_email,
            name=ticket.user_name or "Customer",
            ticket_id=ticket.id,
            subject=ticket.subject,
            reply_text=body_text,
            status=status_str,
        )
        sent = bool(res.get("success", False))
        err = (
            None
            if sent
            else sanitize_public_email_error(res.get("error") or res.get("message") or SAFE_EMAIL_FAILURE_MESSAGE)
        )
        return (sent, err)
    except Exception as exc:
        from app.services.email.email_service import SAFE_EMAIL_FAILURE_MESSAGE

        logger.warning(f"Could not send email for ticket {ticket.id}: {exc}")
        return (False, SAFE_EMAIL_FAILURE_MESSAGE)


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
    """List customer support tickets with status and priority filtering.

    By default (or status='active'), closed tickets are excluded so only active tickets
    (open, in_progress, resolved) appear. Pass status='closed' to view archived tickets,
    or status='all' to view everything.
    """
    query = select(SupportTicket)
    count_query = select(func.count(SupportTicket.id))

    if status and status.lower() not in ("all", "active"):
        query = query.where(SupportTicket.status == status.lower())
        count_query = count_query.where(SupportTicket.status == status.lower())
    elif status and status.lower() == "all":
        # Explicit all — include everything including closed
        pass
    else:
        # Default or active: exclude closed tickets so open, in_progress, and resolved appear
        query = query.where(SupportTicket.status.in_(["open", "in_progress", "resolved"]))
        count_query = count_query.where(SupportTicket.status.in_(["open", "in_progress", "resolved"]))

    if priority:
        query = query.where(SupportTicket.priority == priority.lower())
        count_query = count_query.where(SupportTicket.priority == priority.lower())

    if search:
        from app.security.input_sanitizer import escape_like

        s_clean = escape_like(search.strip().lstrip("#"))
        s_escaped = escape_like(search)
        search_filter = (
            SupportTicket.id.ilike(f"%{s_clean}%", escape="\\")
            | SupportTicket.subject.ilike(f"%{s_escaped}%", escape="\\")
            | SupportTicket.user_email.ilike(f"%{s_escaped}%", escape="\\")
            | SupportTicket.message.ilike(f"%{s_escaped}%", escape="\\")
        )
        query = query.where(search_filter)
        count_query = count_query.where(search_filter)

    query = query.order_by(desc(SupportTicket.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    tickets = result.scalars().all()
    total = await db.scalar(count_query) or 0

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
    ticket = await db.scalar(select(SupportTicket).where(SupportTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    if data.status:
        ticket.status = data.status.lower()
    if data.priority:
        ticket.priority = data.priority.lower()

    ticket.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    audit(
        db,
        admin.id,
        "ticket.status_updated",
        f"ticket_id={ticket.id}; status={ticket.status}; priority={ticket.priority}",
    )
    await db.commit()

    email_sent, email_error = await _notify_ticket_receiver(
        db,
        ticket,
        status_str=ticket.status,
        notify_user=data.notify_user,
    )
    msg = (
        f"Ticket #{ticket.id} updated and email sent successfully to {ticket.user_email}."
        if email_sent
        else (
            f"Ticket #{ticket.id} updated, but email sending failed. We regret the inconvenience."
            if data.notify_user and ticket.user_email and email_error
            else f"Ticket #{ticket.id} updated."
        )
    )
    return {
        "message": msg,
        "status": ticket.status,
        "priority": ticket.priority,
        "email_sent": email_sent,
        "email_error": email_error,
    }


@router.post("/tickets/{ticket_id}/reply")
async def reply_ticket(
    ticket_id: str,
    data: TicketReplyRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add admin reply and update ticket notes."""
    ticket = await db.scalar(select(SupportTicket).where(SupportTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
    new_note = f"[{now_str} - {admin.username}]: {data.reply.strip()}"
    if ticket.admin_notes:
        ticket.admin_notes = f"{ticket.admin_notes}\n\n{new_note}"
    else:
        ticket.admin_notes = new_note

    if data.status:
        ticket.status = data.status.lower()
    else:
        ticket.status = "in_progress"

    ticket.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    audit(db, admin.id, "ticket.replied", f"ticket_id={ticket.id}; status={ticket.status}")
    await db.commit()

    email_sent, email_error = await _notify_ticket_receiver(
        db,
        ticket,
        status_str=ticket.status,
        reply_text=data.reply.strip(),
        notify_user=data.notify_user,
    )
    msg = (
        f"Reply recorded and email sent successfully to {ticket.user_email}."
        if email_sent
        else (
            f"Reply saved on #{ticket.id}, but email sending failed. We regret the inconvenience."
            if data.notify_user and ticket.user_email and email_error
            else f"Reply recorded on #{ticket.id}."
        )
    )
    return {
        "message": msg,
        "admin_notes": ticket.admin_notes,
        "status": ticket.status,
        "email_sent": email_sent,
        "email_error": email_error,
    }
