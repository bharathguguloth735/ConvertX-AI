"""DocuFlow AI — Batch Processing Celery Task"""
import io
import uuid
import zipfile
from app.workers.celery_app import celery_app


@celery_app.task(bind=True, name="batch.process")
def batch_process_task(self, batch_id: str, user_id: str, options: dict):
    from app.workers.pdf_tasks import _get_sync_db
    from app.models import BatchJob, JobStatus
    from app.services.storage.storage_service import storage

    db = _get_sync_db()
    try:
        batch = db.query(BatchJob).filter(BatchJob.id == batch_id).first()
        if not batch:
            return

        batch.status = "processing"
        db.commit()

        file_paths = options.get("file_paths", [])
        operation = options.get("operation", "convert")
        output_format = options.get("output_format", "webp")

        processed = []  # List of tuples: (filename, bytes)
        failed = 0

        for i, path in enumerate(file_paths):
            try:
                fb = storage.download_sync(path)
                out_bytes = None
                out_name = f"{uuid.uuid4().hex[:8]}.{output_format}"

                if operation == "convert_image":
                    from app.services.image.image_service import ImageService
                    out_bytes = ImageService.convert_format(fb, output_format.upper())
                elif operation == "compress_image":
                    from app.services.image.image_service import ImageService
                    out_bytes = ImageService.compress(fb, quality=int(options.get("quality", 70)))
                elif operation == "pdf_to_txt":
                    from app.services.pdf.pdf_service import PDFService
                    text = PDFService.pdf_to_text(fb)
                    out_bytes = text.encode("utf-8")
                    out_name = f"{uuid.uuid4().hex[:8]}.txt"

                if out_bytes:
                    item_path = f"outputs/{user_id}/batch_{batch_id}/{out_name}"
                    storage.upload_sync(out_bytes, item_path)
                    processed.append((out_name, out_bytes))

                batch.processed_files = i + 1
                db.commit()

            except Exception:
                failed += 1
                batch.failed_files = failed
                db.commit()

        # Create and upload ZIP bundle via storage abstraction
        if processed:
            zip_buffer = io.BytesIO()
            with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
                for item_name, item_bytes in processed:
                    zf.writestr(item_name, item_bytes)

            zip_path = f"outputs/{user_id}/batch_{batch_id}/result.zip"
            storage.upload_sync(zip_buffer.getvalue(), zip_path, "application/zip")
            batch.output_zip_path = zip_path

        batch.status = "completed"
        db.commit()

        # Trigger completion webhook
        try:
            from app.worker.tasks import dispatch_webhook_task
            payload = {
                "batch_id": batch.id,
                "status": "completed",
                "processed_files": batch.processed_files,
                "failed_files": batch.failed_files,
                "output_zip_path": batch.output_zip_path
            }
            dispatch_webhook_task.delay(user_id, "batch.completed", payload)
        except Exception:
            pass

    except Exception as e:
        if batch:
            batch.status = "failed"
            batch.error_message = str(e)[:500]
            db.commit()
            
            # Trigger failure webhook
            try:
                from app.worker.tasks import dispatch_webhook_task
                payload = {
                    "batch_id": batch.id,
                    "status": "failed",
                    "error_message": batch.error_message
                }
                dispatch_webhook_task.delay(user_id, "batch.failed", payload)
            except Exception:
                pass
        raise
    finally:
        db.close()

