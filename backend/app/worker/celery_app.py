import os
from celery import Celery
from app.config import settings

# Initialize Celery
celery_app = Celery(
    "docuflow_worker",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.worker.tasks"]
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_time_limit=3600,  # 1 hour hard limit for long AI tasks
)

from celery.schedules import crontab

celery_app.conf.beat_schedule = {
    "cleanup-temporary-files-daily": {
        "task": "app.worker.tasks.cleanup_temporary_files_task",
        "schedule": crontab(hour=3, minute=0), # Run at 3:00 AM UTC
    }
}
