import os
import time
import asyncio
import logging
from app.config import settings
from app.worker.celery_app import celery_app
from app.api.ai_common import background_build_and_index_chunks

logger = logging.getLogger("docuflow.worker.tasks")

@celery_app.task(bind=True, max_retries=3)
def build_and_index_chunks_task(self, file_id: str, text: str, chunk_size: int = 500, overlap: int = 50):
    """
    Celery task wrapper for offloading document chunking and vector embedding to Redis workers.
    """
    logger.info(f"Starting Celery task build_and_index_chunks_task for file: {file_id}")
    try:
        # Run the async FastAPI function in a synchronous Celery worker thread
        loop = asyncio.get_event_loop()
        if loop.is_closed():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            
        loop.run_until_complete(
            background_build_and_index_chunks(file_id, text, chunk_size, overlap)
        )
        logger.info(f"Completed Celery task build_and_index_chunks_task for file: {file_id}")
    except Exception as exc:
        logger.error(f"Failed build_and_index_chunks_task for file {file_id}: {exc}")
        self.retry(exc=exc, countdown=10)


@celery_app.task(name="app.worker.tasks.cleanup_temporary_files_task")
def cleanup_temporary_files_task():
    """
    Celery Beat task to automatically clean up orphaned files and old temporary social media files.
    """
    logger.info("Starting scheduled cleanup of temporary files...")
    count = 0
    now = time.time()
    try:
        temp_dir = os.path.join(settings.storage_local_path, "social_temp")
        if os.path.exists(temp_dir):
            for filename in os.listdir(temp_dir):
                filepath = os.path.join(temp_dir, filename)
                if os.path.isfile(filepath):
                    # Delete files older than 24 hours
                    if os.stat(filepath).st_mtime < now - 86400:
                        os.remove(filepath)
                        count += 1
                        
        logger.info(f"Cleanup complete. Removed {count} old temporary files.")
    except Exception as exc:
        logger.error(f"Failed during cleanup_temporary_files_task: {exc}")


@celery_app.task(bind=True, name="app.worker.tasks.dispatch_webhook_task", max_retries=5)
def dispatch_webhook_task(self, user_id: str, event_type: str, payload_data: dict):
    """
    Celery task to dispatch a webhook notification asynchronously.
    """
    logger.info(f"Dispatching webhook for event {event_type} (User: {user_id})")
    try:
        from app.services.webhook_service import dispatch_webhook_sync
        
        # Get synchronous session for worker
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        engine = create_engine(settings.sync_database_url)
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        db = SessionLocal()
        
        try:
            dispatch_webhook_sync(db, user_id, event_type, payload_data)
        finally:
            db.close()
            
    except Exception as exc:
        logger.error(f"Webhook dispatch failed: {exc}")
        # Retry with exponential backoff
        self.retry(exc=exc, countdown=2 ** self.request.retries)
