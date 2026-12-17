"""
ConvertXAI — PDF Celery Tasks
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from app.workers._db import get_sync_session
from app.workers.celery_app import celery_app


def _get_sync_db():
    """Get a synchronous SQLAlchemy session for Celery workers from the shared engine."""
    return get_sync_session()


def _update_job(
    db,
    job_id: str,
    status: str,
    progress: int = 0,
    output_file_id: Optional[str] = None,
    error_message: Optional[str] = None,
    result: Optional[Any] = None,
):
    from app.models import ProcessingJob

    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
    if job:
        job.status = status
        job.progress = progress
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if status == "processing" and not job.started_at:
            job.started_at = now
        if output_file_id:
            job.output_file_id = output_file_id
        if error_message:
            job.error_message = error_message
        if result is not None:
            import json

            job.result = json.dumps(result) if isinstance(result, (dict, list)) else str(result)
        if status == "completed":
            job.completed_at = now
            if job.started_at:
                job.processing_time_ms = int((job.completed_at - job.started_at).total_seconds() * 1000)
        db.commit()

        # Broadcast real-time WebSocket progress update
        try:
            from app.services.websocket_manager import publish_job_progress

            publish_job_progress(
                job_id=job.id,
                status=status,
                progress=progress,
                output_file_id=output_file_id,
                error_message=error_message,
                result=job.result,
            )
        except Exception:
            pass

        # Emit CloudEvent on terminal state so decoupled subscribers dispatch webhooks/telemetry
        if status in ("completed", "failed"):
            try:
                from app.core.event_bus import CloudEvent, EventTypes, event_bus
                from app.services.event_subscribers import register_default_event_subscribers

                register_default_event_subscribers(event_bus)
                event_type = EventTypes.JOB_COMPLETED if status == "completed" else EventTypes.JOB_FAILED
                event_bus.publish_sync(
                    CloudEvent(
                        source="/convertxai/workers/pdf",
                        type=event_type,
                        subject=job.id,
                        data={
                            "user_id": job.user_id,
                            "job_id": job.id,
                            "status": status,
                            "tool_type": job.job_type,
                            "output_file_id": job.output_file_id,
                            "error_message": job.error_message,
                            "skip_ws": True,
                        },
                    )
                )
            except Exception as e:
                import logging

                logging.getLogger("convertxai.tasks").warning(f"Failed to publish job event: {e}")


def _create_output_file(
    db,
    user_id: str,
    filename: str,
    storage_path: str,
    mime_type: str,
    size: int,
    tool_type: str,
    category: str,
    file_hash: Optional[str] = None,
):
    from app.models import File, FileStatus

    f = File(
        id=str(uuid.uuid4()),
        user_id=user_id,
        file_hash=file_hash,
        original_filename=filename,
        stored_filename=filename,
        storage_path=storage_path,
        mime_type=mime_type,
        file_size=size,
        file_extension="." + filename.rsplit(".", 1)[-1] if "." in filename else "",
        status=FileStatus.COMPLETED.value,
        tool_type=tool_type,
        is_output=True,
        category=category,
    )
    db.add(f)
    db.commit()
    return f.id


@celery_app.task(
    bind=True,
    name="pdf.convert",
    max_retries=3,
    default_retry_delay=10,
    retry_backoff=True,
    retry_backoff_max=120,
    retry_jitter=True,
    time_limit=600,
    soft_time_limit=540,
)
def pdf_convert_task(self, job_id: str, input_path: str, user_id: str, options: dict):
    """Background task for PDF conversion operations."""
    from celery.exceptions import SoftTimeLimitExceeded

    from app.services.pdf.pdf_service import PDFService
    from app.services.storage.storage_service import generate_storage_path, storage

    db = _get_sync_db()
    try:
        _update_job(db, job_id, "processing", 10)

        if isinstance(options, str):
            import json

            try:
                parsed = json.loads(options)
                options = parsed if isinstance(parsed, dict) else {}
            except Exception:
                options = {}
        elif not isinstance(options, dict):
            options = {}

        # Read input file using storage abstraction
        file_bytes = storage.download_sync(input_path)

        operation = options.get("operation", "to_docx")
        _update_job(db, job_id, "processing", 40)

        output_bytes = None
        output_ext = "docx"
        output_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

        if operation in ("to_docx", "pdf_to_word"):
            output_bytes = PDFService.pdf_to_docx(file_bytes)
            output_ext = "docx"
            output_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        elif operation in ("to_txt", "pdf_to_txt"):
            text = PDFService.pdf_to_text(file_bytes)
            output_bytes = text.encode("utf-8")
            output_ext = "txt"
            output_mime = "text/plain"
        elif operation in ("to_md", "pdf_to_md"):
            text = PDFService.pdf_to_markdown(file_bytes)
            output_bytes = text.encode("utf-8")
            output_ext = "md"
            output_mime = "text/markdown"
        elif operation in ("to_jpg", "pdf_to_jpg"):
            images = PDFService.pdf_to_images(file_bytes, fmt="JPEG")
            output_bytes = images[0] if images else b""
            output_ext = "jpg"
            output_mime = "image/jpeg"
        elif operation in ("docx_to_pdf", "word_to_pdf"):
            output_bytes = PDFService.docx_to_pdf(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation in ("word_to_txt", "docx_to_txt"):
            output_bytes = PDFService.docx_to_text(file_bytes).encode("utf-8")
            output_ext = "txt"
            output_mime = "text/plain"
        elif operation in ("word_to_md", "docx_to_md"):
            output_bytes = PDFService.docx_to_markdown(file_bytes).encode("utf-8")
            output_ext = "md"
            output_mime = "text/markdown"
        elif operation in ("word_to_html", "docx_to_html"):
            output_bytes = PDFService.docx_to_html(file_bytes).encode("utf-8")
            output_ext = "html"
            output_mime = "text/html"
        elif operation in ("word_to_xml", "docx_to_xml"):
            output_bytes = PDFService.docx_to_xml(file_bytes).encode("utf-8")
            output_ext = "xml"
            output_mime = "application/xml"
        elif operation in ("word_to_rtf", "docx_to_rtf"):
            output_bytes = PDFService.docx_to_rtf(file_bytes).encode("utf-8")
            output_ext = "rtf"
            output_mime = "application/rtf"
        elif operation in ("word_to_odt", "docx_to_odt"):
            output_bytes = PDFService.docx_to_odt(file_bytes)
            output_ext = "odt"
            output_mime = "application/vnd.oasis.opendocument.text"
        elif operation in ("word_to_jpg", "docx_to_jpg"):
            output_bytes = PDFService.docx_to_images(file_bytes, fmt="JPEG")
            output_ext = "jpg"
            output_mime = "image/jpeg"
        elif operation in ("word_to_png", "docx_to_png"):
            output_bytes = PDFService.docx_to_images(file_bytes, fmt="PNG")
            output_ext = "png"
            output_mime = "image/png"
        elif operation in ("word_to_tiff", "docx_to_tiff"):
            output_bytes = PDFService.docx_to_images(file_bytes, fmt="TIFF")
            output_ext = "tiff"
            output_mime = "image/tiff"
        elif operation in ("word_to_svg", "docx_to_svg"):
            output_bytes = PDFService.docx_to_svg(file_bytes).encode("utf-8")
            output_ext = "svg"
            output_mime = "image/svg+xml"
        elif operation in ("pptx_to_pdf", "powerpoint_to_pdf"):
            output_bytes = PDFService.pptx_to_pdf(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation in ("xlsx_to_pdf", "excel_to_pdf"):
            output_bytes = PDFService.xlsx_to_pdf(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "html_to_pdf":
            output_bytes = PDFService.html_to_pdf(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "jpg_to_pdf":
            output_bytes = PDFService.jpg_to_pdf(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation in ("to_pptx", "pdf_to_powerpoint"):
            output_bytes = PDFService.pdf_to_pptx(file_bytes)
            output_ext = "pptx"
            output_mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        elif operation in ("to_xlsx", "pdf_to_excel"):
            output_bytes = PDFService.pdf_to_xlsx(file_bytes)
            output_ext = "xlsx"
            output_mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        elif operation in ("to_pdfa", "pdf_to_pdfa"):
            output_bytes = PDFService.pdf_to_pdfa(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "merge":
            extra_paths = options.get("extra_file_paths", [])
            pdf_list = [file_bytes]
            for p in extra_paths:
                pdf_list.append(storage.download_sync(p))
            output_bytes = PDFService.merge_pdfs(pdf_list)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "compress":
            quality = options.get("quality", 75)
            target_kb = options.get("target_kb")
            output_bytes = PDFService.compress_pdf(file_bytes, quality=quality, target_kb=target_kb)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "rotate":
            angle = options.get("angle", 90)
            output_bytes = PDFService.rotate_pdf(file_bytes, angle)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "watermark":
            text = options.get("text", "CONFIDENTIAL")
            output_bytes = PDFService.add_watermark(file_bytes, text)
            output_ext = "pdf"
            output_mime = "application/pdf"
        elif operation == "add_page_numbers":
            output_bytes = PDFService.add_page_numbers(file_bytes)
            output_ext = "pdf"
            output_mime = "application/pdf"

        _update_job(db, job_id, "processing", 80)

        if output_bytes:
            orig_name = options.get("original_filename", "output")
            base_name = orig_name.rsplit(".", 1)[0]
            out_filename = f"{base_name}_{operation}.{output_ext}"
            out_path = generate_storage_path(user_id, out_filename, "outputs")
            storage.upload_sync(output_bytes, out_path, output_mime)

            import hashlib

            out_hash = hashlib.sha256(output_bytes).hexdigest()
            output_file_id = _create_output_file(
                db,
                user_id,
                out_filename,
                out_path,
                output_mime,
                len(output_bytes),
                operation,
                "pdf",
                file_hash=out_hash,
            )
            _update_job(
                db,
                job_id,
                "completed",
                100,
                output_file_id=output_file_id,
                result={"output_file_id": output_file_id, "size": len(output_bytes)},
            )

    except SoftTimeLimitExceeded:
        _update_job(db, job_id, "failed", 0, error_message="Task exceeded time limit and was cancelled.")
        raise
    except Exception as e:
        _update_job(db, job_id, "failed", error_message=str(e)[:500])
        raise
    finally:
        db.close()
