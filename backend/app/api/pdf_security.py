"""
ConvertXAI — PDF Security & Privacy API Router
Handles password encryption/decryption and automated PII scanning & redactions.
"""

import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.pdf_common import _upload_temp_file
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.services.pdf.pdf_service import PDFService
from app.services.pdf.pii_redaction_service import PIIRedactionService
from app.services.storage.storage_service import generate_storage_path, storage

router = APIRouter(tags=["PDF Security"])


@router.post("/protect")
async def protect_pdf(
    file: UploadFile = File(...),
    password: str = Form(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Encrypt a PDF with a password."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        protected = PDFService.protect_pdf(file_bytes, password)
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_protected.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(protected, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(protected),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="protect",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()
        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
        }
    except Exception as e:
        raise HTTPException(500, f"Protection failed: {str(e)[:200]}")


@router.post("/unlock")
async def unlock_pdf(
    file: UploadFile = File(...),
    password: str = Form(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Decrypt a PDF with a password."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        unlocked = PDFService.unlock_pdf(file_bytes, password)
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_unlocked.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(unlocked, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(unlocked),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="unlock",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()
        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
        }
    except ValueError as ve:
        raise HTTPException(400, str(ve))
    except Exception as e:
        raise HTTPException(500, f"Unlock failed: {str(e)[:200]}")


@router.post("/scan-pii")
async def scan_pdf_pii(
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Scan PDF for sensitive PII entities (Emails, Phones, Credit Cards, Aadhaar, SSN, PAN)."""
    file_bytes = b""
    filename = "document.pdf"
    target_file_id = file_id

    if file:
        file_bytes = await file.read()
        filename = sanitize_filename(file.filename or "scan.pdf")
        path = generate_storage_path(current_user.id, filename, "redact_sources")
        await storage.upload(file_bytes, path, "application/pdf")
        db_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=filename,
            stored_filename=filename,
            storage_path=path,
            mime_type="application/pdf",
            file_size=len(file_bytes),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="scan_pii",
            category=ToolCategory.PDF,
        )
        db.add(db_file)
        await db.flush()
        target_file_id = db_file.id
    elif file_id:
        result = await db.execute(select(FileModel).where(FileModel.id == file_id))
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)
        filename = f.original_filename
    else:
        raise HTTPException(400, "Either file or file_id must be provided")

    try:
        detected = PIIRedactionService.scan_pdf_for_pii(file_bytes)
        return {
            "file_id": target_file_id,
            "filename": filename,
            "total_entities_found": len(detected),
            "entities": detected,
        }
    except Exception as e:
        raise HTTPException(500, f"PII scan failed: {str(e)[:200]}")


@router.post("/apply-redactions")
async def apply_pdf_redactions(
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    redactions_json: str = Form(...),
    strip_metadata: bool = Form(True),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Burn opaque black boxes and permanently purge underlying text/vectors."""
    file_bytes = b""
    original_name = "redacted_document.pdf"

    if file:
        file_bytes = await file.read()
        original_name = sanitize_filename(file.filename or "document.pdf")
    elif file_id:
        result = await db.execute(select(FileModel).where(FileModel.id == file_id))
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)
        original_name = f.original_filename
    else:
        raise HTTPException(400, "Either file or file_id must be provided")

    try:
        redaction_items = json.loads(redactions_json)
    except Exception:
        raise HTTPException(400, "Invalid redactions_json payload")

    try:
        redacted_pdf = PIIRedactionService.apply_redactions(file_bytes, redaction_items, strip_metadata=strip_metadata)
        base = original_name.rsplit(".", 1)[0]
        out_name = f"{base}_redacted.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(redacted_pdf, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(redacted_pdf),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="redact",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()

        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
            "size": len(redacted_pdf),
            "redactions_burned": len(redaction_items),
        }
    except Exception as e:
        raise HTTPException(500, f"Redaction failed: {str(e)[:200]}")
