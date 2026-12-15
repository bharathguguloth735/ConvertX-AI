"""
ConvertXAI — Jobs API (Celery background job status & management)
"""

import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi import status as ws_status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import JobStatus, ProcessingJob, User
from app.security.dependencies import get_current_user
from app.security.rate_limiter import jobs_rate_limiter
from app.workers.celery_app import celery_app

router = APIRouter(prefix="/api/jobs", tags=["Jobs"], dependencies=[Depends(jobs_rate_limiter)])


@router.get("/notifications")
async def list_user_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve persistent & real-time push notifications for the authenticated user."""
    from app.services.notification_service import fetch_user_notifications

    items = await fetch_user_notifications(db, current_user.id)
    unread = sum(1 for item in items if not item.get("read"))
    return {"items": items, "unread_count": unread}


@router.post("/notifications/read-all")
async def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark all push notifications for the user as read."""
    from app.services.notification_service import mark_notifications_read

    updated = await mark_notifications_read(db, current_user.id, None)
    return {"updated": updated}


@router.post("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark a single push notification as read."""
    from app.services.notification_service import mark_notifications_read

    updated = await mark_notifications_read(db, current_user.id, notification_id)
    return {"updated": updated}


@router.delete("/notifications")
async def clear_all_notifications(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Clear all notifications for the current user."""
    from app.services.notification_service import clear_user_notifications

    deleted = await clear_user_notifications(db, current_user.id)
    return {"deleted": deleted}


@router.websocket("/ws/notifications")
async def websocket_user_notifications(
    websocket: WebSocket,
    token: str | None = Query(None),
):
    """
    User-scoped WebSocket channel delivering instant push notifications
    when background conversions, batch archives, or payments complete.
    """
    from app.security.auth import decode_token, is_token_blacklisted
    from app.services.websocket_manager import job_progress_manager

    raw_token = token or websocket.cookies.get("access_token")
    accepted = False
    user_id = None

    if not raw_token:
        await websocket.accept()
        accepted = True
        try:
            auth_msg = await asyncio.wait_for(websocket.receive_json(), timeout=5.0)
            raw_token = auth_msg.get("token") if isinstance(auth_msg, dict) else None
        except Exception:
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Authentication handshake failed")
            return

    if not raw_token:
        if not accepted:
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Authentication token missing")
        else:
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Authentication token missing")
        return

    try:
        payload = decode_token(raw_token)
        user_id = payload.get("sub")
        jti = payload.get("jti")
        if not user_id or payload.get("type") != "access" or (jti and await is_token_blacklisted(jti)):
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Invalid or revoked token")
            return
    except Exception:
        await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Invalid authentication token")
        return

    await job_progress_manager.connect_user(websocket, str(user_id), accept=not accepted)
    try:
        while True:
            msg = await websocket.receive_json()
            if isinstance(msg, dict) and msg.get("action") == "ping":
                await websocket.send_json({"type": "pong"})
    except (WebSocketDisconnect, ConnectionResetError):
        pass
    except Exception:
        pass
    finally:
        await job_progress_manager.disconnect_user(websocket, str(user_id))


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
                payload = json.dumps(
                    {
                        "id": job_id,
                        "status": job.status,
                        "progress": job.progress or 0,
                        "done": is_done,
                        "output_file_id": job.output_file_id,
                        "result": job.result,
                        "error_message": job.error_message,
                    }
                )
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


@router.websocket("/ws/{job_id}")
async def websocket_job_progress(
    websocket: WebSocket,
    job_id: str,
    token: str | None = Query(None),
):
    """
    WebSocket endpoint for real-time, event-driven job progress streaming.
    Eliminates SSE polling latency by pushing updates immediately as workers process.
    Supports JWT auth via query param '?token=' or first auth message handshake.
    """
    from app.database import AsyncSessionLocal
    from app.security.auth import decode_token, is_token_blacklisted
    from app.services.websocket_manager import job_progress_manager

    user_id = None
    if token:
        try:
            payload = decode_token(token)
            user_id = payload.get("sub")
            jti = payload.get("jti")
            if not user_id or payload.get("type") != "access" or (jti and await is_token_blacklisted(jti)):
                await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Invalid or revoked token")
                return
        except Exception:
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Invalid authentication token")
            return

    # If token was not provided in query param, accept connection and await initial auth payload
    if not user_id:
        await websocket.accept()
        try:
            auth_msg = await asyncio.wait_for(websocket.receive_json(), timeout=5.0)
            tok = auth_msg.get("token") if isinstance(auth_msg, dict) else None
            if not tok:
                await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Authentication token missing")
                return
            payload = decode_token(tok)
            user_id = payload.get("sub")
            jti = payload.get("jti")
            if not user_id or payload.get("type") != "access" or (jti and await is_token_blacklisted(jti)):
                await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Invalid or revoked token")
                return
            await job_progress_manager.connect(websocket, job_id, str(user_id))
        except Exception:
            await websocket.close(code=ws_status.WS_1008_POLICY_VIOLATION, reason="Authentication handshake failed")
            return
    else:
        await job_progress_manager.connect(websocket, job_id, str(user_id))

    # Verify job existence and user authorization
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(ProcessingJob).where(
                ProcessingJob.id == job_id,
                ProcessingJob.user_id == user_id,
            )
        )
        job = res.scalar_one_or_none()

    if not job:
        await websocket.send_json({"error": "Job not found", "done": True})
        await websocket.close(code=ws_status.WS_1000_NORMAL_CLOSURE)
        await job_progress_manager.disconnect(websocket, job_id)
        return

    TERMINAL_STATES = {JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED}
    is_done = job.status in TERMINAL_STATES or (
        hasattr(JobStatus, job.status) and JobStatus(job.status) in TERMINAL_STATES
    )

    # Immediately emit current progress snapshot upon connection
    initial_payload = {
        "id": job_id,
        "job_id": job_id,
        "status": job.status,
        "progress": job.progress or 0,
        "done": is_done,
        "output_file_id": job.output_file_id,
        "result": job.result,
        "error_message": job.error_message,
    }
    await websocket.send_json(initial_payload)

    if is_done:
        await websocket.close(code=ws_status.WS_1000_NORMAL_CLOSURE)
        await job_progress_manager.disconnect(websocket, job_id)
        return

    # Client interaction loop: listens for client ping heartbeats or cancel commands
    try:
        while True:
            msg = await websocket.receive_json()
            if isinstance(msg, dict):
                action = msg.get("action")
                if action == "ping":
                    await websocket.send_json({"action": "pong", "job_id": job_id})
                elif action == "cancel":
                    async with AsyncSessionLocal() as db:
                        res = await db.execute(
                            select(ProcessingJob).where(ProcessingJob.id == job_id, ProcessingJob.user_id == user_id)
                        )
                        j = res.scalar_one_or_none()
                        if j and j.status in (JobStatus.PENDING, JobStatus.PROCESSING):
                            if j.celery_task_id:
                                celery_app.control.revoke(j.celery_task_id, terminate=True)
                            j.status = JobStatus.CANCELLED
                            await db.commit()
                            await job_progress_manager.broadcast_to_job(
                                job_id, {"id": job_id, "status": "cancelled", "done": True}
                            )
                            break
    except (WebSocketDisconnect, ConnectionResetError):
        pass
    except Exception as exc:
        import logging

        logging.getLogger("convertxai.websocket").debug(f"[WS] WebSocket exception on job {job_id}: {exc}")
    finally:
        await job_progress_manager.disconnect(websocket, job_id)


@router.get("")
async def list_jobs(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List recent jobs for current user with pagination."""
    query = (
        select(ProcessingJob).where(ProcessingJob.user_id == current_user.id).order_by(ProcessingJob.created_at.desc())
    )
    total = await db.scalar(select(func.count(ProcessingJob.id)).where(ProcessingJob.user_id == current_user.id)) or 0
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
