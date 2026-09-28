"""
DocuFlow AI — Celery App Backward Compatibility Re-export
Redirects legacy 'app.worker.celery_app' references to the unified 'app.workers.celery_app'.
"""
from app.workers.celery_app import celery_app

__all__ = ["celery_app"]
