"""
ConvertXAI — API v2 Router
Implements the next-generation v2 contract featuring:
- Uniform `{data, meta, links}` response envelopes
- Keyset/cursor-based pagination (replacing offset pagination)
- Machine-readable v1-to-v2 migration guide & deprecation metadata
- CQRS audit read-model projections, event replay, and cryptographic integrity checks
"""

from __future__ import annotations

import base64
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.cqrs import (
    GetAggregateStateQuery,
    GetAuditProjectionStatsQuery,
    GetAuditTimelineQuery,
    VerifyAuditIntegrityQuery,
    query_bus,
)
from app.database import get_db
from app.middleware.version_routing import SUNSET_HTTP_DATE_V1
from app.models import ProcessingJob, User
from app.security.dependencies import get_current_user, require_admin
from app.services.tool_registry import tool_registry

router = APIRouter(prefix="/api/v2", tags=["API v2"])


class ApiV2Meta(BaseModel):
    api_version: str = "2.0"
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    pagination: Optional[Dict[str, Any]] = None


class ApiV2Envelope(BaseModel):
    data: Any
    meta: ApiV2Meta
    links: Dict[str, Optional[str]] = Field(default_factory=dict)


def _encode_job_cursor(created_at: datetime, job_id: str) -> str:
    payload = json.dumps({"ts": created_at.isoformat(), "id": job_id}, separators=(",", ":"))
    return base64.urlsafe_b64encode(payload.encode("utf-8")).decode("ascii")


def _decode_job_cursor(cursor: str) -> tuple[datetime, str]:
    try:
        raw = base64.urlsafe_b64decode(cursor.encode("ascii")).decode("utf-8")
        obj = json.loads(raw)
        return datetime.fromisoformat(obj["ts"]), str(obj["id"])
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid pagination cursor") from exc


@router.get("/meta", response_model=ApiV2Envelope)
async def get_api_v2_metadata():
    """Return active API versions, lifecycle status, deprecation schedule, and capabilities."""
    return ApiV2Envelope(
        data={
            "service": settings.app_name,
            "service_version": settings.app_version,
            "current_version": "2.0",
            "supported_versions": ["1.0", "2.0"],
            "versions": {
                "1.0": {
                    "prefix": "/api/v1",
                    "legacy_alias_prefix": "/api",
                    "status": "deprecated_maintenance",
                    "sunset_date": SUNSET_HTTP_DATE_V1,
                    "pagination": "offset",
                    "headers_emitted": ["X-API-Version", "Deprecation", "Sunset", "Link"],
                },
                "2.0": {
                    "prefix": "/api/v2",
                    "status": "active",
                    "pagination": "cursor",
                    "response_envelope": "{data, meta, links}",
                    "error_standard": "RFC 7807 / RFC 9457",
                    "cqrs_audit_endpoints": True,
                },
            },
            "websockets": {
                "canonical_prefix": "/api/ws",
                "channels_discovery": "/api/ws/channels",
                "job_progress": "/api/ws/jobs/{job_id}",
                "notifications": "/api/ws/notifications",
                "live_viewers": "/api/ws/viewers",
                "workspace_collaboration": "/api/ws/workspaces/{workspace_id}",
            },
        },
        meta=ApiV2Meta(),
        links={
            "self": "/api/v2/meta",
            "migration_guide": "/api/v2/migration-guide",
            "tools": "/api/v2/tools",
            "jobs": "/api/v2/jobs",
            "websockets": "/api/ws/channels",
        },
    )


@router.get("/migration-guide", response_model=ApiV2Envelope)
async def get_v1_to_v2_migration_guide():
    """Machine-readable migration specification for upgrading clients from v1 to v2."""
    return ApiV2Envelope(
        data={
            "from_version": "1.0",
            "to_version": "2.0",
            "sunset_date": SUNSET_HTTP_DATE_V1,
            "breaking_changes": [
                {
                    "area": "response_envelope",
                    "v1": "Flat JSON object or {items, total, page, per_page}",
                    "v2": "Standardized {data, meta, links} envelope",
                },
                {
                    "area": "pagination",
                    "v1": "Offset pagination (?page=1&per_page=20)",
                    "v2": "Keyset/cursor pagination (?cursor=<opaque>&limit=20) with meta.pagination.next_cursor",
                },
                {
                    "area": "websocket_discovery",
                    "v1": "Scattered (/api/jobs/ws/{id}, /api/stats/ws, /api/workspaces/{id}/ws)",
                    "v2": "Canonical /api/ws/* namespace with discovery at GET /api/ws/channels (v1 aliases preserved)",
                },
                {
                    "area": "audit_trail",
                    "v1": "Mutable SQL rows in /api/admin/logs",
                    "v2": "CQRS read projections + hash-chained event replay in /api/v2/audit/*",
                },
            ],
            "endpoint_mappings": [
                {"v1": "GET /api/v1/jobs", "v2": "GET /api/v2/jobs"},
                {"v1": "GET /api/v1/jobs/{job_id}", "v2": "GET /api/v2/jobs/{job_id}"},
                {"v1": "GET /api/v1/admin/tools", "v2": "GET /api/v2/tools"},
                {"v1": "GET /api/v1/admin/logs", "v2": "GET /api/v2/audit/events"},
            ],
        },
        meta=ApiV2Meta(),
        links={
            "self": "/api/v2/migration-guide",
            "meta": "/api/v2/meta",
        },
    )


