"""
DocuFlow AI — Admin System & Diagnostics API Router
Handles analytics aggregation, asynchronous jobs listing, audit logs, system telemetry, tool switches, and runtime settings.
"""
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from pydantic import BaseModel

from app.database import get_db
from app.models import (
    User, File as FileModel, ProcessingJob, ToolUsage, AuditLog,
    JobStatus
)
from app.services.tool_registry import tool_registry
from app.security.dependencies import require_admin
from app.utils.cache import cache_get, cache_set

router = APIRouter(tags=["Admin System & Diagnostics"])


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing sensitive contents."""
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


# ─── Analytics, Jobs & Logs ───────────────────────────────────────────────────

@router.get("/analytics")
async def get_analytics(
    refresh: bool = Query(False, description="Bypass cache and force refresh analytics"),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get platform analytics summary (cached for 30 seconds)."""
    cache_key = "admin:analytics:summary"
    if not refresh:
        cached_analytics = await cache_get(cache_key)
        if cached_analytics is not None:
            return cached_analytics

    total_users = await db.scalar(select(func.count(User.id))) or 0
    active_users = await db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    total_files = await db.scalar(select(func.count(FileModel.id))) or 0
    total_storage = await db.scalar(select(func.sum(FileModel.file_size))) or 0
    total_jobs = await db.scalar(select(func.count(ProcessingJob.id))) or 0
    failed_jobs = await db.scalar(
        select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.FAILED)
    ) or 0
    completed_jobs = await db.scalar(
        select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.COMPLETED)
    ) or 0

    # Top tools
    top_tools_result = await db.execute(
        select(ToolUsage.tool_type, func.count(ToolUsage.id).label("usage_count"))
        .group_by(ToolUsage.tool_type)
        .order_by(desc("usage_count"))
        .limit(10)
    )
    top_tools = [{"tool": row[0], "count": row[1]} for row in top_tools_result.fetchall()]

    # Files by category
    files_by_cat_result = await db.execute(
        select(FileModel.category, func.count(FileModel.id).label("count"))
        .group_by(FileModel.category)
        .order_by(desc("count"))
    )
    files_by_category = [{"category": row[0], "count": row[1]} for row in files_by_cat_result.fetchall()]

    analytics_data = {
        "users": {"total": total_users, "active": active_users},
        "files": {"total": total_files, "total_storage_bytes": total_storage},
        "jobs": {"total": total_jobs, "completed": completed_jobs, "failed": failed_jobs},
        "top_tools": top_tools,
        "files_by_category": files_by_category,
    }
    await cache_set(cache_key, analytics_data, ttl_seconds=30)
    return analytics_data


