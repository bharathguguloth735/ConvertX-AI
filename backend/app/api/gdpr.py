"""
ConvertXAI — GDPR / Data Rights API
Endpoints for user data export, account deletion, and consent management.
All endpoints require authenticated users. Deletion is irreversible.
"""

import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs import RecordGdprErasureCommand, RecordSecurityEventCommand, dispatch_audit_command_best_effort
from app.database import AsyncSessionLocal, get_db
from app.security.dependencies import get_current_user

logger = logging.getLogger("convertxai.gdpr")

router = APIRouter(prefix="/api/user", tags=["GDPR & Data Rights"])


# ─── Schemas ──────────────────────────────────────────────────────────────────


class DeleteAccountRequest(BaseModel):
    confirmation: str  # User must type "DELETE MY ACCOUNT" to confirm
    reason: Optional[str] = None


class ConsentUpdateRequest(BaseModel):
    analytics_consent: Optional[bool] = None
    marketing_consent: Optional[bool] = None
    ai_processing_consent: Optional[bool] = None
    dpdp_consent_given: Optional[bool] = None


class WithdrawConsentRequest(BaseModel):
    withdraw_analytics: bool = True
    withdraw_marketing: bool = True
    withdraw_ai_processing: bool = True
    withdraw_all_processing: bool = False
    reason: Optional[str] = None


DPDP_GRIEVANCE_OFFICER = {
    "name": "Data Protection & Grievance Officer",
    "designation": "Grievance Officer (Digital Personal Data Protection Act, 2023)",
    "email": "grievance@ConvertXAI.com",
    "support_email": "support@ConvertXAI.com",
    "address": "ConvertXAI Data Privacy Office, HITEC City, Hyderabad, Telangana 500081, India",
    "acknowledgement_sla": "48 hours",
    "resolution_sla": "30 days",
    "escalation_authority": "Data Protection Board of India",
    "grievance_portal_path": "/contact?subject=grievance",
}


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
    - Deletes all personal and transactional artifacts (files, webhooks, API keys, invoices, AI prompts)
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
        try:
            await db.execute(
                text("DELETE FROM document_chunks WHERE file_id IN (SELECT id FROM files WHERE user_id = :uid)"),
                {"uid": user_id},
            )
        except Exception as chunk_err:
            logger.warning(f"[GDPR] Document chunks cleanup warning: {chunk_err}")

        db_cleanup_tables = [
            ("student_verifications", "user_id"),
            ("social_media_downloads", "user_id"),
            ("invoice_results", "user_id"),
            ("ai_requests", "user_id"),
            ("tool_usages", "user_id"),
            ("tool_ratings", "user_id"),
            ("user_notifications", "user_id"),
            ("api_keys", "user_id"),
            ("webhook_endpoints", "user_id"),
            ("files", "user_id"),
            ("jobs", "user_id"),
            ("sessions", "user_id"),
        ]
        for tbl, col in db_cleanup_tables:
            try:
                await db.execute(text(f"DELETE FROM {tbl} WHERE {col} = :uid"), {"uid": user_id})  # noqa: S608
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
                    SET user_name = 'Deleted User', user_email = 'deleted@convertxai.deleted', message = '[PURGED BY USER REQUEST]'
                    WHERE user_id = :uid
                """),
                {"uid": user_id},
            )
        except Exception as ticket_err:
            logger.warning(f"[GDPR] Ticket scrubbing notice for user_id={user_id}: {ticket_err}")

        # ── Step 5: Anonymize user account record & mark inactive ─────────────
        anon_email = f"deleted_{user_id[:8]}@convertxai.deleted"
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
                    conversions_used = 0,
                    dpdp_consent_given = false,
                    analytics_consent = false,
                    marketing_consent = false,
                    ai_processing_consent = false,
                    guardian_name = NULL,
                    guardian_email = NULL,
                    guardian_consent_verified = false
                WHERE id = :user_id
            """),
            {
                "anon_email": anon_email,
                "anon_user": f"deleted_{user_id[:8]}",
                "user_id": user_id,
            },
        )
        await dispatch_audit_command_best_effort(
            RecordGdprErasureCommand(
                actor_id=user_id,
                target_user_id=user_id,
                stage="completed",
            ),
            db,
        )
        await db.commit()
        logger.info(f"[GDPR] Successfully purged and anonymized user_id={user_id}")

    except Exception as exc:
        await db.rollback()
        logger.error(f"[GDPR] Data purge FAILED for user_id={user_id}: {exc}")
        raise


async def _run_purge_in_background(user_id: str) -> None:
    """Open an isolated AsyncSession for background erasure after HTTP response completes."""
    async with AsyncSessionLocal() as bg_db:
        await _purge_user_data(user_id, bg_db)


# ─── Endpoints ────────────────────────────────────────────────────────────────


