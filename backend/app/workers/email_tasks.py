"""
ConvertXAI — Email Celery Tasks
Asynchronously dispatches emails via Celery worker queue to prevent inline SMTP blocking.
"""

import logging
from typing import Optional

from app.services.email.email_service import email_service
from app.workers.celery_app import celery_app

logger = logging.getLogger("convertxai.workers.email")


@celery_app.task(
    name="app.workers.email_tasks.send_email_task",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    time_limit=60,
    soft_time_limit=45,
)
def send_email_task(
    self,
    to_email: str,
    subject: str,
    html_content: str,
    text_content: Optional[str] = None,
):
    """Celery task to send an email asynchronously in worker process."""
    try:
        result = email_service._send_sync(
            to_email=to_email,
            subject=subject,
            html_content=html_content,
            text_content=text_content,
        )
        err_code = (result.get("error_code") or "").lower()
        non_retryable = err_code in ("smtp_not_configured", "smtp_auth_failed", "smtp_disconnected")
        if (
            not result.get("success", False)
            and not non_retryable
            and "authentication failed" not in result.get("error", "").lower()
        ):
            if self.request.retries < self.max_retries:
                logger.warning(f"Retrying email to {to_email} due to: {result.get('error')}")
                raise self.retry(exc=Exception(result.get("error")))
        return result
    except Exception as exc:
        logger.error(f"Error in send_email_task to {to_email}: {exc}")
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc)
        return {"success": False, "error": str(exc)}


def _run_async_or_threaded(coro):
    """Safely execute an async coroutine from sync Celery worker or async test runner."""
    import asyncio

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    if loop and loop.is_running():
        import concurrent.futures

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            return pool.submit(asyncio.run, coro).result()
    else:
        return asyncio.run(coro)


@celery_app.task(
    name="app.workers.email_tasks.send_verification_email_task",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    time_limit=60,
    soft_time_limit=45,
)
def send_verification_email_task(
    self,
    to_email: str,
    verify_url: str,
    name: Optional[str] = None,
):
    """Celery task to send an email verification link asynchronously."""
    try:
        return _run_async_or_threaded(email_service.send_verification_email(to_email, verify_url, name))
    except Exception as exc:
        logger.error(f"Error in send_verification_email_task to {to_email}: {exc}")
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc)
        return {"success": False, "error": str(exc)}


@celery_app.task(
    name="app.workers.email_tasks.send_password_reset_email_task",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    time_limit=60,
    soft_time_limit=45,
)
def send_password_reset_email_task(
    self,
    to_email: str,
    reset_url: str,
    name: Optional[str] = None,
):
    """Celery task to send a password reset link asynchronously."""
    try:
        return _run_async_or_threaded(email_service.send_password_reset_email(to_email, reset_url, name))
    except Exception as exc:
        logger.error(f"Error in send_password_reset_email_task to {to_email}: {exc}")
        if self.request.retries < self.max_retries:
            raise self.retry(exc=exc)
        return {"success": False, "error": str(exc)}
