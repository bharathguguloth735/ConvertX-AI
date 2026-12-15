"""ConvertXAI — AI tasks worker stub"""

from app.workers.celery_app import celery_app


@celery_app.task(bind=True, name="ai.dummy", time_limit=300, soft_time_limit=270)
def ai_dummy_task(self):
    pass
