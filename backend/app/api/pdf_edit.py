"""
DocuFlow AI — PDF Edit & Manipulation Tools API Router
Handles PDF operations: merge, split, compress, repair, crop, rotate, watermark, page numbering, previews, signatures, compare.
"""
import uuid
import time
import json
import logging
import difflib
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import User, File as FileModel, FileStatus, ToolCategory
from app.security.dependencies import get_current_user_or_guest
from app.services.storage.storage_service import storage, generate_storage_path
from app.services.pdf.pdf_service import PDFService
from app.security.file_validation import sanitize_filename
from app.security.ai_safety import validate_pdf_resource_limits
from app.api.pdf_common import _upload_temp_file, _parse_page_ranges

router = APIRouter(tags=["PDF Editing"])
logger = logging.getLogger("docuflow.api.pdf")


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
        # Validate each PDF against resource limits before PyMuPDF processes it.
        # A malicious PDF with 10,000 pages or embedded pixel bombs crashes the server.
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


@router.post("/compress")
async def compress_pdf(
    file: UploadFile = File(...),
    quality: int = Form(75),
    target_kb: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Compress a PDF file."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    # PDF Bomb Protection — validate before processing
    validate_pdf_resource_limits(file_bytes, filename=file.filename or "upload.pdf")
    try:
        compressed = PDFService.compress_pdf(file_bytes, quality=quality, target_kb=target_kb)
        base = db_file.original_filename.rsplit(".", 1)[0]
        out_name = f"{base}_compressed.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(compressed, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(compressed),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="compress",
            category=ToolCategory.PDF,
            is_output=True,
            parent_file_id=db_file.id,
        )
        db.add(out_file)
        await db.flush()

        original_size = len(file_bytes)
        compressed_size = len(compressed)
        reduction = max(0.0, round((1 - compressed_size / max(1, original_size)) * 100, 1))
        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
            "original_size": len(file_bytes),
            "compressed_size": len(compressed),
            "reduction_percent": reduction,
        }
    except Exception as e:
        raise HTTPException(500, f"Compression failed: {str(e)[:200]}")


@router.post("/repair")
async def repair_pdf(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Repair and rebuild a damaged or corrupted PDF document."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        repaired = PDFService.repair_pdf(file_bytes)
        base = db_file.original_filename.rsplit(".", 1)[0]
        out_name = f"{base}_repaired.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(repaired, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(repaired),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="repair",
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
            "size": len(repaired),
            "pages": PDFService.get_page_count(repaired),
        }
    except Exception as e:
        raise HTTPException(500, f"PDF repair failed: {str(e)[:200]}")


@router.post("/crop")
async def crop_pdf(
    file: UploadFile = File(...),
    margin: float = Form(36.0),
    top: Optional[float] = Form(None),
    bottom: Optional[float] = Form(None),
    left: Optional[float] = Form(None),
    right: Optional[float] = Form(None),
    target_kb: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Crop margins of a PDF document or photo, and optionally compress to target KB."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        cropped = PDFService.crop_pdf(
            file_bytes,
            margin_pt=margin,
            top_pt=top,
            bottom_pt=bottom,
            left_pt=left,
            right_pt=right,
        )
        if target_kb is not None and target_kb > 0:
            cropped = PDFService.compress_pdf(cropped, target_kb=target_kb)
        base = db_file.original_filename.rsplit(".", 1)[0]
        out_name = f"{base}_cropped.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(cropped, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(cropped),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="crop",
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
            "size": len(cropped),
            "pages": PDFService.get_page_count(cropped),
        }
    except Exception as e:
        raise HTTPException(500, f"PDF crop failed: {str(e)[:200]}")


