"""
ConvertXAI — PDF Interactive Tools API Router
Handles PDF document analysis, canvas preview generation, digital signatures, and side-by-side comparison.
"""

import base64
import difflib
import json
import logging
import time
import uuid
from typing import Optional

import fitz  # PyMuPDF
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.ai_safety import validate_pdf_resource_limits
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import generate_storage_path, storage

router = APIRouter(tags=["PDF Tools"])
logger = logging.getLogger("convertxai.api.pdf.tools")


@router.post("/info")
async def get_pdf_info(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
):
    """Get PDF metadata (page count, title, author, etc.)."""
    file_bytes = await file.read()
    try:
        meta = PDFService.get_pdf_metadata(file_bytes)
        return meta
    except Exception as e:
        raise HTTPException(500, f"Could not read PDF metadata: {str(e)[:200]}")


@router.post("/render-preview")
async def render_pdf_preview(
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    dpi: int = Form(150),
    max_pages: int = Form(25),
    start_page: int = Form(1),
    include_text_data: bool = Form(True),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Render PDF pages as high-resolution PNG images for canvas interaction."""
    file_bytes = b""
    filename = "document.pdf"
    target_file_id = file_id

    if file:
        file_bytes = await file.read()
        filename = sanitize_filename(file.filename or "preview.pdf")
        path = generate_storage_path(current_user.id, filename, "previews")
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
            tool_type="render_preview",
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
        safe_dpi = min(max(int(dpi), 40), 300)
        safe_max_pages = min(max(int(max_pages), 1), 60)
        safe_start_page = max(1, int(start_page))
        total_pages = PDFService.get_page_count(file_bytes)
        pages = PDFService.render_pdf_pages_as_images(
            file_bytes,
            dpi=safe_dpi,
            max_pages=safe_max_pages,
            start_page=safe_start_page,
            include_text_data=include_text_data,
        )
        return {
            "file_id": target_file_id,
            "filename": filename,
            "page_count": total_pages,
            "start_page": safe_start_page,
            "rendered_count": len(pages),
            "pages": pages,
        }
    except Exception as e:
        raise HTTPException(500, f"Failed to render PDF preview: {str(e)[:200]}")


@router.post("/sign-and-fill")
async def sign_and_fill_pdf(
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    elements_json: str = Form(...),
    signer_name: Optional[str] = Form(None),
    signer_email: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Stamp digital signatures, text, dates, and checkboxes, then flatten PDF."""
    file_bytes = b""
    original_name = "signed_document.pdf"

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
        elements = json.loads(elements_json)
    except Exception:
        raise HTTPException(400, "Invalid elements_json payload")

    try:
        signer_info = {
            "name": signer_name
            or (
                current_user.full_name
                if hasattr(current_user, "full_name") and current_user.full_name
                else current_user.email
            ),
            "email": signer_email or current_user.email,
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
        }
        signed_pdf = PDFService.apply_signatures_and_form_fields(file_bytes, elements, signer_info)
        base = original_name.rsplit(".", 1)[0]
        out_name = f"{base}_signed.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(signed_pdf, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(signed_pdf),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="sign",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()
        await db.commit()

        if current_user and not str(current_user.id).startswith("guest"):
            from app.services.notification_service import create_and_push_notification

            await create_and_push_notification(
                user_id=str(current_user.id),
                title="PDF Edited & Flattened",
                message=f"{out_name} is ready for download.",
                severity="success",
                event_type="pdf.sign_and_fill.completed",
                output_file_id=out_file.id,
                action_url="/dashboard/files",
            )

        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
            "size": len(signed_pdf),
            "pages": PDFService.get_page_count(signed_pdf),
            "elements_applied": len(elements),
        }
    except Exception as e:
        raise HTTPException(500, f"Failed to sign PDF: {str(e)[:200]}")


@router.post("/compare")
async def compare_pdfs(
    file_a: UploadFile = File(...),
    file_b: UploadFile = File(...),
    dpi: int = Form(120),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Compare two PDF documents side-by-side.
    Returns rendered page images for both PDFs plus a structured text diff
    (added / removed / changed lines grouped by page number).
    """
    bytes_a = await file_a.read()
    bytes_b = await file_b.read()

    validate_pdf_resource_limits(bytes_a, filename=file_a.filename or "a.pdf")
    validate_pdf_resource_limits(bytes_b, filename=file_b.filename or "b.pdf")

    try:
        doc_a = fitz.open(stream=bytes_a, filetype="pdf")
        doc_b = fitz.open(stream=bytes_b, filetype="pdf")
        scale = fitz.Matrix(dpi / 72, dpi / 72)

        def render_pages(doc) -> list:
            pages = []
            for i, page in enumerate(doc):
                pix = page.get_pixmap(matrix=scale)
                b64 = base64.b64encode(pix.tobytes("png")).decode()
                text = page.get_text("text") or ""
                pages.append(
                    {
                        "page_number": i + 1,
                        "width": float(page.rect.width),
                        "height": float(page.rect.height),
                        "image_data": f"data:image/png;base64,{b64}",
                        "text": text,
                    }
                )
            return pages

        pages_a = render_pages(doc_a)
        pages_b = render_pages(doc_b)
        doc_a.close()
        doc_b.close()

        # ── Text diff per page ─────────────────────────────────────────────────
        changes: list = []
        max_pages = max(len(pages_a), len(pages_b))

        for page_idx in range(max_pages):
            page_num = page_idx + 1
            text_a = pages_a[page_idx]["text"] if page_idx < len(pages_a) else ""
            text_b = pages_b[page_idx]["text"] if page_idx < len(pages_b) else ""

            lines_a = [l for l in text_a.splitlines() if l.strip()]
            lines_b = [l for l in text_b.splitlines() if l.strip()]

            matcher = difflib.SequenceMatcher(None, lines_a, lines_b, autojunk=False)
            for tag, i1, i2, j1, j2 in matcher.get_opcodes():
                if tag == "equal":
                    continue
                elif tag == "delete":
                    for line in lines_a[i1:i2]:
                        changes.append(
                            {
                                "page": page_num,
                                "type": "removed",
                                "original": line.strip(),
                                "revised": "",
                            }
                        )
                elif tag == "insert":
                    for line in lines_b[j1:j2]:
                        changes.append(
                            {
                                "page": page_num,
                                "type": "added",
                                "original": "",
                                "revised": line.strip(),
                            }
                        )
                elif tag == "replace":
                    block_a = " ".join(l.strip() for l in lines_a[i1:i2])
                    block_b = " ".join(l.strip() for l in lines_b[j1:j2])
                    changes.append(
                        {
                            "page": page_num,
                            "type": "changed",
                            "original": block_a,
                            "revised": block_b,
                        }
                    )

        added = sum(1 for c in changes if c["type"] == "added")
        removed = sum(1 for c in changes if c["type"] == "removed")
        changed = sum(1 for c in changes if c["type"] == "changed")

        return {
            "pages_a": pages_a,
            "pages_b": pages_b,
            "changes": changes,
            "total_changes": len(changes),
            "added": added,
            "removed": removed,
            "changed": changed,
        }

    except Exception as e:
        raise HTTPException(500, f"PDF comparison failed: {str(e)[:300]}")
