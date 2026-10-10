"""
DocuFlow AI — Celery Application Configuration
"""
from celery import Celery
from celery.schedules import crontab
from app.config import settings

celery_app = Celery(
    "docuflow",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=[
        "app.workers.pdf_tasks",
        "app.workers.image_tasks",
        "app.workers.audio_tasks",
        "app.workers.video_tasks",
        "app.workers.ocr_tasks",
        "app.workers.ai_tasks",
        "app.workers.batch_tasks",
        "app.workers.cleanup_tasks",
        "app.workers.email_tasks",
    ],
)

celery_app.conf.update(
    broker_connection_retry_on_startup=False,
    broker_connection_max_retries=1,
    broker_transport_options={
        "max_retries": 1,
        "socket_timeout": 0.5,
        "socket_connect_timeout": 0.5,
    },
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_soft_time_limit=600,   # 10 minutes soft limit
    task_time_limit=900,        # 15 minutes hard limit
    result_expires=86400,       # Results expire after 24h
    task_default_queue="default",
    task_routes={
        # Explicit module-path routing — safe and unambiguous
        "app.workers.pdf_tasks.*":     {"queue": "pdf_queue"},
        "app.workers.batch_tasks.*":   {"queue": "pdf_queue"},
        "app.workers.ocr_tasks.*":     {"queue": "pdf_queue"},
        "app.workers.image_tasks.*":   {"queue": "media_queue"},
        "app.workers.audio_tasks.*":   {"queue": "media_queue"},
        "app.workers.video_tasks.*":   {"queue": "media_queue"},
        "app.workers.ai_tasks.*":      {"queue": "ai_queue"},
        "app.workers.cleanup_tasks.*": {"queue": "default"},
        "app.workers.email_tasks.*":   {"queue": "default"},
        # Short prefix routes (backward compatibility)
        "pdf.*":                       {"queue": "pdf_queue"},
        "batch.*":                     {"queue": "pdf_queue"},
        "ocr.*":                       {"queue": "pdf_queue"},
        "image.*":                     {"queue": "media_queue"},
        "audio.*":                     {"queue": "media_queue"},
        "video.*":                     {"queue": "media_queue"},
        "ai.*":                        {"queue": "ai_queue"},
        "cleanup.*":                   {"queue": "default"},
        "email.*":                     {"queue": "default"},
        "*.dead_letter":               {"queue": "dead_letter_queue"},
        "app.workers.dead_letter.*":   {"queue": "dead_letter_queue"},
    },
    task_annotations={
        "*": {
            "rate_limit": "120/m",
        },
        "app.workers.ai_tasks.*": {
            "rate_limit": "60/m",
            "max_retries": 3,
            "default_retry_delay": 5,
        },
        "app.workers.pdf_tasks.*": {
            "max_retries": 3,
            "default_retry_delay": 2,
        },
    },
    beat_schedule={
        "purge-expired-files-hourly": {
            "task": "app.workers.cleanup_tasks.purge_expired_files_task",
            "schedule": 3600.0,  # Run every hour
            "kwargs": {"retention_hours": 24},
        },
        "purge-expired-sessions-daily": {
            "task": "app.workers.cleanup_tasks.purge_expired_sessions_task",
            "schedule": 86400.0,  # Run every 24 hours
        },
        "purge-expired-social-downloads-6h": {
            "task": "app.workers.cleanup_tasks.purge_expired_social_downloads_task",
            "schedule": 21600.0,  # Run every 6 hours
        },
        "reset-monthly-quotas-monthly": {
            "task": "app.workers.cleanup_tasks.reset_monthly_quotas_task",
            "schedule": crontab(day_of_month="1", hour="0", minute="0"),  # 1st of every month
        },
    },
)

