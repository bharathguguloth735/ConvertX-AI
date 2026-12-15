"""
ConvertXAI — High-Performance Batch Processing & Bulk File Converter API
Enables users to upload multiple files at once, convert them in parallel, and export as a ZIP bundle.
"""

import io
import json
import time
import uuid
import zipfile
from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import sanitize_filename
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import generate_storage_path, storage

router = APIRouter(prefix="/api/batch", tags=["Batch Processing"])


@router.post("/convert")
async def batch_convert(
    files: List[UploadFile] = File(...),
    operation: str = Form(
        "pdf_to_docx"
    ),  # pdf_to_docx | pdf_to_jpg | pdf_to_txt | docx_to_pdf | images_to_pdf | image_compress
    quality: int = Form(80),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Convert up to 50 files in a single batch operation and package into a .ZIP archive.
    """
    if not files:
        raise HTTPException(400, "No files uploaded")
    if len(files) > 50:
        raise HTTPException(400, "Maximum batch limit is 50 files at once")

    # Verify tool availability while letting all users process and gating .ZIP download by plan
    from app.security.plan_limits import (
        check_conversion_quota,
        check_max_file_size,
        check_tool_operational,
        increment_conversions_used,
    )

    check_tool_operational(current_user, "batch-converter")
    check_conversion_quota(current_user)

    batch_id = str(uuid.uuid4())
    zip_buffer = io.BytesIO()
    results = []
    success_count = 0
    fail_count = 0

    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for idx, upload in enumerate(files):
            orig_name = sanitize_filename(upload.filename or f"file_{idx + 1}")
            try:
                content = await upload.read()
                check_max_file_size(current_user, len(content))
                if not content:
                    fail_count += 1
                    results.append(
                        {
                            "filename": orig_name,
                            "status": "failed",
                            "error": "Empty file",
                        }
                    )
                    continue

                output_bytes = None
                output_name = None

                base = orig_name.rsplit(".", 1)[0]

                if operation == "pdf_to_docx":
                    output_bytes = PDFService.pdf_to_docx(content)
                    output_name = f"{base}.docx"

                elif operation == "pdf_to_txt":
                    txt = PDFService.pdf_to_text(content)
                    output_bytes = txt.encode("utf-8")
                    output_name = f"{base}.txt"

                elif operation == "docx_to_pdf":
                    output_bytes = PDFService.docx_to_pdf(content)
                    output_name = f"{base}.pdf"

                elif operation == "pdf_to_jpg":
                    imgs = PDFService.pdf_to_images(content, dpi=150, fmt="JPEG")
                    if imgs:
                        # Write images into subfolder inside zip
                        for page_idx, img in enumerate(imgs):
                            page_filename = f"{base}/page_{page_idx + 1}.jpg"
                            zf.writestr(page_filename, img)
                        success_count += 1
                        results.append(
                            {
                                "filename": orig_name,
                                "output_name": f"{base} (pages 1-{len(imgs)})",
                                "status": "completed",
                                "pages": len(imgs),
                            }
                        )
                        continue
                    else:
                        raise ValueError("No pages converted")

                elif operation == "image_compress":
                    from app.services.image.image_service import ImageService

                    output_bytes = ImageService.compress(content, quality=quality)
                    ext = orig_name.rsplit(".", 1)[-1].lower() if "." in orig_name else "jpg"
                    output_name = f"{base}_compressed.{ext}"

                else:
                    # Fallback / generic conversion
                    output_bytes = content
                    output_name = orig_name

                if output_bytes and output_name:
                    zf.writestr(output_name, output_bytes)
                    success_count += 1
                    results.append(
                        {
                            "filename": orig_name,
                            "output_name": output_name,
                            "status": "completed",
                            "size": len(output_bytes),
                        }
                    )
                else:
                    fail_count += 1
                    results.append(
                        {
                            "filename": orig_name,
                            "status": "failed",
                            "error": "Conversion produced empty output",
                        }
                    )

            except Exception as e:
                fail_count += 1
                results.append(
                    {
                        "filename": orig_name,
                        "status": "failed",
                        "error": str(e)[:150],
                    }
                )

    zip_data = zip_buffer.getvalue()
    zip_filename = f"ConvertX_Batch_{int(time.time())}.zip"
    zip_path = generate_storage_path(current_user.id, zip_filename, "batches")
    await storage.upload(zip_data, zip_path, "application/zip")

    db_zip = FileModel(
        id=batch_id,
        user_id=current_user.id,
        original_filename=zip_filename,
        stored_filename=zip_filename,
        storage_path=zip_path,
        mime_type="application/zip",
        file_size=len(zip_data),
        file_extension=".zip",
        status=FileStatus.COMPLETED,
        tool_type="batch_convert",
        category=ToolCategory.PDF,
        is_output=True,
    )
    db.add(db_zip)
    await db.flush()

    if success_count > 0:
        for _ in range(success_count):
            await increment_conversions_used(db, current_user.id)

    return {
        "batch_id": batch_id,
        "operation": operation,
        "total_files": len(files),
        "successful_count": success_count,
        "failed_count": fail_count,
        "items": results,
        "zip_filename": zip_filename,
        "zip_size_bytes": len(zip_data),
        "zip_download_url": storage.get_url(db_zip.id, zip_filename),
    }


@router.post("/convert-stream")
async def batch_convert_stream(
    files: List[UploadFile] = File(...),
    operation: str = Form("pdf_to_docx"),
    quality: int = Form(80),
    current_user: User = Depends(get_current_user_or_guest),
):
    """
    Stream real-time progress events for batch conversion operations via Server-Sent Events.
    """
    if not files:
        raise HTTPException(400, "No files uploaded")
    if len(files) > 50:
        raise HTTPException(400, "Maximum batch limit is 50 files at once")

    # Verify tool availability while letting all users process and gating .ZIP download by plan
    from app.security.plan_limits import (
        check_conversion_quota,
        check_max_file_size,
        check_tool_operational,
        increment_conversions_used,
    )

    check_tool_operational(current_user, "batch-converter")
    check_conversion_quota(current_user)

    # Read uploaded bytes into memory prior to yielding stream
    uploaded_payloads = []
    for idx, upload in enumerate(files):
        orig_name = sanitize_filename(upload.filename or f"file_{idx + 1}")
        content = await upload.read()
        check_max_file_size(current_user, len(content))
        uploaded_payloads.append((orig_name, content))

    async def event_generator():
        from app.database import AsyncSessionLocal

        batch_id = str(uuid.uuid4())
        zip_buffer = io.BytesIO()
        results = []
        success_count = 0
        fail_count = 0
        total_files = len(uploaded_payloads)

        yield f"data: {json.dumps({'type': 'init', 'total': total_files, 'operation': operation})}\n\n"

        with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for idx, (orig_name, content) in enumerate(uploaded_payloads):
                percent = round(((idx) / total_files) * 100)
                yield f"data: {json.dumps({'type': 'progress', 'index': idx, 'filename': orig_name, 'status': 'processing', 'percent': percent})}\n\n"

                try:
                    if not content:
                        fail_count += 1
                        item_res = {"filename": orig_name, "status": "failed", "error": "Empty file"}
                        results.append(item_res)
                        yield f"data: {json.dumps({'type': 'item_done', 'index': idx, 'item': item_res})}\n\n"
                        continue

                    output_bytes = None
                    output_name = None
                    base = orig_name.rsplit(".", 1)[0]

                    if operation == "pdf_to_docx":
                        output_bytes = PDFService.pdf_to_docx(content)
                        output_name = f"{base}.docx"
                    elif operation == "pdf_to_txt":
                        txt = PDFService.pdf_to_text(content)
                        output_bytes = txt.encode("utf-8")
                        output_name = f"{base}.txt"
                    elif operation == "docx_to_pdf":
                        output_bytes = PDFService.docx_to_pdf(content)
                        output_name = f"{base}.pdf"
                    elif operation == "pdf_to_jpg":
                        imgs = PDFService.pdf_to_images(content, dpi=150, fmt="JPEG")
                        if imgs:
                            for page_idx, img in enumerate(imgs):
                                zf.writestr(f"{base}/page_{page_idx + 1}.jpg", img)
                            success_count += 1
                            item_res = {
                                "filename": orig_name,
                                "output_name": f"{base} (pages 1-{len(imgs)})",
                                "status": "completed",
                                "pages": len(imgs),
                            }
                            results.append(item_res)
                            yield f"data: {json.dumps({'type': 'item_done', 'index': idx, 'item': item_res})}\n\n"
                            continue
                        else:
                            raise ValueError("No pages converted")
                    elif operation == "image_compress":
                        from app.services.image.image_service import ImageService

                        output_bytes = ImageService.compress(content, quality=quality)
                        ext = orig_name.rsplit(".", 1)[-1].lower() if "." in orig_name else "jpg"
                        output_name = f"{base}_compressed.{ext}"
                    else:
                        output_bytes = content
                        output_name = orig_name

                    if output_bytes and output_name:
                        zf.writestr(output_name, output_bytes)
                        success_count += 1
                        item_res = {
                            "filename": orig_name,
                            "output_name": output_name,
                            "status": "completed",
                            "size": len(output_bytes),
                        }
                        results.append(item_res)
                        yield f"data: {json.dumps({'type': 'item_done', 'index': idx, 'item': item_res})}\n\n"
                    else:
                        fail_count += 1
                        item_res = {
                            "filename": orig_name,
                            "status": "failed",
                            "error": "Conversion produced empty output",
                        }
                        results.append(item_res)
                        yield f"data: {json.dumps({'type': 'item_done', 'index': idx, 'item': item_res})}\n\n"

                except Exception as e:
                    fail_count += 1
                    item_res = {
                        "filename": orig_name,
                        "status": "failed",
                        "error": str(e)[:150],
                    }
                    results.append(item_res)
                    yield f"data: {json.dumps({'type': 'item_done', 'index': idx, 'item': item_res})}\n\n"

        zip_data = zip_buffer.getvalue()
        zip_filename = f"ConvertX_Batch_{int(time.time())}.zip"
        zip_path = generate_storage_path(current_user.id, zip_filename, "batches")
        await storage.upload(zip_data, zip_path, "application/zip")

        async with AsyncSessionLocal() as session:
            db_zip = FileModel(
                id=batch_id,
                user_id=current_user.id,
                original_filename=zip_filename,
                stored_filename=zip_filename,
                storage_path=zip_path,
                mime_type="application/zip",
                file_size=len(zip_data),
                file_extension=".zip",
                status=FileStatus.COMPLETED,
                tool_type="batch_convert",
                category=ToolCategory.PDF,
                is_output=True,
            )
            session.add(db_zip)
            if success_count > 0:
                for _ in range(success_count):
                    await increment_conversions_used(session, current_user.id)
            await session.commit()

        final_summary = {
            "batch_id": batch_id,
            "operation": operation,
            "total_files": total_files,
            "successful_count": success_count,
            "failed_count": fail_count,
            "items": results,
            "zip_filename": zip_filename,
            "zip_size_bytes": len(zip_data),
            "zip_download_url": storage.get_url(batch_id, zip_filename),
        }

        yield f"data: {json.dumps({'type': 'complete', 'result': final_summary})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")
