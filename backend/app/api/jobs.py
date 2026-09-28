"""
DocuFlow AI — Jobs API (Celery background job status & management)
"""
import asyncio
import json
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.models import ProcessingJob, JobStatus, User
from app.security.dependencies import get_current_user
from app.security.rate_limiter import jobs_rate_limiter
from app.workers.celery_app import celery_app

router = APIRouter(prefix="/api/jobs", tags=["Jobs"], dependencies=[Depends(jobs_rate_limiter)])


@router.get("/{job_id}")
async def get_job_status(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the status and result of a processing job."""
    result = await db.execute(
        select(ProcessingJob).where(
            ProcessingJob.id == job_id,
            ProcessingJob.user_id == current_user.id,
        )
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # Also check Celery task status if available
    celery_status = None
    if job.celery_task_id:
        task = celery_app.AsyncResult(job.celery_task_id)
        celery_status = task.status

    parsed_result = job.result
    if isinstance(parsed_result, str) and (parsed_result.startswith("{") or parsed_result.startswith("[")):
        try:
            import json
            parsed_result = json.loads(parsed_result)
        except Exception:
            pass

    return {
        "id": job.id,
        "job_type": job.job_type,
        "status": job.status,
        "progress": job.progress,
        "celery_status": celery_status,
        "result": parsed_result,
        "error_message": job.error_message,
        "processing_time_ms": job.processing_time_ms,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "completed_at": job.completed_at.isoformat() if job.completed_at else None,
        "output_file_id": job.output_file_id,
    }


@router.post("/{job_id}/cancel")
async def cancel_job(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Cancel a pending or processing job."""
    result = await db.execute(
        select(ProcessingJob).where(
            ProcessingJob.id == job_id,
            ProcessingJob.user_id == current_user.id,
        )
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if job.status not in (JobStatus.PENDING, JobStatus.PROCESSING):
        raise HTTPException(status_code=400, detail="Job cannot be cancelled in its current state")

    # Revoke Celery task
    if job.celery_task_id:
        celery_app.control.revoke(job.celery_task_id, terminate=True)

    job.status = JobStatus.CANCELLED
    await db.flush()

    return {"message": "Job cancelled"}



@router.get("/{job_id}/stream-progress")
async def stream_job_progress(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Server-Sent Events endpoint — streams real-time job progress updates.
    Yields `data:` JSON events every 1.5 seconds until the job completes or fails.
    """
    TERMINAL_STATES = {JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED}

    async def event_generator():
        consecutive_errors = 0
        while True:
            try:
                result = await db.execute(
                    select(ProcessingJob).where(
                        ProcessingJob.id == job_id,
                        ProcessingJob.user_id == current_user.id,
                    )
                )
                job = result.scalar_one_or_none()
                if not job:
                    payload = json.dumps({"error": "Job not found", "done": True})
                    yield f"data: {payload}\n\n"
                    return

                is_done = job.status in TERMINAL_STATES or (
                    hasattr(JobStatus, job.status) and JobStatus(job.status) in TERMINAL_STATES
                )
                payload = json.dumps({
                    "id": job_id,
                    "status": job.status,
                    "progress": job.progress or 0,
                    "done": is_done,
                    "error_message": job.error_message,
                })
                yield f"data: {payload}\n\n"
                consecutive_errors = 0
                if is_done:
                    return
            except Exception as exc:
                consecutive_errors += 1
                if consecutive_errors >= 3:
                    yield f"data: {json.dumps({'error': str(exc), 'done': True})}\n\n"
                    return

            await asyncio.sleep(1.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("")
async def list_jobs(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List recent jobs for current user with pagination."""
    query = (
        select(ProcessingJob)
        .where(ProcessingJob.user_id == current_user.id)
        .order_by(ProcessingJob.created_at.desc())
    )
    total = await db.scalar(
        select(func.count(ProcessingJob.id)).where(ProcessingJob.user_id == current_user.id)
    ) or 0
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    jobs = result.scalars().all()
    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": j.id,
                "job_type": j.job_type,
                "status": j.status,
                "progress": j.progress,
                "created_at": j.created_at.isoformat() if j.created_at else None,
                "output_file_id": j.output_file_id,
            }
            for j in jobs
        ],
    }
