"""
ConvertXAI — Webhook & AI-indexing Celery Tasks
(Previously lived in app/worker/tasks.py — moved here so app/worker/ can be a
 thin backward-compatibility shim with no business logic.)
"""

import asyncio
import logging
import os
import time

from app.config import settings
from app.workers.celery_app import celery_app

logger = logging.getLogger("convertxai.workers.webhook")


@celery_app.task(
    bind=True,
    name="app.workers.webhook_tasks.build_and_index_chunks_task",
    max_retries=3,
    time_limit=300,
    soft_time_limit=270,
)
def build_and_index_chunks_task(self, file_id: str, text: str, chunk_size: int = 500, overlap: int = 50):
    """
    Celery task wrapper for offloading document chunking and vector embedding
    to background workers.
    """
    logger.info("Starting build_and_index_chunks_task for file: %s", file_id)
    try:
        from app.api.ai_common import background_build_and_index_chunks

        loop = asyncio.get_event_loop()
        if loop.is_closed():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        loop.run_until_complete(background_build_and_index_chunks(file_id, text, chunk_size, overlap))
        logger.info("Completed build_and_index_chunks_task for file: %s", file_id)
    except Exception as exc:
        logger.error("Failed build_and_index_chunks_task for file %s: %s", file_id, exc)
        self.retry(exc=exc, countdown=10)


@celery_app.task(
    bind=True,
    name="app.workers.webhook_tasks.dispatch_webhook_task",
    max_retries=5,
    time_limit=120,
    soft_time_limit=90,
)
def dispatch_webhook_task(self, user_id: str, event_type: str, payload_data: dict):
    """
    Celery task to dispatch a webhook notification asynchronously with
    exponential-backoff retry.
    """
    logger.info("Dispatching webhook for event '%s' (user: %s)", event_type, user_id)
    try:
        from app.services.webhook_service import dispatch_webhook_sync
        from app.workers._db import get_sync_session

        db = get_sync_session()
        try:
            dispatch_webhook_sync(db, user_id, event_type, payload_data)
        finally:
            db.close()
    except Exception as exc:
        logger.error("Webhook dispatch failed for event '%s': %s", event_type, exc)
        self.retry(exc=exc, countdown=2**self.request.retries)


@celery_app.task(name="app.workers.webhook_tasks.cleanup_temporary_files_task", time_limit=300, soft_time_limit=270)
def cleanup_temporary_files_task():
    """
    Celery Beat task: clean orphaned social_temp files older than 24 hours.
    Kept here for backward-compat with any existing Beat schedule entries.
    """
    logger.info("Starting scheduled cleanup of temporary files...")
    count = 0
    now = time.time()
    try:
        temp_dir = os.path.join(settings.storage_local_path, "social_temp")
        if os.path.exists(temp_dir):
            for filename in os.listdir(temp_dir):
                filepath = os.path.join(temp_dir, filename)
                if os.path.isfile(filepath) and os.stat(filepath).st_mtime < now - 86400:
                    os.remove(filepath)
                    count += 1
        logger.info("Cleanup complete. Removed %d old temporary files.", count)
    except Exception as exc:
        logger.error("Failed during cleanup_temporary_files_task: %s", exc)