@router.post("/split")
async def split_pdf(
    file: UploadFile = File(...),
    pages_per_split: int = Form(1),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Split a PDF into chunks."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        parts = PDFService.split_pdf(file_bytes, pages_per_split)
        results = []
        for i, part_bytes in enumerate(parts):
            base = db_file.original_filename.rsplit(".", 1)[0]
            out_name = f"{base}_part{i+1}.pdf"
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
            results.append({
                "part": i + 1,
                "file_id": out_file.id,
                "filename": out_name,
                "download_url": storage.get_url(out_file.id, out_name),
            })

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
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(extracted), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="extract",
            category=ToolCategory.PDF, is_output=True,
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
            import json
            raw_specs = json.loads(pages)
            for item in raw_specs:
                if isinstance(item, dict):
                    page_specs.append({
                        "page": int(item.get("page", 1)),
                        "rotation": int(item.get("rotation", 0))
                    })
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
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(organized_bytes), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="organize",
            category=ToolCategory.PDF, is_output=True,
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
    pages: str = Form(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Remove specific pages from a PDF. pages format: '1,3,5-7'."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        page_nums = _parse_page_ranges(pages)
        page_nums_zero = [p - 1 for p in page_nums]
        cleaned = PDFService.delete_pages(file_bytes, page_nums_zero)
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_removed.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(cleaned, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(cleaned), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="remove_pages",
            category=ToolCategory.PDF, is_output=True,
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
        raise HTTPException(500, f"Removal failed: {str(e)[:200]}")


from pathlib import Path
import fitz

def clean_file_stem(filename: str) -> str:
    name = Path(filename).name
    stem = name.rsplit(".", 1)[0] if "." in name else name
    if "_" in stem:
        parts = stem.split("_")
        cleaned_parts = []
        for p in parts:
            p_clean = p.replace(".pdf", "").replace(".png", "").replace(".jpg", "").replace(".jpeg", "").replace(".webp", "")
            if not cleaned_parts or p_clean != cleaned_parts[-1]:
                cleaned_parts.append(p_clean)
        stem = "_".join(cleaned_parts)
    for suffix in ["_with_pages", "_numbered", "_converted", "_organized"]:
        if stem.endswith(suffix):
            stem = stem[:-len(suffix)]
    return stem or "document"


@router.post("/add-page-numbers")
async def add_page_numbers(
    file: UploadFile = File(...),
    position: str = Form("bottom-center"),
    start: int = Form(1),
    format_style: str = Form("number"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Add page numbers to a PDF or image document."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        numbered = PDFService.add_page_numbers(
            file_bytes,
            position=position,
            start=start,
            format_style=format_style,
        )
        clean_stem = clean_file_stem(db_file.original_filename)
        out_name = f"{clean_stem}_numbered.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(numbered, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(numbered), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="add_page_numbers",
            category=ToolCategory.PDF, is_output=True,
        )
        db.add(out_file)
        await db.flush()

        doc_temp = fitz.open(stream=numbered, filetype="pdf")
        page_count = len(doc_temp)
        doc_temp.close()

        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage.get_url(out_file.id, out_name),
            "pages": page_count,
            "size": len(numbered),
        }
    except Exception as e:
        raise HTTPException(500, f"Failed to add page numbers: {str(e)[:200]}")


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


@router.post("/rotate")
async def rotate_pdf(
    file: UploadFile = File(...),
    angle: int = Form(90),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Rotate all pages in a PDF."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        rotated = PDFService.rotate_pdf(file_bytes, angle)
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_rotated.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(rotated, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(rotated),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="rotate",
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
        raise HTTPException(500, f"Rotation failed: {str(e)[:200]}")


@router.post("/watermark")
async def add_watermark(
    file: UploadFile = File(...),
    text: str = Form("CONFIDENTIAL"),
    mode: str = Form("continuous"),
    font_size: int = Form(32),
    font_color: str = Form("#64748b"),
    opacity: float = Form(0.3),
    rotation: int = Form(45),
    h_spacing: int = Form(50),
    v_spacing: int = Form(50),
    layer: str = Form("background"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Add a continuous background or single watermark to PDF."""
    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)
    try:
        watermarked = PDFService.add_watermark(
            file_bytes,
            text=text,
            mode=mode,
            font_size=font_size,
            color=font_color,
            opacity=opacity,
            rotation=rotation,
            h_spacing=h_spacing,
            v_spacing=v_spacing,
            layer=layer,
        )
        out_name = f"{db_file.original_filename.rsplit('.', 1)[0]}_watermarked.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(watermarked, out_path, "application/pdf")
        out_file = FileModel(
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(watermarked), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="watermark",
            category=ToolCategory.PDF, is_output=True,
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
        raise HTTPException(500, f"Watermark failed: {str(e)[:200]}")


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
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=filename, stored_filename=filename,
            storage_path=path, mime_type="application/pdf",
            file_size=len(file_bytes), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="render_preview",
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
        pages = PDFService.render_pdf_pages_as_images(file_bytes, dpi=dpi, max_pages=max_pages)
        return {
            "file_id": target_file_id,
            "filename": filename,
            "page_count": len(pages),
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
            "name": signer_name or (current_user.full_name if hasattr(current_user, "full_name") and current_user.full_name else current_user.email),
            "email": signer_email or current_user.email,
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
        }
        signed_pdf = PDFService.apply_signatures_and_form_fields(file_bytes, elements, signer_info)
        base = original_name.rsplit(".", 1)[0]
        out_name = f"{base}_signed.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage.upload(signed_pdf, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()), user_id=current_user.id,
            original_filename=out_name, stored_filename=out_name,
            storage_path=out_path, mime_type="application/pdf",
            file_size=len(signed_pdf), file_extension=".pdf",
            status=FileStatus.COMPLETED, tool_type="sign",
            category=ToolCategory.PDF, is_output=True,
        )
        db.add(out_file)
        await db.flush()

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


# ── PDF Compare ────────────────────────────────────────────────────────────────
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
    import base64
    import fitz  # PyMuPDF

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
                pages.append({
                    "page_number": i + 1,
                    "width": float(page.rect.width),
                    "height": float(page.rect.height),
                    "image_data": f"data:image/png;base64,{b64}",
                    "text": text,
                })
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
                        changes.append({
                            "page": page_num,
                            "type": "removed",
                            "original": line.strip(),
                            "revised": "",
                        })
                elif tag == "insert":
                    for line in lines_b[j1:j2]:
                        changes.append({
                            "page": page_num,
                            "type": "added",
                            "original": "",
                            "revised": line.strip(),
                        })
                elif tag == "replace":
                    block_a = " ".join(l.strip() for l in lines_a[i1:i2])
                    block_b = " ".join(l.strip() for l in lines_b[j1:j2])
                    changes.append({
                        "page": page_num,
                        "type": "changed",
                        "original": block_a,
                        "revised": block_b,
                    })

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
