"""
ConvertXAI — PDF Pages Management API Router
Handles structural operations: merge, split, page extraction, page reordering/organizing, deletion, and addition.
"""

import json
import logging
import uuid
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.pdf_common import _parse_page_ranges, _upload_temp_file, clean_file_stem
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.ai_safety import validate_pdf_resource_limits
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import generate_storage_path, storage

router = APIRouter(tags=["PDF Pages"])
logger = logging.getLogger("convertxai.api.pdf.pages")


@router.post("/merge")
async def merge_pdfs(
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Merge multiple PDF files into one."""
    if len(files) < 2:
        raise HTTPException(400, "At least 2 PDF files required")
    if len(files) > 20:
        raise HTTPException(400, "Maximum 20 files allowed for merge")

    pdf_bytes_list = []
    for f in files:
        data = await f.read()
        # ── PDF Bomb Protection ─────────────────────────────────────────────
        validate_pdf_resource_limits(data, filename=f.filename or "upload.pdf")
        pdf_bytes_list.append(data)

    try:
        merged = PDFService.merge_pdfs(pdf_bytes_list)
        first_stem = "document"
        if files and files[0].filename:
            first_stem = files[0].filename.rsplit(".", 1)[0]
        out_name = f"{first_stem}_merged.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(merged, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(merged),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="merge",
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
            "size": len(merged),
            "pages": PDFService.get_page_count(merged),
        }
    except Exception as e:
        raise HTTPException(500, f"Merge failed: {str(e)[:200]}")


@router.post("/split")
async def split_pdf(
    file: UploadFile = File(...),
    pages_per_split: int = Form(1),
    split_mode: str = Form("chunk"),
    ranges: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Split a PDF into chunks by page count, custom ranges, or even/odd."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        base = db_file.original_filename.rsplit(".", 1)[0]
        generated_parts: List[Tuple[str, bytes]] = []

        if split_mode == "even_odd":
            even_odd_list = PDFService.split_pdf_even_odd(file_bytes)
            for label, p_bytes in even_odd_list:
                generated_parts.append((f"{base}_{label}_pages.pdf", p_bytes))
        elif split_mode == "range" and ranges:
            parsed_ranges: List[Tuple[int, int]] = []
            for seg in ranges.split(","):
                seg = seg.strip()
                if not seg:
                    continue
                if "-" in seg:
                    s_str, e_str = seg.split("-", 1)
                    parsed_ranges.append((int(s_str.strip()), int(e_str.strip())))
                else:
                    val = int(seg.strip())
                    parsed_ranges.append((val, val))

            raw_parts = PDFService.split_pdf_by_ranges(file_bytes, parsed_ranges)
            for idx, p_bytes in enumerate(raw_parts):
                rng = parsed_ranges[idx] if idx < len(parsed_ranges) else (idx + 1, idx + 1)
                generated_parts.append((f"{base}_range_{rng[0]}-{rng[1]}.pdf", p_bytes))
        else:
            raw_parts = PDFService.split_pdf(file_bytes, max(1, pages_per_split))
            for idx, p_bytes in enumerate(raw_parts):
                generated_parts.append((f"{base}_part{idx + 1}.pdf", p_bytes))

        results = []
        for i, (out_name, part_bytes) in enumerate(generated_parts):
            out_path = generate_storage_path(current_user.id, out_name, "outputs")
            await storage.upload(part_bytes, out_path, "application/pdf")

            out_file = FileModel(
                id=str(uuid.uuid4()),
                user_id=current_user.id,
                original_filename=out_name,
                stored_filename=out_name,
                storage_path=out_path,
                mime_type="application/pdf",
                file_size=len(part_bytes),
                file_extension=".pdf",
                status=FileStatus.COMPLETED,
                tool_type="split",
                category=ToolCategory.PDF,
                is_output=True,
                parent_file_id=db_file.id,
            )
            db.add(out_file)
            await db.flush()
            results.append(
                {
                    "part": i + 1,
                    "file_id": out_file.id,
                    "filename": out_name,
                    "download_url": storage.get_url(out_file.id, out_name),
                }
            )

        return {"status": "completed", "parts": results}
    except Exception as e:
        raise HTTPException(500, f"Split failed: {str(e)[:200]}")


@router.post("/extract-pages")
async def extract_pages(
    file: UploadFile = File(...),
    pages: str = Form(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Extract specific pages from a PDF. pages format: '1,3,5-7'."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        page_nums = _parse_page_ranges(pages)
        page_nums_zero = [p - 1 for p in page_nums]
        extracted = PDFService.extract_pages(file_bytes, page_nums_zero)
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_extracted.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(extracted, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(extracted),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="extract",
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
        raise HTTPException(500, f"Extraction failed: {str(e)[:200]}")


@router.post("/organize")
async def organize_pdf(
    file: UploadFile = File(...),
    pages: str = Form(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Organize, reorder, rotate, and select PDF pages.
    pages can be a JSON array: [{"page": 2, "rotation": 0}, {"page": 1, "rotation": 90}]
    or comma-separated string: "2,1,3,4"
    """
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        page_specs = []
        if pages.strip().startswith("["):
            raw_specs = json.loads(pages)
            for item in raw_specs:
                if isinstance(item, dict):
                    page_specs.append({"page": int(item.get("page", 1)), "rotation": int(item.get("rotation", 0))})
                elif isinstance(item, (int, str)):
                    page_specs.append({"page": int(item), "rotation": 0})
        else:
            page_nums = _parse_page_ranges(pages)
            page_specs = [{"page": p, "rotation": 0} for p in page_nums]

        organized_bytes = PDFService.organize_pdf(file_bytes, page_specs)
        base = db_file.original_filename.rsplit(".", 1)[0]
        out_name = f"{base}_organized.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(organized_bytes, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(organized_bytes),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="organize",
            category=ToolCategory.PDF,
            is_output=True,
            parent_file_id=db_file.id,
        )
        db.add(out_file)
        await db.flush()

        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
            "size": len(organized_bytes),
            "pages": PDFService.get_page_count(organized_bytes),
        }
    except Exception as e:
        raise HTTPException(500, f"Organize PDF failed: {str(e)[:200]}")


