"""
ConvertXAI — PDF Common Helpers
Shared utility functions for PDF endpoint routers.
"""

import json
import uuid
from typing import List, Optional, Tuple

from fastapi import HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import File as FileModel
from app.models import FileStatus, JobStatus, ProcessingJob, ToolCategory, User
from app.security.file_validation import detect_mime_type, get_file_hash, sanitize_filename
from app.security.idempotency import get_idempotent_result, save_idempotent_result
from app.services.storage.storage_service import generate_storage_path, storage
from app.utils.file_validator import validate_file_magic


async def _create_job(
    db: AsyncSession,
    user_id: str,
    job_type: str,
    input_file_id: str,
    options: dict,
    idempotency_key: Optional[str] = None,
) -> ProcessingJob:
    """Create a new pending ProcessingJob in the database with idempotency protection."""
    idemp_key = idempotency_key or (options.get("idempotency_key") if isinstance(options, dict) else None)
    if idemp_key:
        cached = await get_idempotent_result(idemp_key)
        if cached and "job_id" in cached:
            res = await db.execute(select(ProcessingJob).where(ProcessingJob.id == cached["job_id"]))
            existing_job = res.scalar_one_or_none()
            if existing_job:
                return existing_job

    opt_str = json.dumps(options) if isinstance(options, dict) else str(options) if options else None
    job = ProcessingJob(
        id=str(uuid.uuid4()),
        user_id=user_id,
        job_type=job_type,
        category=ToolCategory.PDF.value,
        status=JobStatus.PENDING.value,
        input_file_id=input_file_id,
        options=opt_str,
    )
    db.add(job)
    await db.flush()

    if idemp_key:
        await save_idempotent_result(idemp_key, {"job_id": job.id, "status": job.status})

    return job


async def _upload_temp_file(
    file: UploadFile, user_id: str, db: AsyncSession, current_user: User
) -> Tuple[FileModel, bytes]:
    """Upload a file and create a DB record. Returns (file_record, file_bytes).

    Performs magic-byte validation to reject disguised executables and spoofed files
    before storing, preventing malicious content from reaching the processing pipeline.
    """
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "Empty file")

    # Enforce tier-specific file size and storage quota according to Plan Comparison
    from app.security.plan_limits import check_max_file_size, check_storage_quota

    check_max_file_size(current_user, len(file_bytes))
    check_storage_quota(current_user, incoming_bytes=len(file_bytes))

    # ── Magic-byte security check ───────────────────────────────────────────────
    safe_name = sanitize_filename(file.filename or "upload.pdf")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else ""
    category = (
        "pdf"
        if ext == "pdf"
        else "image"
        if ext in {"png", "jpg", "jpeg", "webp", "gif", "tiff", "tif", "bmp"}
        else None
    )

    is_valid, reason = validate_file_magic(file_bytes[:32], safe_name, expected_category=category)
    if not is_valid:
        raise HTTPException(
            status_code=422,
            detail=f"File rejected by security scanner: {reason}",
        )
    # ───────────────────────────────────────────────────────────────────────────

    detected_mime = detect_mime_type(file_bytes, safe_name)
    file_hash = get_file_hash(file_bytes)
    path = generate_storage_path(user_id, safe_name)
    await storage.upload(file_bytes, path, detected_mime)

    db_file = FileModel(
        id=str(uuid.uuid4()),
        user_id=user_id,
        file_hash=file_hash,
        original_filename=safe_name,
        stored_filename=path.split("/")[-1],
        storage_path=path,
        mime_type=detected_mime,
        file_size=len(file_bytes),
        file_extension=ext,
        status=FileStatus.UPLOADED.value,
        category=ToolCategory.PDF.value,
    )
    db.add(db_file)
    await db.flush()
    from app.services.tool_file_mongo import sync_orm_file_now

    await sync_orm_file_now(db_file, file_bytes=file_bytes)
    return db_file, file_bytes


def _parse_page_ranges(pages_str: str) -> List[int]:
    """Parse string like '1,3,5-7' into a list of 1-based page numbers."""
    pages = set()
    for part in pages_str.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            try:
                start, end = map(int, part.split("-"))
                pages.update(range(start, end + 1))
            except ValueError:
                pass
        else:
            try:
                pages.add(int(part))
            except ValueError:
                pass
    return sorted(list(pages))


def clean_file_stem(filename: str) -> str:
    """Normalize and clean output filename stem from repeated extension suffixes."""
    from pathlib import Path

    name = Path(filename).name
    stem = name.rsplit(".", 1)[0] if "." in name else name
    if "_" in stem:
        parts = stem.split("_")
        cleaned_parts = []
        for p in parts:
            p_clean = (
                p.replace(".pdf", "").replace(".png", "").replace(".jpg", "").replace(".jpeg", "").replace(".webp", "")
            )
            if not cleaned_parts or p_clean != cleaned_parts[-1]:
                cleaned_parts.append(p_clean)
        stem = "_".join(cleaned_parts)
    for suffix in ["_with_pages", "_numbered", "_converted", "_organized"]:
        if stem.endswith(suffix):
            stem = stem[: -len(suffix)]
    return stem or "document"