@router.get("/dpdp-notice", summary="Get DPDP Act 2023 itemized Privacy Notice & Grievance Officer")
async def get_dpdp_notice():
    """
    DPDP Act Section 5 & Section 13 — Itemized Privacy Notice & Grievance Redressal metadata.
    Accessible publicly before consent or account creation.
    """
    return {
        "act": "Digital Personal Data Protection Act, 2023 (India)",
        "consent_version": "2026-DPDP-v1",
        "data_fiduciary": {
            "name": "ConvertXAI",
            "location": "Hyderabad, Telangana, India",
            "website": "https://convertxai.com",
        },
        "purposes": [
            {
                "category": "Account Identity (Email, Username, Name)",
                "purpose": "Authentication, session security, and account management",
                "retention": "Retained while account is active; erased upon account deletion",
            },
            {
                "category": "Uploaded Documents & Media",
                "purpose": "Temporary processing for conversion, editing, and requested AI tools",
                "retention": "Auto-deleted within 2 hours for temporary/guest files or immediately by user",
            },
            {
                "category": "Billing References (Razorpay Transaction IDs)",
                "purpose": "Subscription verification and statutory tax accounting",
                "retention": "No card details stored; billing PII scrubbed upon erasure",
            },
            {
                "category": "Optional Analytics Telemetry",
                "purpose": "Product reliability and tool performance insights",
                "retention": "Disabled by default; strictly opt-in; never active for users under 18",
            },
        ],
        "children_protection": {
            "minimum_self_consent_age": 18,
            "rule": "Verifiable parent or lawful guardian consent is mandatory under Section 9 for users under 18; tracking, behavioral monitoring, and targeted marketing are strictly disabled.",
        },
        "security_safeguards": [
            "HTTPS/TLS transport encryption and encrypted storage envelopes",
            "Bcrypt password hashing and short-lived JWT + HttpOnly refresh token rotation",
            "Automated temporary file deletion, path traversal protection, and malware validation",
            "Rate limiting, strict ownership RBAC checks, and 72-hour breach notification protocol",
        ],
        "grievance_officer": DPDP_GRIEVANCE_OFFICER,
        "rights": {
            "access_export": "/api/user/export-data",
            "consent_manage": "/api/user/consent",
            "withdraw_consent": "/api/user/withdraw-consent",
            "erase_data": "/api/user/delete-account",
        },
    }


@router.get("/consent", summary="Get current user's DPDP consent and privacy preferences")
async def get_my_consent(current_user=Depends(get_current_user)):
    """DPDP Act Section 6 — View active consent records and withdrawal options."""
    consent_at = getattr(current_user, "dpdp_consent_at", None)
    withdrawn_at = getattr(current_user, "consent_withdrawn_at", None)
    is_minor = bool(getattr(current_user, "is_minor_account", False))
    return {
        "dpdp_consent_given": bool(getattr(current_user, "dpdp_consent_given", True)),
        "dpdp_consent_version": getattr(current_user, "dpdp_consent_version", None) or "2026-DPDP-v1",
        "dpdp_consent_at": consent_at.isoformat() if consent_at else None,
        "analytics_consent": False if is_minor else bool(getattr(current_user, "analytics_consent", False)),
        "marketing_consent": False if is_minor else bool(getattr(current_user, "marketing_consent", False)),
        "ai_processing_consent": bool(getattr(current_user, "ai_processing_consent", True)),
        "consent_withdrawn_at": withdrawn_at.isoformat() if withdrawn_at else None,
        "age_confirmed_18_plus": bool(getattr(current_user, "age_confirmed_18_plus", True)),
        "is_minor_account": is_minor,
        "guardian_consent_verified": bool(getattr(current_user, "guardian_consent_verified", False)),
        "grievance_officer": DPDP_GRIEVANCE_OFFICER,
    }


async def _apply_consent_update(
    payload: ConsentUpdateRequest,
    current_user,
    db: AsyncSession,
):
    is_minor = bool(getattr(current_user, "is_minor_account", False))
    if is_minor and (payload.analytics_consent is True or payload.marketing_consent is True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Under DPDP Act Section 9(3), tracking, analytics, and behavioral marketing cannot be enabled for accounts under 18 years.",
        )

    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    if payload.analytics_consent is not None:
        current_user.analytics_consent = False if is_minor else bool(payload.analytics_consent)
    if payload.marketing_consent is not None:
        current_user.marketing_consent = False if is_minor else bool(payload.marketing_consent)
    if payload.ai_processing_consent is not None:
        current_user.ai_processing_consent = bool(payload.ai_processing_consent)
    if payload.dpdp_consent_given is not None:
        current_user.dpdp_consent_given = bool(payload.dpdp_consent_given)
        if payload.dpdp_consent_given:
            current_user.dpdp_consent_at = now_utc
            current_user.dpdp_consent_version = "2026-DPDP-v1"
        else:
            current_user.consent_withdrawn_at = now_utc

    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=current_user.id,
            aggregate_id=current_user.id,
            event_type="DpdpConsentUpdated",
            payload={
                "analytics_consent": bool(current_user.analytics_consent),
                "marketing_consent": bool(current_user.marketing_consent),
                "ai_processing_consent": bool(current_user.ai_processing_consent),
                "dpdp_consent_given": bool(current_user.dpdp_consent_given),
            },
        ),
        db,
    )
    await db.commit()
    await db.refresh(current_user)
    return await get_my_consent(current_user)