@router.post("/remove-pages")
async def remove_pages(
    file: UploadFile = File(...),
    pages: str = Form(""),
    custom_filename: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Remove specific pages from a PDF. pages format: '1,3,5-7'."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        page_nums = _parse_page_ranges(pages)
        if not page_nums:
            raise HTTPException(400, "Please select or enter at least 1 valid page number to remove (e.g. 2, 4-6).")

        original_pages = PDFService.get_page_count(file_bytes)
        page_nums_zero = [p - 1 for p in page_nums]
        cleaned = PDFService.delete_pages(file_bytes, page_nums_zero)
        remaining_pages = PDFService.get_page_count(cleaned)

        stem = db_file.original_filename.rsplit(".", 1)[0]
        if custom_filename and custom_filename.strip():
            safe_name = sanitize_filename(custom_filename.strip())
            out_name = safe_name if safe_name.lower().endswith(".pdf") else f"{safe_name}.pdf"
        else:
            out_name = f"{stem}_removed.pdf"

        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(cleaned, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(cleaned),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="remove_pages",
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
            "size": len(cleaned),
            "original_pages": original_pages,
            "removed_count": original_pages - remaining_pages,
            "remaining_pages": remaining_pages,
        }
    except HTTPException:
        raise
    except ValueError as ve:
        raise HTTPException(400, str(ve))
    except Exception as e:
        raise HTTPException(500, f"Removal failed: {str(e)[:200]}")


@router.post("/add-pages")
async def add_pages(
    file: UploadFile = File(...),
    source_type: str = Form("blank"),
    position: str = Form("end"),
    target_page: int = Form(1),
    blank_count: int = Form(1),
    blank_size: str = Form("a4"),
    pages_to_insert: Optional[str] = Form(None),
    add_files: List[UploadFile] = File(None),
    add_page_numbers: bool = Form(False),
    page_number_position: str = Form("bottom-center"),
    page_number_format: str = Form("number"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Add blank pages, pages from other PDFs, or images into an existing PDF or image document."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        add_files_data = []
        if add_files:
            for af in add_files:
                if af and af.filename:
                    content = await af.read()
                    add_files_data.append((af.filename, content))

        modified_pdf, final_page_count = PDFService.add_pages_to_pdf(
            pdf_bytes=file_bytes,
            source_type=source_type,
            position=position,
            target_page=target_page,
            blank_count=blank_count,
            blank_size=blank_size,
            add_files_bytes=add_files_data,
            pages_to_insert=pages_to_insert,
            add_page_numbers=add_page_numbers,
            page_number_position=page_number_position,
            page_number_format=page_number_format,
        )

        clean_stem = clean_file_stem(db_file.original_filename)
        out_name = f"{clean_stem}_with_pages.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(modified_pdf, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(modified_pdf),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="add_pages",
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
            "pages": final_page_count,
            "size": len(modified_pdf),
        }
    except Exception as e:
        raise HTTPException(500, f"Failed to add pages: {str(e)[:200]}")
