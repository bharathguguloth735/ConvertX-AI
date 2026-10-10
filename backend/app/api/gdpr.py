"""
DocuFlow AI — GDPR / Data Rights API
Endpoints for user data export, account deletion, and consent management.
All endpoints require authenticated users. Deletion is irreversible.
"""
import logging
import asyncio
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel

from app.database import get_db
from app.security.dependencies import get_current_user

logger = logging.getLogger("docuflow.gdpr")

router = APIRouter(prefix="/api/user", tags=["GDPR & Data Rights"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class DeleteAccountRequest(BaseModel):
    confirmation: str  # User must type "DELETE MY ACCOUNT" to confirm
    reason: Optional[str] = None


class DataExportResponse(BaseModel):
    email: str
    name: str
    created_at: Optional[str]
    account_type: str
    files_count: int
    message: str


# ─── Helpers ──────────────────────────────────────────────────────────────────

async def _purge_user_data(user_id: str, db: AsyncSession) -> None:
    """
    Background task: irreversibly anonymize and purge user account and all personal data
    in compliance with GDPR Article 17 (Right to Erasure) & DPDP Act.
    - Gathers and deletes all storage files (files, student IDs, social media downloads)
    - Purges all storage prefixes across S3 and local storage (uploads, processed, social, students)
    - Deletes all personal and transactional artifacts (files, webhooks, API keys, OCR, invoices, AI prompts)
    - Scrubs PII from support tickets and payment transaction logs
    - Revokes all active sessions & tokens
    - Irreversibly anonymizes the user account record and marks it inactive
    """
    from sqlalchemy import text
    try:
        logger.info(f"[GDPR] Starting comprehensive data purge for user_id={user_id}")

        # ── Step 1: Collect individual file storage paths ────────────────────
        storage_keys: set[str] = set()

        # 1a. Uploaded files
        try:
            result = await db.execute(
                text("SELECT storage_path FROM files WHERE user_id = :uid"),
                {"uid": user_id},
            )
            for row in result.fetchall():
                if row.storage_path:
                    storage_keys.add(row.storage_path)
        except Exception as e:
            logger.warning(f"[GDPR] Could not fetch file records for user_id={user_id}: {e}")

        # 1b. Student verification document IDs
        try:
            result = await db.execute(
                text("SELECT id_card_path FROM student_verifications WHERE user_id = :uid"),
                {"uid": user_id},
            )
            for row in result.fetchall():
                if row.id_card_path:
                    storage_keys.add(row.id_card_path)
        except Exception as e:
            logger.warning(f"[GDPR] Could not fetch student ID paths for user_id={user_id}: {e}")

        # 1c. Social media downloaded media
        try:
            result = await db.execute(
                text("SELECT storage_path FROM social_media_downloads WHERE user_id = :uid"),
                {"uid": user_id},
            )
            for row in result.fetchall():
                if row.storage_path:
                    storage_keys.add(row.storage_path)
        except Exception as e:
            logger.warning(f"[GDPR] Could not fetch social media paths for user_id={user_id}: {e}")

        # ── Step 2: Delete files and purge storage prefixes (Local & S3) ─────
        from app.services.storage.storage_service import storage
        deleted_count = 0
        for key in storage_keys:
            try:
                await storage.delete(key)
                deleted_count += 1
            except Exception as file_err:
                logger.warning(f"[GDPR] Could not delete storage key '{key}': {file_err}")

        # Purge all user directory prefixes across storage backend (S3 bucket or local FS)
        user_prefixes = [
            f"uploads/{user_id}",
            f"processed/{user_id}",
            f"social/{user_id}",
            f"students/{user_id}",
            f"user_{user_id}",
            f"temp/{user_id}",
        ]
        total_prefix_purged = 0
        for prefix in user_prefixes:
            try:
                purged = await storage.delete_prefix(prefix)
                total_prefix_purged += purged
            except Exception as prefix_err:
                logger.warning(f"[GDPR] Prefix purge warning for '{prefix}': {prefix_err}")

        logger.info(
            f"[GDPR] Storage purge complete for user_id={user_id}: "
            f"{deleted_count} direct objects, {total_prefix_purged} prefix objects deleted."
        )

        # ── Step 3: Delete DB records containing personal files & integrations
        db_cleanup_tables = [
            ("student_verifications", "user_id"),
            ("social_media_downloads", "user_id"),
            ("invoice_results", "user_id"),
            ("ocr_results", "user_id"),
            ("ai_requests", "user_id"),
            ("tool_usages", "user_id"),
            ("api_keys", "user_id"),
            ("webhook_endpoints", "user_id"),
            ("files", "user_id"),
            ("jobs", "user_id"),
            ("sessions", "user_id"),
        ]
        for tbl, col in db_cleanup_tables:
            try:
                await db.execute(text(f"DELETE FROM {tbl} WHERE {col} = :uid"), {"uid": user_id})
            except Exception as tbl_err:
                logger.warning(f"[GDPR] Table cleanup warning for {tbl}: {tbl_err}")

        # ── Step 4: Scrub PII from retained compliance tables ────────────────
        try:
            await db.execute(
                text("""
                    UPDATE payment_transactions
                    SET billing_name = '[PURGED]', billing_email = '[PURGED]'
                    WHERE user_id = :uid
                """),
                {"uid": user_id},
            )
        except Exception as pay_err:
            logger.warning(f"[GDPR] Payment scrubbing notice for user_id={user_id}: {pay_err}")

        try:
            await db.execute(
                text("""
                    UPDATE support_tickets
                    SET user_name = 'Deleted User', user_email = 'deleted@docuflow.deleted', message = '[PURGED BY USER REQUEST]'
                    WHERE user_id = :uid
                """),
                {"uid": user_id},
            )
        except Exception as ticket_err:
            logger.warning(f"[GDPR] Ticket scrubbing notice for user_id={user_id}: {ticket_err}")

        # ── Step 5: Anonymize user account record & mark inactive ─────────────
        anon_email = f"deleted_{user_id[:8]}@docuflow.deleted"
        await db.execute(
            text("""
                UPDATE users
                SET
                    email = :anon_email,
                    username = :anon_user,
                    full_name = 'Deleted User',
                    hashed_password = '',
                    avatar_url = NULL,
                    is_active = false,
                    is_email_verified = false,
                    storage_used_bytes = 0,
                    ai_requests_used = 0,
                    conversions_used = 0
                WHERE id = :user_id
            """),
            {
                "anon_email": anon_email,
                "anon_user": f"deleted_{user_id[:8]}",
                "user_id": user_id,
            },
        )
        await db.commit()
        logger.info(f"[GDPR] Successfully purged and anonymized user_id={user_id}")

    except Exception as exc:
        await db.rollback()
        logger.error(f"[GDPR] Data purge FAILED for user_id={user_id}: {exc}")
        raise



# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/export-data", summary="Export all my personal data")
async def export_my_data(
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    GDPR Article 20 — Data Portability.
    Returns a JSON summary of all data held for the authenticated user.
    """
    from sqlalchemy import text

    # Count files
    try:
        result = await db.execute(
            text("SELECT COUNT(*) FROM files WHERE user_id = :uid"),
            {"uid": current_user.id},
        )
        files_count = result.scalar() or 0
    except Exception:
        files_count = 0

    # Gather file metadata
    try:
        result = await db.execute(
            text("SELECT filename, file_size, created_at FROM files WHERE user_id = :uid ORDER BY created_at DESC LIMIT 50"),
            {"uid": current_user.id},
        )
        files = [dict(row._mapping) for row in result.fetchall()]
    except Exception:
        files = []

    export_data = {
        "export_generated_at": datetime.now(timezone.utc).isoformat(),
        "export_format": "JSON",
        "account": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": getattr(current_user, "full_name", ""),
            "account_type": getattr(current_user, "role", "user"),
            "is_active": getattr(current_user, "is_active", True),
            "created_at": (
                current_user.created_at.isoformat()
                if hasattr(current_user, "created_at") and current_user.created_at
                else None
            ),
        },
        "files": {
            "total_count": files_count,
            "recent_50": files,
        },
        "data_retention_policy": (
            "Uploaded files are automatically deleted after processing "
            "(default: 2 hours for temporary files). "
            "Account data is retained while your account is active."
        ),
        "rights": {
            "delete_account": "POST /api/user/delete-account",
            "cookie_policy":  "/cookies",
            "privacy_policy": "/privacy",
            "contact":        "support@docuflowai.com",
        },
    }

    logger.info(f"[GDPR] Data export generated for user_id={current_user.id}")
    return export_data


@router.post("/delete-account", summary="Permanently delete my account and all data")
async def delete_my_account(
    request: DeleteAccountRequest,
    background_tasks: BackgroundTasks,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    GDPR Article 17 — Right to Erasure.
    Permanently and irreversibly deletes the authenticated user's account
    and all associated data. Requires explicit confirmation phrase.
    """
    REQUIRED_PHRASE = "DELETE MY ACCOUNT"

    if request.confirmation.strip().upper() != REQUIRED_PHRASE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Confirmation phrase mismatch. "
                f"You must type exactly: \"{REQUIRED_PHRASE}\""
            ),
        )

    user_id = current_user.id
    user_email = current_user.email

    logger.info(
        f"[GDPR] Account deletion requested for user_id={user_id} "
        f"email={user_email} reason='{request.reason or 'not provided'}'"
    )

    # Queue the actual purge as a background task so the response returns quickly
    background_tasks.add_task(_purge_user_data, user_id, db)

    return {
        "success": True,
        "message": (
            "Your account and all associated data have been scheduled for permanent deletion. "
            "This process typically completes within a few minutes. "
            "You will be automatically logged out."
        ),
        "deleted_email": user_email,
        "requested_at": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/request-deletion", summary="Request data deletion (email-based)")
async def request_data_deletion(
    current_user=Depends(get_current_user),
):
    """
    Submit a data deletion request. Useful for users who want
    a human-reviewed deletion rather than instant self-service.
    """
    logger.info(
        f"[GDPR] Manual deletion request submitted by user_id={current_user.id}"
    )
    return {
        "success": True,
        "message": (
            "Your data deletion request has been received. "
            "Our team will process it within 30 days and send a confirmation to your email. "
            "For immediate self-service deletion, use the 'Delete Account' option in Dashboard → Settings."
        ),
        "contact": "support@docuflowai.com",
    }