@router.get("/tools", response_model=ApiV2Envelope)
async def list_tools_v2(
    category: Optional[str] = Query(
        None, description="Filter by tool category (pdf, image, audio, video, ai, social, document)"
    ),
    min_plan: Optional[str] = Query(None, description="Filter by minimum subscription plan"),
    cursor: Optional[str] = Query(None, description="Opaque cursor (last tool ID from previous page)"),
    limit: int = Query(25, ge=1, le=100),
):
    """List platform tools using v2 cursor pagination and standardized envelope."""
    tools = sorted(tool_registry.get_all_tools(), key=lambda t: str(t.get("id", "")))
    if category:
        cat_clean = category.strip().lower()
        tools = [t for t in tools if str(t.get("category", "")).lower() == cat_clean]
    if min_plan:
        plan_clean = min_plan.strip().lower()
        tools = [t for t in tools if str(t.get("min_plan", "free")).lower() == plan_clean]

    total_matching = len(tools)
    if cursor:
        tools = [t for t in tools if str(t.get("id", "")) > cursor]

    has_more = len(tools) > limit
    page_items = tools[:limit]
    next_cursor = str(page_items[-1]["id"]) if has_more and page_items else None

    return ApiV2Envelope(
        data=page_items,
        meta=ApiV2Meta(
            pagination={
                "strategy": "cursor",
                "limit": limit,
                "returned": len(page_items),
                "total_matching": total_matching,
                "has_more": has_more,
                "next_cursor": next_cursor,
            }
        ),
        links={
            "self": "/api/v2/tools",
            "next": f"/api/v2/tools?cursor={next_cursor}&limit={limit}" if next_cursor else None,
        },
    )


