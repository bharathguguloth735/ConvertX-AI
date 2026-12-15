"""
ConvertXAI — PDF Transform API Router
Handles PDF document transformations: compression, repair, margin cropping, rotation, watermarking, and page numbering.
"""

import logging
import uuid
from typing import Optional

import fitz
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.pdf_common import _upload_temp_file, clean_file_stem
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.ai_safety import validate_pdf_resource_limits
from app.security.dependencies import get_current_user_or_guest
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import generate_storage_path, storage

router = APIRouter(tags=["PDF Transformations"])
logger = logging.getLogger("convertxai.api.pdf.transform")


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
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(watermarked),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="watermark",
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
        raise HTTPException(500, f"Watermark failed: {str(e)[:200]}")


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
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(numbered),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="add_page_numbers",
            category=ToolCategory.PDF,
            is_output=True,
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
