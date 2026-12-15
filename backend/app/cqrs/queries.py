"""
ConvertXAI — CQRS Read-Side Queries & Query Bus
Strictly decoupled read path querying materialized `AuditReadProjection` views
and event-sourced aggregate replay streams without mutating write state.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, Optional, Type, TypeVar

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs.event_store import event_store
from app.models.event_store import AuditReadProjection


@dataclass(frozen=True)
class AuditQuery:
    """Base read-side query marker."""


@dataclass(frozen=True)
class GetAuditTimelineQuery(AuditQuery):
    aggregate_type: Optional[str] = None
    aggregate_id: Optional[str] = None
    event_type: Optional[str] = None
    actor_id: Optional[str] = None
    severity: Optional[str] = None
    cursor_sequence: Optional[int] = None
    limit: int = 50


@dataclass(frozen=True)
class GetAggregateStateQuery(AuditQuery):
    aggregate_type: str = ""
    aggregate_id: str = ""


@dataclass(frozen=True)
class VerifyAuditIntegrityQuery(AuditQuery):
    limit: Optional[int] = None


@dataclass(frozen=True)
class GetAuditProjectionStatsQuery(AuditQuery):
    pass


Q = TypeVar("Q", bound=AuditQuery)
QueryHandler = Callable[[Any, AsyncSession], Awaitable[Dict[str, Any]]]


class QueryBus:
    """Dispatches read-side CQRS queries against materialized projections and streams."""

    def __init__(self) -> None:
        self._handlers: Dict[Type[AuditQuery], QueryHandler] = {}

    def register(self, query_type: Type[Q], handler: QueryHandler) -> None:
        self._handlers[query_type] = handler

    async def ask(self, query: AuditQuery, db: AsyncSession) -> Dict[str, Any]:
        handler = self._handlers.get(type(query))
        if handler is None:
            raise ValueError(f"No query handler registered for {type(query).__name__}")
        return await handler(query, db)


async def _handle_get_audit_timeline(query: GetAuditTimelineQuery, db: AsyncSession) -> Dict[str, Any]:
    stmt = select(AuditReadProjection)
    if query.aggregate_type:
        stmt = stmt.where(AuditReadProjection.aggregate_type == query.aggregate_type)
    if query.aggregate_id:
        stmt = stmt.where(AuditReadProjection.aggregate_id == query.aggregate_id)
    if query.event_type:
        stmt = stmt.where(AuditReadProjection.event_type == query.event_type)
    if query.actor_id:
        stmt = stmt.where(AuditReadProjection.actor_id == query.actor_id)
    if query.severity:
        stmt = stmt.where(AuditReadProjection.severity == query.severity)
    if query.cursor_sequence is not None:
        stmt = stmt.where(AuditReadProjection.sequence_no < query.cursor_sequence)

    limit = max(1, min(query.limit, 200))
    stmt = stmt.order_by(AuditReadProjection.sequence_no.desc()).limit(limit + 1)
    rows = list((await db.execute(stmt)).scalars().all())
    has_more = len(rows) > limit
    items = rows[:limit]
    next_cursor = str(items[-1].sequence_no) if has_more and items else None

    return {
        "items": [
            {
                "id": p.id,
                "sequence_no": p.sequence_no,
                "aggregate_type": p.aggregate_type,
                "aggregate_id": p.aggregate_id,
                "stream_version": p.stream_version,
                "event_type": p.event_type,
                "actor_id": p.actor_id,
                "severity": p.severity,
                "summary": p.summary,
                "projected_state": json.loads(p.projected_state_json),
                "correlation_id": p.correlation_id,
                "event_hash": p.event_hash,
                "occurred_at": p.occurred_at.isoformat(),
            }
            for p in items
        ],
        "pagination": {
            "limit": limit,
            "has_more": has_more,
            "next_cursor": next_cursor,
        },
    }


async def _handle_get_aggregate_state(query: GetAggregateStateQuery, db: AsyncSession) -> Dict[str, Any]:
    return await event_store.replay_aggregate(db, query.aggregate_type, query.aggregate_id)


async def _handle_verify_integrity(query: VerifyAuditIntegrityQuery, db: AsyncSession) -> Dict[str, Any]:
    return await event_store.verify_chain_integrity(db, limit=query.limit)


async def _handle_projection_stats(query: GetAuditProjectionStatsQuery, db: AsyncSession) -> Dict[str, Any]:
    total = await db.scalar(select(func.count(AuditReadProjection.id))) or 0
    by_agg_rows = (
        await db.execute(
            select(AuditReadProjection.aggregate_type, func.count(AuditReadProjection.id)).group_by(
                AuditReadProjection.aggregate_type
            )
        )
    ).all()
    by_sev_rows = (
        await db.execute(
            select(AuditReadProjection.severity, func.count(AuditReadProjection.id)).group_by(
                AuditReadProjection.severity
            )
        )
    ).all()
    return {
        "total_projected_events": int(total),
        "by_aggregate_type": {row[0]: int(row[1]) for row in by_agg_rows},
        "by_severity": {row[0]: int(row[1]) for row in by_sev_rows},
    }


query_bus = QueryBus()
query_bus.register(GetAuditTimelineQuery, _handle_get_audit_timeline)
query_bus.register(GetAggregateStateQuery, _handle_get_aggregate_state)
query_bus.register(VerifyAuditIntegrityQuery, _handle_verify_integrity)
query_bus.register(GetAuditProjectionStatsQuery, _handle_projection_stats)
