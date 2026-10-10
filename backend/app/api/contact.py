"""
DocuFlow AI — Contact & Policy Support API
Handles inquiries from /contact and in-page legal policy support dialogs.
"""
import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr

from app.services.email.email_service import email_service
from app.database_mongo import get_mongo_db

logger = logging.getLogger("docuflow.contact")
router = APIRouter(tags=["Contact & Support"])


class ContactFormRequest(BaseModel):
    name: str
    email: EmailStr
    subject: str = "General Inquiry"
    message: str


@router.post("/api/contact")
@router.post("/contact")
async def submit_contact_form(data: ContactFormRequest):
    """
    Process incoming support requests, legal policy questions, and general feedback.
    Sends confirmation to user and alert to admin.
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

    # 1. Persist record in MongoDB if available
    record = {
        "name": clean_name,
        "email": clean_email,
        "subject": clean_subject,
        "message": clean_message,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "received",
    }
    try:
        mongo_db = get_mongo_db()
        if mongo_db is not None:
            await mongo_db["contact_inquiries"].insert_one(record)
    except Exception as e:
        logger.warning(f"Could not persist contact inquiry to MongoDB: {e}")

    # 2. Send acknowledgment to user
    user_res = await email_service.send_contact_confirmation_email(
        to_email=clean_email,
        name=clean_name,
        subject=clean_subject,
    )

    # 3. Send notification alert to admin
    admin_res = await email_service.send_admin_contact_alert(
        sender_name=clean_name,
        sender_email=clean_email,
        subject=clean_subject,
        message=clean_message,
    )

    logger.info(f"Support contact received from {clean_email} [{clean_subject}] | user_email={user_res.get('success')}, admin_alert={admin_res.get('success')}")

    return {
        "success": True,
        "message": "Your message has been received! Our support team will respond within 2 business days.",
        "confirmation_sent": user_res.get("success", False),
        "admin_alert_sent": admin_res.get("success", False),
    }
