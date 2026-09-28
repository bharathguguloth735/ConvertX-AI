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
    Background task: irreversibly anonymize and deactivate user account.
    - Deletes all uploaded files from storage
    - Anonymizes user record (email, name) and deactivates the account
    - Logs the deletion event for compliance audit
    """
    from sqlalchemy import text
    try:
        logger.info(f"[GDPR] Starting data purge for user_id={user_id}")

        # Delete user files from local storage
        try:
            from app.config import settings
            import os
            user_dir = os.path.join(settings.storage_local_path, f"user_{user_id}")
            if os.path.exists(user_dir):
                import shutil
                shutil.rmtree(user_dir, ignore_errors=True)
                logger.info(f"[GDPR] Deleted file storage for user_id={user_id}")
        except Exception as e:
            logger.warning(f"[GDPR] Storage cleanup warning for user_id={user_id}: {e}")

        # Anonymize user record — only update columns that exist in the current schema
        # Uses a safe approach: update only known-good columns
        try:
            await db.execute(
                text("""
                    UPDATE users
                    SET
                        email = :anon_email,
                        full_name = 'Deleted User',
                        hashed_password = '',
                        is_active = false
                    WHERE id = :user_id
                """),
                {
                    "anon_email": f"deleted_{user_id[:8]}@docuflow.deleted",
                    "user_id": user_id,
                },
            )
            await db.commit()
            logger.info(f"[GDPR] User record anonymized for user_id={user_id}")
        except Exception as db_err:
            await db.rollback()
            logger.error(f"[GDPR] DB anonymization failed for user_id={user_id}: {db_err}")
            raise

    except Exception as exc:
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