@router.get("/jobs", response_model=ApiV2Envelope)
async def list_jobs_v2(
    status: Optional[str] = Query(None, description="Optional job status filter"),
    cursor: Optional[str] = Query(None, description="Keyset pagination cursor from meta.pagination.next_cursor"),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List authenticated user jobs with keyset cursor pagination and v2 hypermedia links."""
    stmt = select(ProcessingJob).where(ProcessingJob.user_id == current_user.id)
    if status:
        stmt = stmt.where(ProcessingJob.status == status.strip().lower())

    if cursor:
        c_ts, c_id = _decode_job_cursor(cursor)
        stmt = stmt.where(
            or_(
                ProcessingJob.created_at < c_ts,
                and_(ProcessingJob.created_at == c_ts, ProcessingJob.id < c_id),
            )
        )

    stmt = stmt.order_by(ProcessingJob.created_at.desc(), ProcessingJob.id.desc()).limit(limit + 1)
    rows = list((await db.execute(stmt)).scalars().all())
    has_more = len(rows) > limit
    items = rows[:limit]
    next_cursor = (
        _encode_job_cursor(items[-1].created_at, items[-1].id) if has_more and items and items[-1].created_at else None
    )

    serialized: List[Dict[str, Any]] = [
        {
            "id": j.id,
            "job_type": j.job_type,
            "category": j.category,
            "status": j.status,
            "progress": j.progress,
            "output_file_id": j.output_file_id,
            "processing_time_ms": j.processing_time_ms,
            "created_at": j.created_at.isoformat() if j.created_at else None,
            "completed_at": j.completed_at.isoformat() if j.completed_at else None,
            "_links": {
                "self": f"/api/v2/jobs/{j.id}",
                "ws_progress": f"/api/ws/jobs/{j.id}",
                "sse_progress": f"/api/jobs/{j.id}/stream-progress",
                "output_download": f"/api/files/{j.output_file_id}/download" if j.output_file_id else None,
            },
        }
        for j in items
    ]

    return ApiV2Envelope(
        data=serialized,
        meta=ApiV2Meta(
            pagination={
                "strategy": "keyset_cursor",
                "limit": limit,
                "returned": len(serialized),
                "has_more": has_more,
                "next_cursor": next_cursor,
            }
        ),
        links={
            "self": "/api/v2/jobs",
            "next": f"/api/v2/jobs?cursor={next_cursor}&limit={limit}" if next_cursor else None,
        },
    )


@router.get("/jobs/{job_id}", response_model=ApiV2Envelope)
async def get_job_v2(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve a single job resource wrapped in the standardized v2 envelope."""
    result = await db.execute(
        select(ProcessingJob).where(
            ProcessingJob.id == job_id,
            ProcessingJob.user_id == current_user.id,
        )
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    parsed_result: Any = job.result
    if isinstance(parsed_result, str) and (parsed_result.startswith("{") or parsed_result.startswith("[")):
        try:
            parsed_result = json.loads(parsed_result)
        except Exception:
            pass

    return ApiV2Envelope(
        data={
            "id": job.id,
            "job_type": job.job_type,
            "category": job.category,
            "status": job.status,
            "progress": job.progress,
            "result": parsed_result,
            "error_message": job.error_message,
            "output_file_id": job.output_file_id,
            "processing_time_ms": job.processing_time_ms,
            "created_at": job.created_at.isoformat() if job.created_at else None,
            "completed_at": job.completed_at.isoformat() if job.completed_at else None,
        },
        meta=ApiV2Meta(),
        links={
            "self": f"/api/v2/jobs/{job.id}",
            "ws_progress": f"/api/ws/jobs/{job.id}",
            "sse_progress": f"/api/jobs/{job.id}/stream-progress",
            "cancel": f"/api/jobs/{job.id}/cancel",
            "output_download": f"/api/files/{job.output_file_id}/download" if job.output_file_id else None,
        },
    )


# ── CQRS Read-Side Audit & Event-Sourcing Endpoints (Admin Only) ──────────────


@router.get("/audit/events", response_model=ApiV2Envelope)
async def query_audit_events_v2(
    aggregate_type: Optional[str] = Query(None),
    aggregate_id: Optional[str] = Query(None),
    event_type: Optional[str] = Query(None),
    actor_id: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    cursor: Optional[int] = Query(None, description="Sequence cursor (return events with sequence_no < cursor)"),
    limit: int = Query(50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Query the CQRS read-side materialized audit projection with cursor pagination."""
    res = await query_bus.ask(
        GetAuditTimelineQuery(
            aggregate_type=aggregate_type,
            aggregate_id=aggregate_id,
            event_type=event_type,
            actor_id=actor_id,
            severity=severity,
            cursor_sequence=cursor,
            limit=limit,
        ),
        db,
    )
    next_cur = res["pagination"]["next_cursor"]
    return ApiV2Envelope(
        data=res["items"],
        meta=ApiV2Meta(pagination=res["pagination"]),
        links={
            "self": "/api/v2/audit/events",
            "next": f"/api/v2/audit/events?cursor={next_cur}&limit={limit}" if next_cur else None,
            "integrity": "/api/v2/audit/integrity",
        },
    )


@router.get("/audit/stats", response_model=ApiV2Envelope)
async def get_audit_projection_stats_v2(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve CQRS read-model projection counts grouped by aggregate type and severity."""
    stats = await query_bus.ask(GetAuditProjectionStatsQuery(), db)
    return ApiV2Envelope(
        data=stats,
        meta=ApiV2Meta(),
        links={
            "self": "/api/v2/audit/stats",
            "events": "/api/v2/audit/events",
            "integrity": "/api/v2/audit/integrity",
        },
    )


@router.get("/audit/aggregates/{aggregate_type}/{aggregate_id}", response_model=ApiV2Envelope)
async def replay_audit_aggregate_v2(
    aggregate_type: str,
    aggregate_id: str,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Reconstruct an aggregate's authoritative state by replaying its immutable domain event stream."""
    replayed = await query_bus.ask(
        GetAggregateStateQuery(aggregate_type=aggregate_type, aggregate_id=aggregate_id),
        db,
    )
    if not replayed.get("exists"):
        raise HTTPException(status_code=404, detail="Aggregate event stream not found")
    return ApiV2Envelope(
        data=replayed,
        meta=ApiV2Meta(),
        links={
            "self": f"/api/v2/audit/aggregates/{aggregate_type}/{aggregate_id}",
            "events": f"/api/v2/audit/events?aggregate_type={aggregate_type}&aggregate_id={aggregate_id}",
        },
    )


@router.get("/audit/integrity", response_model=ApiV2Envelope)
async def verify_audit_chain_integrity_v2(
    limit: Optional[int] = Query(None, ge=1, le=10000),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Cryptographically verify the SHA-256 hash chain across the immutable domain_events ledger."""
    report = await query_bus.ask(VerifyAuditIntegrityQuery(limit=limit), db)
    return ApiV2Envelope(
        data=report,
        meta=ApiV2Meta(),
        links={
            "self": "/api/v2/audit/integrity",
            "events": "/api/v2/audit/events",
        },
    )
