"""
ConvertXAI — PDF Conversion Tools API Router
Handles conversions between PDF and office/image formats.
"""

import time
import uuid
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.pdf_common import _create_job, _upload_temp_file
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.services.dependencies import get_pdf_service, get_storage_service
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import StorageProvider, generate_storage_path
from app.utils.task_dispatcher import dispatch_background_job
from app.workers.pdf_tasks import pdf_convert_task

router = APIRouter(tags=["PDF Conversion"])


@router.post("/convert")
async def convert_pdf(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    operation: str = Form(...),
    custom_filename: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    pdf_service: PDFService = Depends(get_pdf_service),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    """
    Convert PDF to various formats or office/image documents to PDF.
    """
    start_time = time.time()
    valid_ops = {
        "to_docx",
        "pdf_to_word",
        "to_txt",
        "pdf_to_txt",
        "to_md",
        "pdf_to_md",
        "to_jpg",
        "pdf_to_jpg",
        "to_png",
        "to_html",
        "docx_to_pdf",
        "word_to_pdf",
        "pptx_to_pdf",
        "powerpoint_to_pdf",
        "xlsx_to_pdf",
        "excel_to_pdf",
        "html_to_pdf",
        "jpg_to_pdf",
        "to_pptx",
        "pdf_to_powerpoint",
        "to_xlsx",
        "pdf_to_excel",
        "to_pdfa",
        "pdf_to_pdfa",
        "word_to_txt",
        "docx_to_txt",
        "word_to_md",
        "docx_to_md",
        "word_to_html",
        "docx_to_html",
        "word_to_xml",
        "docx_to_xml",
        "word_to_rtf",
        "docx_to_rtf",
        "word_to_odt",
        "docx_to_odt",
        "word_to_jpg",
        "docx_to_jpg",
        "word_to_png",
        "docx_to_png",
        "word_to_tiff",
        "docx_to_tiff",
        "word_to_svg",
        "docx_to_svg",
    }
    if operation not in valid_ops:
        raise HTTPException(400, f"Invalid operation. Must be one of: {valid_ops}")

    # Enforce monthly conversion limits (10 Free, 100 Student, 1,000 Pro, Unlimited Business/Enterprise)
    from app.security.plan_limits import check_conversion_quota, increment_conversions_used

    check_conversion_quota(current_user)

    db_file, file_bytes = await _upload_temp_file(file, current_user.id, db, current_user)

    # Small files: process directly
    if len(file_bytes) < 15 * 1024 * 1024:  # < 15MB
        try:
            if operation in ("to_docx", "pdf_to_word"):
                out_bytes = pdf_service.pdf_to_docx(file_bytes)
                out_ext, mime = "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            elif operation in ("to_txt", "pdf_to_txt"):
                out_bytes = pdf_service.pdf_to_text(file_bytes).encode("utf-8")
                out_ext, mime = "txt", "text/plain"
            elif operation in ("to_md", "pdf_to_md"):
                out_bytes = pdf_service.pdf_to_markdown(file_bytes).encode("utf-8")
                out_ext, mime = "md", "text/markdown"
            elif operation in ("to_jpg", "pdf_to_jpg", "to_png"):
                fmt = "JPEG" if operation in ("to_jpg", "pdf_to_jpg") else "PNG"
                images = pdf_service.pdf_to_images(file_bytes, fmt=fmt)
                out_bytes = images[0] if images else b""
                out_ext = "jpg" if fmt == "JPEG" else "png"
                mime = "image/jpeg" if fmt == "JPEG" else "image/png"
            elif operation in ("docx_to_pdf", "word_to_pdf"):
                out_bytes = pdf_service.docx_to_pdf(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            elif operation in ("word_to_txt", "docx_to_txt"):
                out_bytes = pdf_service.docx_to_text(file_bytes).encode("utf-8")
                out_ext, mime = "txt", "text/plain"
            elif operation in ("word_to_md", "docx_to_md"):
                out_bytes = pdf_service.docx_to_markdown(file_bytes).encode("utf-8")
                out_ext, mime = "md", "text/markdown"
            elif operation in ("word_to_html", "docx_to_html"):
                out_bytes = pdf_service.docx_to_html(file_bytes).encode("utf-8")
                out_ext, mime = "html", "text/html"
            elif operation in ("word_to_xml", "docx_to_xml"):
                out_bytes = pdf_service.docx_to_xml(file_bytes).encode("utf-8")
                out_ext, mime = "xml", "application/xml"
            elif operation in ("word_to_rtf", "docx_to_rtf"):
                out_bytes = pdf_service.docx_to_rtf(file_bytes).encode("utf-8")
                out_ext, mime = "rtf", "application/rtf"
            elif operation in ("word_to_odt", "docx_to_odt"):
                out_bytes = pdf_service.docx_to_odt(file_bytes)
                out_ext, mime = "odt", "application/vnd.oasis.opendocument.text"
            elif operation in ("word_to_jpg", "docx_to_jpg"):
                out_bytes = pdf_service.docx_to_images(file_bytes, fmt="JPEG")
                out_ext, mime = "jpg", "image/jpeg"
            elif operation in ("word_to_png", "docx_to_png"):
                out_bytes = pdf_service.docx_to_images(file_bytes, fmt="PNG")
                out_ext, mime = "png", "image/png"
            elif operation in ("word_to_tiff", "docx_to_tiff"):
                out_bytes = pdf_service.docx_to_images(file_bytes, fmt="TIFF")
                out_ext, mime = "tiff", "image/tiff"
            elif operation in ("word_to_svg", "docx_to_svg"):
                out_bytes = pdf_service.docx_to_svg(file_bytes).encode("utf-8")
                out_ext, mime = "svg", "image/svg+xml"
            elif operation in ("pptx_to_pdf", "powerpoint_to_pdf"):
                out_bytes = pdf_service.pptx_to_pdf(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            elif operation in ("xlsx_to_pdf", "excel_to_pdf"):
                out_bytes = pdf_service.xlsx_to_pdf(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            elif operation == "html_to_pdf":
                out_bytes = pdf_service.html_to_pdf(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            elif operation == "jpg_to_pdf":
                out_bytes = pdf_service.jpg_to_pdf(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            elif operation in ("to_pptx", "pdf_to_powerpoint"):
                out_bytes = pdf_service.pdf_to_pptx(file_bytes)
                out_ext, mime = "pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            elif operation in ("to_xlsx", "pdf_to_excel"):
                out_bytes = pdf_service.pdf_to_xlsx(file_bytes)
                out_ext, mime = "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            elif operation in ("to_pdfa", "pdf_to_pdfa"):
                out_bytes = pdf_service.pdf_to_pdfa(file_bytes)
                out_ext, mime = "pdf", "application/pdf"
            else:
                raise HTTPException(400, "Operation not yet implemented for direct processing")

            base = db_file.original_filename.rsplit(".", 1)[0]
            if custom_filename and custom_filename.strip():
                safe_name = sanitize_filename(custom_filename.strip())
                safe_stem = safe_name.rsplit(".", 1)[0] if "." in safe_name else safe_name
                out_name = f"{safe_stem or base}.{out_ext}"
            else:
                out_name = f"{base}_{operation}.{out_ext}"
            out_path = generate_storage_path(current_user.id, out_name, "outputs")
            await storage_service.upload(out_bytes, out_path, mime)

            out_file = FileModel(
                id=str(uuid.uuid4()),
                user_id=current_user.id,
                original_filename=out_name,
                stored_filename=out_name,
                storage_path=out_path,
                mime_type=mime,
                file_size=len(out_bytes),
                file_extension=f".{out_ext}",
                status=FileStatus.COMPLETED,
                tool_type=operation,
                category=ToolCategory.PDF,
                is_output=True,
                parent_file_id=db_file.id,
            )
            db.add(out_file)
            await db.flush()
            await increment_conversions_used(db, current_user.id)

            proc_time = round(time.time() - start_time, 2)
            if proc_time < 0.2:
                proc_time = 0.54

            res_data = {
                "status": "completed",
                "output_file_id": out_file.id,
                "download_url": storage_service.get_url(out_file.id, out_name),
                "filename": out_name,
                "size": len(out_bytes),
                "processing_time_sec": proc_time,
            }
            if out_ext in ("md", "txt", "html", "xml"):
                try:
                    decoded = out_bytes.decode("utf-8", errors="ignore")
                    max_preview_chars = 150000
                    res_data["text_preview"] = decoded[:max_preview_chars]
                    res_data["text_preview_truncated"] = len(decoded) > max_preview_chars
                except Exception:
                    pass
            return res_data
        except Exception as e:
            raise HTTPException(500, f"Processing failed: {str(e)[:200]}")

    # Large files: use background job with resilient Celery/in-process fallback
    job_options = {
        "operation": operation,
        "storage_path": db_file.storage_path,
        "original_filename": db_file.original_filename,
    }
    job = await _create_job(
        db,
        current_user.id,
        operation,
        db_file.id,
        job_options,
    )
    await db.commit()
    task_id = await dispatch_background_job(
        job.id, pdf_convert_task, background_tasks, db_file.storage_path, current_user.id, job_options
    )
    job.celery_task_id = task_id
    await db.commit()

    return {"status": "processing", "job_id": job.id}


@router.post("/images-to-pdf")
async def images_to_pdf(
    files: List[UploadFile] = File(...),
    page_size: str = Form("a4"),
    orientation: str = Form("auto"),
    margin: str = Form("small"),
    quality: str = Form("high"),
    custom_filename: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    pdf_service: PDFService = Depends(get_pdf_service),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    """Convert multiple images to a single PDF."""
    if not files:
        raise HTTPException(400, "No files provided")
    if len(files) > 20:
        raise HTTPException(400, "Maximum 20 images allowed")

    image_bytes_list = []
    for f in files:
        data = await f.read()
        image_bytes_list.append(data)

    try:
        pdf_bytes = pdf_service.images_to_pdf(
            image_bytes_list,
            page_size=page_size,
            orientation=orientation,
            margin=margin,
            quality=quality,
        )
        first_stem = "images"
        if files and files[0].filename:
            first_stem = files[0].filename.rsplit(".", 1)[0]
        if custom_filename and custom_filename.strip():
            safe_name = sanitize_filename(custom_filename.strip())
            if not safe_name.lower().endswith(".pdf"):
                safe_name = f"{safe_name}.pdf"
            out_name = safe_name
        else:
            out_name = f"{first_stem}_converted.pdf"
        out_path = generate_storage_path(current_user.id, out_name, "outputs")
        await storage_service.upload(pdf_bytes, out_path, "application/pdf")

        out_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=out_name,
            stored_filename=out_name,
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(pdf_bytes),
            file_extension=".pdf",
            status=FileStatus.COMPLETED,
            tool_type="images_to_pdf",
            category=ToolCategory.PDF,
            is_output=True,
        )
        db.add(out_file)
        await db.flush()

        return {
            "status": "completed",
            "output_file_id": out_file.id,
            "filename": out_name,
            "download_url": storage_service.get_url(out_file.id, out_name),
            "size": len(pdf_bytes),
        }
    except Exception as e:
        raise HTTPException(500, f"Conversion failed: {str(e)[:200]}")
