"""
ConvertXAI — Contact & Policy Support API
Handles inquiries from /contact and in-page legal policy support dialogs,
generates tracked Support Ticket IDs, persists to relational and document stores,
and enables real-time ticket status tracking.
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.database_mongo import get_mongo_db
from app.models.core import SupportTicket, generate_short_ticket_id
from app.security.captcha import verify_captcha_dependency
from app.security.input_sanitizer import sanitize_email, sanitize_text
from app.services.dependencies import get_email_service
from app.services.email.email_service import (
    SAFE_EMAIL_FAILURE_MESSAGE,
    EmailService,
    sanitize_public_email_error,
)

logger = logging.getLogger("convertxai.contact")
router = APIRouter(tags=["Contact & Support"])


class ContactFormRequest(BaseModel):
    name: str
    email: EmailStr
    subject: str = "General Inquiry"
    message: str
    priority: Optional[str] = "medium"


def _mask_email(email: str) -> str:
    """Mask email for public ticket status lookup (e.g., jo***@domain.com)."""
    if not email or "@" not in email:
        return email or ""
    parts = email.split("@", 1)
    name, domain = parts[0], parts[1]
    if len(name) <= 2:
        masked = name[0] + "*"
    else:
        masked = name[:2] + "*" * min(len(name) - 2, 4)
    return f"{masked}@{domain}"


async def generate_unique_ticket_id(db: AsyncSession) -> str:
    """
    Generate a clean, memorable ConvertXAI Ticket ID formatted as CNAI-XXXXX (5 digits).
    Ensures collision-free uniqueness across the database (e.g. CNAI-48291).
    """
    for _ in range(15):
        candidate = generate_short_ticket_id()
        existing = await db.scalar(select(SupportTicket.id).where(SupportTicket.id == candidate))
        if not existing:
            return candidate
    return generate_short_ticket_id()


@router.post("/api/contact", dependencies=[Depends(verify_captcha_dependency)])
@router.post("/contact", dependencies=[Depends(verify_captcha_dependency)])
async def submit_contact_form(
    data: ContactFormRequest,
    db: AsyncSession = Depends(get_db),
    mail_service: EmailService = Depends(get_email_service),
):
    """
    Process incoming support requests, legal policy questions, and general feedback.
    Generates a tracked Ticket ID, persists to SQL SupportTicket table (for Admin Panel)
    and MongoDB, and dispatches confirmation & alert emails.
    """
    # Security Essential #6: Sanitize all user-supplied text inputs
    clean_name = sanitize_text(data.name, field_name="contact_name", max_length=200)
    clean_email = sanitize_email(data.email)
    clean_subject = sanitize_text(
        data.subject.strip() or "General Inquiry", field_name="contact_subject", max_length=255
    )
    clean_message = sanitize_text(data.message, field_name="contact_message", max_length=5000)

    if not clean_name or not clean_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Name and message cannot be empty.",
        )

    # 1. Generate unique, short, memorable Ticket ID (e.g. CNAI-48291)
    ticket_id = await generate_unique_ticket_id(db)

    # Auto-adjust priority if legal, compliance, complaint, or billing
    clean_priority = (data.priority or "medium").lower()
    if clean_priority not in ("low", "medium", "high", "urgent"):
        clean_priority = "medium"
    subj_lower = clean_subject.lower()
    if any(
        k in subj_lower
        for k in [
            "legal",
            "privacy",
            "gdpr",
            "dpdp",
            "grievance",
            "erasure",
            "consent",
            "compliance",
            "complaint",
            "billing",
            "refund",
            "charge",
        ]
    ):
        clean_priority = "high"

    # 2. Persist in SQL SupportTicket model for Admin Panel
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    ticket = SupportTicket(
        id=ticket_id,
        user_name=clean_name,
        user_email=clean_email,
        subject=clean_subject,
        message=clean_message,
        status="open",
        priority=clean_priority,
        created_at=now_utc,
        updated_at=now_utc,
    )
    db.add(ticket)
    await db.commit()
    logger.info(f"Support ticket {ticket_id} created in relational database.")

    # 3. Persist record in MongoDB if available
    record = {
        "ticket_id": ticket_id,
        "name": clean_name,
        "email": clean_email,
        "subject": clean_subject,
        "message": clean_message,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "open",
        "priority": clean_priority,
    }
    try:
        mongo_db = get_mongo_db()
        if mongo_db is not None:
            await mongo_db["contact_inquiries"].insert_one(record)
    except Exception as e:
        logger.warning(f"Could not persist contact inquiry to MongoDB: {e}")

    # 4. Send acknowledgment to user with Ticket Token and status tracking URL
    track_url = f"{settings.frontend_url.rstrip('/')}/contact?ticket_id={ticket_id}"
    try:
        user_res = await mail_service.send_contact_confirmation_email(
            to_email=clean_email,
            name=clean_name,
            subject=clean_subject,
            ticket_id=ticket_id,
            track_url=track_url,
        )
    except Exception as exc:
        logger.warning(f"Unexpected confirmation email error for ticket {ticket_id}: {exc}")
        user_res = {"success": False, "error": SAFE_EMAIL_FAILURE_MESSAGE}

    # 5. Send notification alert to admin with Ticket ID
    try:
        admin_res = await mail_service.send_admin_contact_alert(
            sender_name=clean_name,
            sender_email=clean_email,
            subject=clean_subject,
            message=clean_message,
            ticket_id=ticket_id,
        )
    except Exception as exc:
        logger.warning(f"Unexpected admin alert email error for ticket {ticket_id}: {exc}")
        admin_res = {"success": False, "error": SAFE_EMAIL_FAILURE_MESSAGE}

    confirmation_sent = bool(user_res.get("success", False))
    confirmation_error = (
        None if confirmation_sent else sanitize_public_email_error(user_res.get("error") or SAFE_EMAIL_FAILURE_MESSAGE)
    )
    admin_alert_sent = bool(admin_res.get("success", False))
    admin_alert_error = (
        None if admin_alert_sent else sanitize_public_email_error(admin_res.get("error") or SAFE_EMAIL_FAILURE_MESSAGE)
    )

    logger.info(
        f"Support ticket {ticket_id} from {clean_email} [{clean_subject}] | "
        f"user_email={confirmation_sent}, admin_alert={admin_alert_sent}"
    )

    msg = (
        f"Email sent successfully. Your ticket #{ticket_id} has been registered and confirmation was sent to {clean_email}."
        if confirmation_sent
        else f"Your ticket #{ticket_id} has been registered, but email sending failed. We regret the inconvenience."
    )

    return {
        "success": True,
        "ticket_id": ticket_id,
        "track_url": track_url,
        "message": msg,
        "confirmation_sent": confirmation_sent,
        "confirmation_error": confirmation_error,
        "admin_alert_sent": admin_alert_sent,
        "admin_alert_error": admin_alert_error,
    }


@router.get("/api/contact/ticket/{ticket_id}")
@router.get("/contact/ticket/{ticket_id}")
async def get_ticket_status(
    ticket_id: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Public lookup for a user to track their support ticket status.
    Accepts ticket IDs with or without the leading '#' symbol (e.g. 'DF-A8F2E14B' or '#DF-A8F2E14B').
    Masks the user email for privacy.
    """
    raw_id = ticket_id.strip().lstrip("#").strip()
    if not raw_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ticket ID cannot be empty.",
        )

    # Build potential candidate variants for flexible, user-friendly lookups
    candidate_ids = {raw_id.lower()}
    raw_upper = raw_id.upper()

    # Short CNAI-XXXXX lookup (also supports CNAI12345 or bare 5-digit number)
    if raw_upper.startswith("CNAI") and not raw_upper.startswith("CNAI-"):
        candidate_ids.add(f"cnai-{raw_id[4:].strip()}".lower())
    if raw_upper.startswith("CNAI-"):
        candidate_ids.add(f"cnai{raw_id[5:].strip()}".lower())
    # Legacy CT-XXXXXXX lookup compatibility
    if raw_upper.startswith("CT") and not raw_upper.startswith("CT-"):
        candidate_ids.add(f"ct-{raw_id[2:].strip()}".lower())
    if raw_upper.startswith("CT-"):
        candidate_ids.add(f"ct{raw_id[3:].strip()}".lower())
    # Bare digits lookup
    if raw_id.isdigit():
        candidate_ids.add(f"cnai-{raw_id}".lower())
        candidate_ids.add(f"cnai{raw_id}".lower())
        candidate_ids.add(f"ct-{raw_id}".lower())
        candidate_ids.add(f"ct{raw_id}".lower())

    # 1. Look up in SQL SupportTicket table
    query = select(SupportTicket).where(func.lower(SupportTicket.id).in_(list(candidate_ids)))
    result = await db.execute(query)
    ticket = result.scalar_one_or_none()

    if not ticket:
        # 2. Check MongoDB as fallback
        try:
            mongo_db = get_mongo_db()
            if mongo_db is not None:
                m_filter = [{"ticket_id": c.upper()} for c in candidate_ids] + [{"ticket_id": c} for c in candidate_ids]
                m_rec = await mongo_db["contact_inquiries"].find_one({"$or": m_filter})
                if m_rec:
                    return {
                        "found": True,
                        "ticket": {
                            "id": m_rec.get("ticket_id", raw_id),
                            "user_name": m_rec.get("name", "User"),
                            "user_email_masked": _mask_email(m_rec.get("email", "")),
                            "subject": m_rec.get("subject", "Inquiry"),
                            "message": m_rec.get("message", ""),
                            "status": m_rec.get("status", "open"),
                            "priority": m_rec.get("priority", "medium"),
                            "admin_notes": m_rec.get("admin_notes"),
                            "created_at": m_rec.get("created_at"),
                            "updated_at": m_rec.get("created_at"),
                        },
                    }
        except Exception as e:
            logger.warning(f"Mongo ticket fallback check error: {e}")

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No ticket found with reference '{ticket_id}'. Please verify the ticket code and try again.",
        )

    return {
        "found": True,
        "ticket": {
            "id": ticket.id,
            "user_name": ticket.user_name or "Customer",
            "user_email_masked": _mask_email(ticket.user_email),
            "subject": ticket.subject,
            "message": ticket.message,
            "status": ticket.status,  # open, in_progress, resolved, closed
            "priority": ticket.priority,
            "admin_notes": ticket.admin_notes,
            "created_at": ticket.created_at.isoformat() if ticket.created_at else None,
            "updated_at": ticket.updated_at.isoformat() if ticket.updated_at else None,
        },
    }