@router.get("/jobs")
async def list_jobs(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all processing jobs."""
    query = select(ProcessingJob)
    if status:
        query = query.where(ProcessingJob.status == status)
    query = query.order_by(desc(ProcessingJob.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    jobs = result.scalars().all()

    total = await db.scalar(select(func.count(ProcessingJob.id)))
    return {
        "total": total,
        "items": [
            {
                "id": j.id,
                "user_id": j.user_id,
                "job_type": j.job_type,
                "status": j.status,
                "progress": j.progress,
                "error_message": j.error_message,
                "completed_at": j.completed_at.isoformat() if j.completed_at else None,
                "created_at": j.created_at.isoformat() if j.created_at else None,
            }
            for j in jobs
        ],
    }


@router.get("/logs")
async def get_audit_logs(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get audit logs."""
    result = await db.execute(
        select(AuditLog)
        .order_by(desc(AuditLog.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    logs = result.scalars().all()
    total = await db.scalar(select(func.count(AuditLog.id))) or 0
    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": l.id,
                "user_id": l.user_id,
                "action": l.action,
                "details": l.details,
                "ip_address": l.ip_address,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ],
    }


# ─── System Health & SMTP ─────────────────────────────────────────────────────

@router.get("/system")
async def system_status(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Provide a safe system-health summary without configuration or credentials."""
    await db.execute(select(func.count(User.id)))
    failed_jobs = await db.scalar(select(func.count(ProcessingJob.id)).where(ProcessingJob.status == JobStatus.FAILED)) or 0
    pending_jobs = await db.scalar(select(func.count(ProcessingJob.id)).where(ProcessingJob.status.in_([JobStatus.PENDING, JobStatus.PROCESSING]))) or 0
    return {"backend": "online", "database": "online", "storage": "available", "queue": {"pending": pending_jobs, "failed": failed_jobs}}


@router.get("/email/status")
async def get_email_status(admin: User = Depends(require_admin)):
    """Check SMTP configuration status and test connection in real-time."""
    from app.services.email import email_service
    from app.config import settings

    verification = await email_service.verify_smtp_connection()
    masked_user = ""
    if settings.smtp_user:
        parts = settings.smtp_user.split("@")
        if len(parts) == 2:
            masked_user = f"{parts[0][:3]}***@{parts[1]}"
        else:
            masked_user = f"{settings.smtp_user[:3]}***"

    return {
        "smtp_host": settings.smtp_host,
        "smtp_port": settings.smtp_port,
        "smtp_user": masked_user,
        "email_from": settings.email_from,
        "is_configured": email_service.is_configured,
        "connection_test": verification,
    }


@router.post("/email/test")
async def send_test_notification(
    admin: User = Depends(require_admin),
    to_email: Optional[str] = None,
):
    """Send a real-time test email notification to verify Gmail SMTP setup."""
    from app.services.email import email_service
    recipient = (to_email or admin.email).strip()
    result = await email_service.send_test_email(recipient)
    return result


# ─── Tool Management ──────────────────────────────────────────────────────────

class ToolUpdateRequest(BaseModel):
    enabled: Optional[bool] = None
    min_plan: Optional[str] = None
    maintenance_mode: Optional[bool] = None


@router.get("/tools")
async def list_admin_tools(_: User = Depends(require_admin)):
    """List all platform tools with their operational switch and plan restriction."""
    tools = tool_registry.get_all_tools()
    return {"items": tools, "total": len(tools)}


@router.patch("/tools/{tool_id}")
async def update_admin_tool(
    tool_id: str,
    data: ToolUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Toggle tool availability or update plan requirements."""
    updates = data.model_dump(exclude_unset=True)
    updated = tool_registry.update_tool(tool_id, updates)
    audit(db, admin.id, "tool.updated", f"tool_id={tool_id}; updates={updates}")
    return {"message": "Tool configuration updated", "tool": updated}


# ─── System Settings ──────────────────────────────────────────────────────────

class SystemSettingsUpdate(BaseModel):
    max_upload_size_mb: Optional[int] = None
    maintenance_mode: Optional[bool] = None
    banner_message: Optional[str] = None


_RUNTIME_SETTINGS = {
    "max_upload_size_mb": 100,
    "maintenance_mode": False,
    "banner_message": "",
}


@router.get("/system/settings")
async def get_system_settings(admin: User = Depends(require_admin)):
    """Retrieve full system runtime environment settings."""
    from app.config import settings
    from app.services.email import email_service

    return {
        "app_env": settings.app_env,
        "app_name": settings.app_name,
        "app_version": settings.app_version,
        "storage_provider": settings.storage_provider,
        "storage_path": settings.storage_local_path,
        "storage_bucket": settings.storage_bucket,
        "ai_provider": settings.ai_provider,
        "ai_model": settings.ai_model,
        "ai_base_url": settings.ai_base_url,
        "stt_provider": settings.stt_provider,
        "whisper_model": settings.whisper_model,
        "smtp_configured": email_service.is_configured,
        "smtp_host": settings.smtp_host,
        "smtp_port": settings.smtp_port,
        "smtp_user": settings.smtp_user,
        "max_upload_size_mb": _RUNTIME_SETTINGS["max_upload_size_mb"],
        "maintenance_mode": _RUNTIME_SETTINGS["maintenance_mode"],
        "banner_message": _RUNTIME_SETTINGS["banner_message"],
    }


@router.patch("/system/settings")
async def update_system_settings(
    data: SystemSettingsUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update runtime system configurations."""
    if data.max_upload_size_mb is not None:
        _RUNTIME_SETTINGS["max_upload_size_mb"] = max(1, data.max_upload_size_mb)
    if data.maintenance_mode is not None:
        _RUNTIME_SETTINGS["maintenance_mode"] = data.maintenance_mode
    if data.banner_message is not None:
        _RUNTIME_SETTINGS["banner_message"] = data.banner_message.strip()

    audit(db, admin.id, "system.settings_updated", f"settings={_RUNTIME_SETTINGS}")
    return {"message": "System settings updated successfully", "settings": _RUNTIME_SETTINGS}
