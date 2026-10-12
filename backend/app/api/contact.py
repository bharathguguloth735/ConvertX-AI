"""
DocuFlow AI — Contact & Policy Support API
Handles inquiries from /contact and in-page legal policy support dialogs,
generates tracked Support Ticket IDs, persists to relational and document stores,
and enables real-time ticket status tracking.
"""
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.models.core import SupportTicket
from app.services.email.email_service import email_service
from app.database_mongo import get_mongo_db

logger = logging.getLogger("docuflow.contact")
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


@router.post("/api/contact")
@router.post("/contact")
async def submit_contact_form(
    data: ContactFormRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Process incoming support requests, legal policy questions, and general feedback.
    Generates a tracked Ticket ID, persists to SQL SupportTicket table (for Admin Panel)
    and MongoDB, and dispatches confirmation & alert emails.
    """
    clean_name = data.name.strip()
    clean_email = data.email.lower().strip()
    clean_subject = data.subject.strip() or "General Inquiry"
    clean_message = data.message.strip()

    if not clean_name or not clean_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Name and message cannot be empty.",
        )

    # 1. Generate unique, human-friendly Ticket ID (e.g. DF-7C3A8F12)
    ticket_id = f"DF-{uuid.uuid4().hex[:8].upper()}"

    # Auto-adjust priority if legal or billing
    clean_priority = (data.priority or "medium").lower()
    if clean_priority not in ("low", "medium", "high", "urgent"):
        clean_priority = "medium"
    subj_lower = clean_subject.lower()
    if any(k in subj_lower for k in ["legal", "privacy", "gdpr", "billing", "refund", "charge"]):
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

    # 4. Send acknowledgment to user with Ticket ID
    user_res = await email_service.send_contact_confirmation_email(
        to_email=clean_email,
        name=clean_name,
        subject=clean_subject,
        ticket_id=ticket_id,
    )

    # 5. Send notification alert to admin with Ticket ID
    admin_res = await email_service.send_admin_contact_alert(
        sender_name=clean_name,
        sender_email=clean_email,
        subject=clean_subject,
        message=clean_message,
        ticket_id=ticket_id,
    )

    logger.info(f"Support ticket {ticket_id} from {clean_email} [{clean_subject}] | user_email={user_res.get('success')}, admin_alert={admin_res.get('success')}")

    return {
        "success": True,
        "ticket_id": ticket_id,
        "message": f"Your support ticket #{ticket_id} has been registered! Our team will respond within 2 business days.",
        "confirmation_sent": user_res.get("success", False),
        "admin_alert_sent": admin_res.get("success", False),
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

    # 1. Look up in SQL SupportTicket table
    query = select(SupportTicket).where(func.lower(SupportTicket.id) == raw_id.lower())
    result = await db.execute(query)
    ticket = result.scalar_one_or_none()

    if not ticket:
        # 2. Check MongoDB as fallback
        try:
            mongo_db = get_mongo_db()
            if mongo_db is not None:
                m_rec = await mongo_db["contact_inquiries"].find_one({
                    "$or": [
                        {"ticket_id": raw_id.upper()},
                        {"ticket_id": raw_id},
                    ]
                })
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
                        }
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
        }
    }