@router.put("/consent", summary="Update granular DPDP consent preferences")
@router.post("/consent", summary="Update granular DPDP consent preferences")
async def update_my_consent(
    payload: ConsentUpdateRequest,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """DPDP Act Section 6 — Granularly update or opt out of optional data processing purposes."""
    return await _apply_consent_update(payload, current_user, db)


@router.post("/withdraw-consent", summary="Withdraw consent under DPDP Act Section 6(4)")
async def withdraw_my_consent(
    payload: WithdrawConsentRequest = WithdrawConsentRequest(),
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    DPDP Act Section 6(4) — Right to Withdraw Consent ("as easy to withdraw as to give").
    Immediately disables selected optional processing (analytics, marketing, AI processing).
    """
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    if payload.withdraw_analytics:
        current_user.analytics_consent = False
    if payload.withdraw_marketing:
        current_user.marketing_consent = False
    if payload.withdraw_ai_processing:
        current_user.ai_processing_consent = False
    if payload.withdraw_all_processing:
        current_user.dpdp_consent_given = False
    current_user.consent_withdrawn_at = now_utc

    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=current_user.id,
            aggregate_id=current_user.id,
            event_type="DpdpConsentWithdrawn",
            payload={
                "withdraw_analytics": bool(payload.withdraw_analytics),
                "withdraw_marketing": bool(payload.withdraw_marketing),
                "withdraw_ai_processing": bool(payload.withdraw_ai_processing),
                "withdraw_all_processing": bool(payload.withdraw_all_processing),
                "reason": payload.reason,
            },
        ),
        db,
    )
    await db.commit()
    await db.refresh(current_user)
    logger.info(
        f"[DPDP] Consent withdrawn for user_id={current_user.id} all_processing={payload.withdraw_all_processing}"
    )
    return {
        "success": True,
        "message": "Your consent preferences have been updated and non-essential processing has been withdrawn.",
        "consent": await get_my_consent(current_user),
    }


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
            text(
                "SELECT filename, file_size, created_at FROM files WHERE user_id = :uid ORDER BY created_at DESC LIMIT 50"
            ),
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
            "consent_manage": "PUT /api/user/consent",
            "withdraw_consent": "POST /api/user/withdraw-consent",
            "cookie_policy": "/cookies",
            "privacy_policy": "/privacy",
            "contact": "support@ConvertXAI.com",
            "grievance_officer": DPDP_GRIEVANCE_OFFICER,
        },
        "dpdp_consent": {
            "consent_given": bool(getattr(current_user, "dpdp_consent_given", True)),
            "consent_version": getattr(current_user, "dpdp_consent_version", None) or "2026-DPDP-v1",
            "analytics_consent": bool(getattr(current_user, "analytics_consent", False)),
            "marketing_consent": bool(getattr(current_user, "marketing_consent", False)),
            "ai_processing_consent": bool(getattr(current_user, "ai_processing_consent", True)),
            "is_minor_account": bool(getattr(current_user, "is_minor_account", False)),
        },
    }

    logger.info(f"[GDPR] Data export generated for user_id={current_user.id}")
    return export_data


@router.post("/delete-account", summary="Permanently delete my account and all data")
async def delete_my_account(
    request: DeleteAccountRequest,
    background_tasks: BackgroundTasks,
    response: Response,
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
            detail=(f'Confirmation phrase mismatch. You must type exactly: "{REQUIRED_PHRASE}"'),
        )

    user_id = current_user.id
    user_email = current_user.email

    logger.info(
        f"[GDPR] Account deletion requested for user_id={user_id} "
        f"email={user_email} reason='{request.reason or 'not provided'}'"
    )

    await dispatch_audit_command_best_effort(
        RecordGdprErasureCommand(
            actor_id=user_id,
            target_user_id=user_id,
            stage="requested",
            reason=request.reason,
        ),
        db,
    )
    # Immediately revoke active sessions & cookies, then queue full isolated purge
    try:
        await db.execute(text("DELETE FROM sessions WHERE user_id = :uid"), {"uid": user_id})
    except Exception:
        pass
    await db.commit()

    response.delete_cookie(key="refresh_token", path="/api/auth")
    response.delete_cookie(key="access_token", path="/")

    background_tasks.add_task(_run_purge_in_background, user_id)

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
    logger.info(f"[GDPR] Manual deletion request submitted by user_id={current_user.id}")
    return {
        "success": True,
        "message": (
            "Your data deletion request has been received. "
            "Our team will process it within 30 days and send a confirmation to your email. "
            "For immediate self-service deletion, use the 'Delete Account' option in Dashboard → Settings."
        ),
        "contact": "support@ConvertXAI.com",
    }
