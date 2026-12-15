"""
ConvertXAI — Public Developer REST API & Webhooks
Enables external developers and B2B SaaS integrations to use ConvertX conversion pipelines.
"""

import hashlib
import logging
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.database_mongo import get_mongo_db
from app.models import ApiKey, FileStatus, ToolCategory, User, WebhookEndpoint
from app.models import File as FileModel
from app.security.dependencies import get_current_user
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.services.email.email_service import (
    SAFE_EMAIL_FAILURE_MESSAGE,
    email_service,
    sanitize_public_email_error,
)
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.developer")
router = APIRouter(tags=["Developer API"])


# ─── Auth Dependency: API Key Authentication ──────────────────────────────────
async def get_api_key_user(
    x_api_key: Optional[str] = Header(None, alias="X-API-Key"),
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Authenticate a request using a public API Key (df_live_...).
    Can be passed via X-API-Key header or Bearer df_live_...
    """
    raw_key = x_api_key
    if not raw_key and authorization and authorization.startswith("Bearer df_live_"):
        raw_key = authorization.replace("Bearer ", "").strip()

    if not raw_key or not raw_key.startswith("df_live_"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Valid ConvertXAI API Key required (format: df_live_...)",
            headers={"WWW-Authenticate": "ApiKey"},
        )

    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()

    result = await db.execute(select(ApiKey).where(ApiKey.key_hash == key_hash, ApiKey.is_active == True))
    api_key_record = result.scalar_one_or_none()
    if not api_key_record:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked API Key",
        )

    # Update last used timestamp
    api_key_record.last_used_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.flush()

    user_res = await db.execute(select(User).where(User.id == api_key_record.user_id))
    user = user_res.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account associated with this API key is inactive",
        )

    from app.security.plan_limits import check_rest_api_access

    check_rest_api_access(user)

    return user


# ─── Developer Portal: Key Management ─────────────────────────────────────────


class CreateApiKeyRequest(BaseModel):
    name: str = "Production App"


class CreateWebhookRequest(BaseModel):
    url: str
    events: Optional[str] = "job.completed,job.failed"


class DeveloperWaitlistRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = None
    use_case: Optional[str] = None


@router.post("/api/developer/waitlist")
@router.post("/developer/waitlist")
@router.post("/api/api/developer/waitlist")
async def register_developer_waitlist(
    data: DeveloperWaitlistRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Register a developer for API early access.
    Dispatches a confirmation email to the developer and an alert to the platform administrator.
    """
    email_clean = data.email.lower().strip()

    # 1. Record registration in MongoDB / local persistence
    record = {
        "email": email_clean,
        "name": data.name or email_clean.split("@")[0],
        "use_case": data.use_case,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "pending_early_access",
    }

    try:
        mongo_db = get_mongo_db()
        if mongo_db is not None:
            await mongo_db["developer_waitlist"].update_one({"email": email_clean}, {"$set": record}, upsert=True)
    except Exception as e:
        logger.warning(f"Could not persist developer waitlist entry to MongoDB: {e}")

    # 2. Dispatch real-time confirmation email to the developer
    try:
        dev_email_res = await email_service.send_developer_early_access_email(
            email_clean,
            developer_name=record["name"],
            use_case=data.use_case,
        )
    except Exception as exc:
        logger.warning(f"Developer waitlist confirmation email failed for {email_clean}: {exc}")
        dev_email_res = {"success": False, "error": SAFE_EMAIL_FAILURE_MESSAGE}

    dev_sent = bool(dev_email_res.get("success", False))

    # 3. Dispatch notification email to the administrator / platform owner
    try:
        admin_email_res = await email_service.send_admin_developer_waitlist_alert(
            email_clean,
            developer_name=record["name"],
            use_case=data.use_case,
            dev_email_sent=dev_sent,
            submitted_at=record["created_at"],
        )
    except Exception as exc:
        logger.warning(f"Developer waitlist admin alert failed for {email_clean}: {exc}")
        admin_email_res = {"success": False, "error": SAFE_EMAIL_FAILURE_MESSAGE}

    dev_err = (
        None if dev_sent else sanitize_public_email_error(dev_email_res.get("error") or SAFE_EMAIL_FAILURE_MESSAGE)
    )

    logger.info(
        f"Developer waitlist registration for {email_clean}: dev_email={dev_sent}, admin_alert={admin_email_res.get('success')}"
    )

    return {
        "success": True,
        "email": email_clean,
        "message": (
            "Email sent successfully! You are on the priority developer early access list."
            if dev_sent
            else "You are on the priority developer early access list, but email sending failed. We regret the inconvenience."
        ),
        "developer_email_sent": dev_sent,
        "developer_email_error": dev_err,
        "admin_notified": bool(admin_email_res.get("success", False)),
    }


@router.get("/api/developer/api-keys")
async def list_api_keys(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all API keys belonging to the current user."""
    result = await db.execute(
        select(ApiKey).where(ApiKey.user_id == current_user.id).order_by(ApiKey.created_at.desc())
    )
    keys = result.scalars().all()
    return [
        {
            "id": k.id,
            "name": k.name,
            "key_prefix": k.key_prefix,
            "rate_limit_per_min": k.rate_limit_per_min,
            "is_active": k.is_active,
            "created_at": k.created_at.isoformat() if k.created_at else None,
            "last_used_at": k.last_used_at.isoformat() if k.last_used_at else None,
        }
        for k in keys
    ]


@router.post("/api/developer/api-keys")
async def create_api_key(
    data: CreateApiKeyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Enforce REST API access: Only Pro, Business, Enterprise have API access
    from app.security.plan_limits import check_rest_api_access

    check_rest_api_access(current_user)

    token = secrets.token_hex(24)
    full_key = f"df_live_{token}"
    prefix = f"df_live_{token[:8]}..."
    key_hash = hashlib.sha256(full_key.encode("utf-8")).hexdigest()

    # Rate limit based on plan
    plan = getattr(current_user, "plan", "free")
    rate_limit = 1000 if plan in ("pro", "business", "enterprise") else 60

    api_key = ApiKey(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        name=data.name.strip() or "Standard API Key",
        key_prefix=prefix,
        key_hash=key_hash,
        rate_limit_per_min=rate_limit,
        is_active=True,
    )
    db.add(api_key)
    await db.flush()

    return {
        "id": api_key.id,
        "name": api_key.name,
        "key": full_key,
        "key_prefix": prefix,
        "rate_limit_per_min": rate_limit,
        "warning": "Save this secret key securely. It will never be displayed again.",
    }


@router.delete("/api/developer/api-keys/{key_id}")
async def revoke_api_key(
    key_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke and permanently deactivate an API key."""
    result = await db.execute(select(ApiKey).where(ApiKey.id == key_id, ApiKey.user_id == current_user.id))
    key = result.scalar_one_or_none()
    if not key:
        raise HTTPException(404, "API Key not found")

    await db.delete(key)
    await db.flush()
    return {"message": "API Key revoked successfully"}


# ─── Webhook Endpoints ────────────────────────────────────────────────────────


@router.get("/api/developer/webhooks")
async def list_webhooks(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List configured webhooks."""
    result = await db.execute(select(WebhookEndpoint).where(WebhookEndpoint.user_id == current_user.id))
    hooks = result.scalars().all()
    return [
        {
            "id": h.id,
            "url": h.url,
            "events": h.events,
            "is_active": h.is_active,
            "created_at": h.created_at.isoformat() if h.created_at else None,
        }
        for h in hooks
    ]


@router.post("/api/developer/webhooks")
async def create_webhook(
    data: CreateWebhookRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Register a new webhook endpoint."""
    from app.security.url_safety import validate_external_url

    try:
        safe_url = validate_external_url(data.url, allow_http=True, resolve_dns=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid webhook URL: {exc}")

    secret = secrets.token_hex(32)
    hook = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        url=safe_url,
        secret=secret,
        events=data.events or "job.completed,job.failed",
        is_active=True,
    )
    db.add(hook)
    await db.flush()

    return {
        "id": hook.id,
        "url": hook.url,
        "events": hook.events,
        "secret": secret,
        "message": "Webhook created. Verify incoming notifications using X-ConvertXAI-Signature header.",
    }


@router.delete("/api/developer/webhooks/{webhook_id}")
async def delete_webhook(
    webhook_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a webhook endpoint."""
    result = await db.execute(
        select(WebhookEndpoint).where(WebhookEndpoint.id == webhook_id, WebhookEndpoint.user_id == current_user.id)
    )
    hook = result.scalar_one_or_none()
    if not hook:
        raise HTTPException(404, "Webhook not found")

    await db.delete(hook)
    await db.flush()
    return {"message": "Webhook deleted"}


@router.post("/api/developer/webhooks/{webhook_id}/ping")
async def ping_webhook(
    webhook_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Trigger a test ping event to verify the webhook integration."""
    result = await db.execute(
        select(WebhookEndpoint).where(WebhookEndpoint.id == webhook_id, WebhookEndpoint.user_id == current_user.id)
    )
    hook = result.scalar_one_or_none()
    if not hook:
        raise HTTPException(404, "Webhook not found")

    from app.workers.webhook_tasks import dispatch_webhook_task

    dispatch_webhook_task.delay(
        current_user.id, "ping", {"message": "ConvertXAI webhook ping successful", "webhook_id": hook.id}
    )
    return {"message": "Ping event dispatched asynchronously. Check your server logs."}


# ─── Public REST API v1 ───────────────────────────────────────────────────────


@router.post("/api/convert")
@router.post("/api/v1/convert")
async def public_v1_convert(
    file: UploadFile = File(...),
    operation: str = Form("pdf_to_docx"),
    api_user: User = Depends(get_api_key_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Public REST API conversion endpoint for developers.
    Requires X-API-Key header or Bearer df_live_...
    """
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "Uploaded file is empty")

    safe_name = sanitize_filename(file.filename or "input.pdf")
    detect_mime_type(file_bytes, safe_name)
    base = safe_name.rsplit(".", 1)[0]

    output_bytes = None
    out_ext = ".docx"
    out_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    try:
        if operation == "pdf_to_docx":
            output_bytes = PDFService.pdf_to_docx(file_bytes)
            out_ext = ".docx"
            out_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

        elif operation == "pdf_to_txt":
            txt = PDFService.pdf_to_text(file_bytes)
            output_bytes = txt.encode("utf-8")
            out_ext = ".txt"
            out_mime = "text/plain"

        elif operation == "docx_to_pdf":
            output_bytes = PDFService.docx_to_pdf(file_bytes)
            out_ext = ".pdf"
            out_mime = "application/pdf"

        else:
            raise HTTPException(400, f"Unsupported developer conversion operation: {operation}")

        out_name = f"{base}_converted{out_ext}"
        out_path = generate_storage_path(api_user.id, out_name, "api_outputs")
        await storage.upload(output_bytes, out_path, out_mime)

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=api_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type=out_mime,
            file_size=len(output_bytes),
            file_extension=out_ext,
            status=FileStatus.COMPLETED,
            tool_type="developer_convert",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()

        return {
            "status": "success",
            "operation": operation,
            "input_filename": safe_name,
            "output_filename": out_name,
            "output_file_id": out_file.id,
            "file_size": len(output_bytes),
            "download_url": storage.get_url(out_file.id, out_name),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"API conversion failed: {str(e)[:200]}")
