"""
ConvertXAI — Resource Ownership Verification (Security Essential #10 — Prevent IDOR)
Reusable FastAPI dependencies that enforce strict user-scoped access control
on files, jobs, and other per-user resources.

IDOR (Insecure Direct Object Reference) attacks occur when an attacker
manipulates resource IDs (e.g., file_id, job_id) to access other users' data.

This module provides:
  1. verify_file_ownership()  — ensures the authenticated user owns the file
  2. verify_job_ownership()   — ensures the authenticated user owns the job
  3. verify_resource_ownership() — generic ownership check for any model
"""

import logging
from typing import Optional, Type

from fastapi import Depends, HTTPException, Path, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import File as FileModel
from app.models import Job, User
from app.security.dependencies import get_current_user

logger = logging.getLogger("convertxai.security.ownership")


async def verify_file_ownership(
    file_id: str = Path(..., description="File ID to verify ownership"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileModel:
    """
    FastAPI dependency: Verify the authenticated user owns the requested file.

    Raises HTTP 404 (not 403) to prevent resource enumeration —
    an attacker cannot distinguish between "doesn't exist" and "not yours".

    Usage:
        @router.get("/files/{file_id}")
        async def get_file(file: FileModel = Depends(verify_file_ownership)):
            return file
    """
    result = await db.execute(
        select(FileModel).where(
            FileModel.id == file_id,
            FileModel.user_id == current_user.id,
        )
    )
    file = result.scalar_one_or_none()

    if file is None:
        # Admin override: admins can access any file for support/debugging
        if getattr(current_user, "role", None) == "admin":
            admin_result = await db.execute(select(FileModel).where(FileModel.id == file_id))
            admin_file = admin_result.scalar_one_or_none()
            if admin_file:
                logger.info(
                    f"[IDOR] Admin {current_user.id} accessed file {file_id} owned by user {admin_file.user_id}"
                )
                return admin_file

        logger.warning(
            f"[IDOR] User {current_user.id} attempted to access file {file_id} which they do not own or does not exist"
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )

    return file


async def verify_job_ownership(
    job_id: str = Path(..., description="Job ID to verify ownership"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Job:
    """
    FastAPI dependency: Verify the authenticated user owns the requested job.

    Uses the same 404-instead-of-403 strategy to prevent resource enumeration.

    Usage:
        @router.get("/jobs/{job_id}")
        async def get_job(job: Job = Depends(verify_job_ownership)):
            return job
    """
    result = await db.execute(
        select(Job).where(
            Job.id == job_id,
            Job.user_id == current_user.id,
        )
    )
    job = result.scalar_one_or_none()

    if job is None:
        # Admin override
        if getattr(current_user, "role", None) == "admin":
            admin_result = await db.execute(select(Job).where(Job.id == job_id))
            admin_job = admin_result.scalar_one_or_none()
            if admin_job:
                logger.info(f"[IDOR] Admin {current_user.id} accessed job {job_id} owned by user {admin_job.user_id}")
                return admin_job

        logger.warning(
            f"[IDOR] User {current_user.id} attempted to access job {job_id} which they do not own or does not exist"
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found",
        )

    return job


async def verify_resource_ownership_check(
    resource_id: str,
    user_id: str,
    model_class: Type,
    db: AsyncSession,
    *,
    id_column: str = "id",
    user_column: str = "user_id",
    admin_override: bool = False,
    is_admin: bool = False,
) -> Optional[object]:
    """
    Generic ownership verification for any SQLAlchemy model.

    Args:
        resource_id: The ID of the resource to check
        user_id: The ID of the authenticated user
        model_class: The SQLAlchemy model class (e.g., FileModel, Job)
        db: Database session
        id_column: Name of the primary key column (default: "id")
        user_column: Name of the user ownership column (default: "user_id")
        admin_override: Whether to allow admin access to any resource
        is_admin: Whether the current user is an admin

    Returns:
        The resource object if ownership is verified, None otherwise
    """
    id_col = getattr(model_class, id_column)
    user_col = getattr(model_class, user_column)

    result = await db.execute(select(model_class).where(id_col == resource_id, user_col == user_id))
    resource = result.scalar_one_or_none()

    if resource is None and admin_override and is_admin:
        result = await db.execute(select(model_class).where(id_col == resource_id))
        resource = result.scalar_one_or_none()
        if resource:
            logger.info(
                f"[IDOR] Admin override: accessed {model_class.__tablename__} "
                f"{resource_id} owned by {getattr(resource, user_column, 'unknown')}"
            )

    return resource


async def verify_rag_documents_access(
    db: AsyncSession,
    target_ids: list[str],
    current_user: User,
    guest_state: object | None = None,
) -> dict[str, object]:
    """
    Verify caller ownership over every document ID in `target_ids` before
    reading chunks or downloading raw document bytes for RAG queries.
    Raises HTTP 404 (anti-enumeration) if any requested document is missing or unowned.
    """
    from fastapi import HTTPException
    from sqlalchemy import select

    from app.models import File as FileModel

    if not target_ids:
        return {}

    role_raw = getattr(current_user, "role", None)
    role_val = getattr(role_raw, "value", role_raw)
    is_admin = role_val == "admin"
    uid = str(getattr(current_user, "id", "") or "")
    is_guest = uid.startswith("guest_") or bool(getattr(current_user, "is_guest", False))
    guest_doc_ids = set(getattr(guest_state, "uploaded_doc_ids", []) or []) if guest_state else set()

    files_res = await db.execute(select(FileModel).where(FileModel.id.in_(target_ids)))
    files_by_id = {f.id: f for f in files_res.scalars().all()}

    for tid in target_ids:
        f = files_by_id.get(tid)
        if f is None:
            raise HTTPException(status_code=404, detail="Document not found")
        owner_id = str(getattr(f, "user_id", "") or "")
        allowed = (
            is_admin
            or owner_id == uid
            or (is_guest and tid in guest_doc_ids and (owner_id.startswith("guest_") or owner_id == "guest_user_id"))
        )
        if not allowed:
            raise HTTPException(status_code=404, detail="Document not found")

    return files_by_id
