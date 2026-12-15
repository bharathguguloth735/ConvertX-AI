"""
ConvertXAI — Append-Only Hash-Chained Event Store
Provides:
1. Optimistic Concurrency Control via `(aggregate_type, aggregate_id, stream_version)`
2. Tamper-evident SHA-256 hash chaining (`prev_hash -> event_hash`)
3. Idempotent command/event deduplication via `idempotency_key`
4. Aggregate state reconstruction (`replay_aggregate`)
5. Full cryptographic audit chain verification (`verify_chain_integrity`)
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs.projections import apply_domain_event, describe_domain_event
from app.models.event_store import AuditReadProjection, DomainEventRecord

GENESIS_HASH = "0" * 64


class ConcurrencyConflictError(Exception):
    """Raised when an expected aggregate stream version conflicts with persisted events."""


def compute_event_hash(
    *,
    sequence_no: int,
    aggregate_type: str,
    aggregate_id: str,
    stream_version: int,
    event_type: str,
    actor_id: Optional[str],
    payload_json: str,
    prev_hash: str,
    occurred_at_iso: str,
) -> str:
    """Compute a deterministic SHA-256 digest linking each event to the previous chain hash."""
    canonical = json.dumps(
        {
            "sequence_no": sequence_no,
            "aggregate_type": aggregate_type,
            "aggregate_id": aggregate_id,
            "stream_version": stream_version,
            "event_type": event_type,
            "actor_id": actor_id or "",
            "payload_json": payload_json,
            "prev_hash": prev_hash,
            "occurred_at": occurred_at_iso,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class EventStore:
    """Transactional append-only Event Store backed by SQLAlchemy AsyncSession."""

    async def append_event(
        self,
        db: AsyncSession,
        *,
        aggregate_type: str,
        aggregate_id: str,
        event_type: str,
        payload: Dict[str, Any],
        actor_id: Optional[str] = None,
        correlation_id: Optional[str] = None,
        idempotency_key: Optional[str] = None,
        expected_version: Optional[int] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> DomainEventRecord:
        """
        Append an immutable domain event to the store and update the CQRS read projection.
        Enforces optimistic concurrency control when `expected_version` is specified.
        """
        if idempotency_key:
            existing_res = await db.execute(
                select(DomainEventRecord).where(DomainEventRecord.idempotency_key == idempotency_key)
            )
            existing = existing_res.scalar_one_or_none()
            if existing is not None:
                return existing

        # Determine current aggregate version and reconstruct prior state
        prior_events = await self.load_stream(db, aggregate_type, aggregate_id)
        current_version = prior_events[-1].stream_version if prior_events else 0

        if expected_version is not None and current_version != expected_version:
            raise ConcurrencyConflictError(
                f"Concurrency conflict on {aggregate_type}:{aggregate_id}: "
                f"expected version {expected_version}, found {current_version}"
            )

        next_version = current_version + 1

        # Determine global chain head (sequence_no + prev_hash)
        head_res = await db.execute(select(DomainEventRecord).order_by(DomainEventRecord.sequence_no.desc()).limit(1))
        head = head_res.scalar_one_or_none()
        next_seq = (head.sequence_no + 1) if head is not None else 1
        prev_hash = head.event_hash if head is not None else GENESIS_HASH

        occurred_at = datetime.now(timezone.utc).replace(tzinfo=None)
        occurred_iso = occurred_at.isoformat()
        payload_json = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
        metadata_json = json.dumps(metadata, sort_keys=True, separators=(",", ":"), default=str) if metadata else None

        event_hash = compute_event_hash(
            sequence_no=next_seq,
            aggregate_type=aggregate_type,
            aggregate_id=aggregate_id,
            stream_version=next_version,
            event_type=event_type,
            actor_id=actor_id,
            payload_json=payload_json,
            prev_hash=prev_hash,
            occurred_at_iso=occurred_iso,
        )

        event_id = str(uuid.uuid4())
        record = DomainEventRecord(
            id=event_id,
            sequence_no=next_seq,
            aggregate_type=aggregate_type,
            aggregate_id=aggregate_id,
            stream_version=next_version,
            event_type=event_type,
            actor_id=actor_id,
            correlation_id=correlation_id,
            idempotency_key=idempotency_key,
            payload_json=payload_json,
            metadata_json=metadata_json,
            prev_hash=prev_hash,
            event_hash=event_hash,
            occurred_at=occurred_at,
        )

        # Fold prior state + new event for the CQRS materialized read projection
        prior_state: Dict[str, Any] = {}
        for prior in prior_events:
            prior_payload = json.loads(prior.payload_json)
            prior_state = apply_domain_event(
                prior_state,
                prior.event_type,
                prior_payload,
                prior.stream_version,
                prior.occurred_at.isoformat(),
            )
        projected_state = apply_domain_event(
            prior_state,
            event_type,
            payload,
            next_version,
            occurred_iso,
        )
        severity, summary = describe_domain_event(event_type, aggregate_type, aggregate_id, payload)

        projection = AuditReadProjection(
            id=event_id,
            sequence_no=next_seq,
            aggregate_type=aggregate_type,
            aggregate_id=aggregate_id,
            stream_version=next_version,
            event_type=event_type,
            actor_id=actor_id,
            severity=severity,
            summary=summary[:500],
            projected_state_json=json.dumps(projected_state, sort_keys=True, default=str),
            correlation_id=correlation_id,
            event_hash=event_hash,
            occurred_at=occurred_at,
        )

        db.add(record)
        db.add(projection)
        try:
            await db.flush()
        except IntegrityError as exc:
            await db.rollback()
            raise ConcurrencyConflictError(
                f"Optimistic concurrency conflict appending {event_type} on {aggregate_type}:{aggregate_id}"
            ) from exc

        return record

    async def load_stream(
        self,
        db: AsyncSession,
        aggregate_type: str,
        aggregate_id: str,
    ) -> List[DomainEventRecord]:
        """Load all immutable events for an aggregate ordered by `stream_version`."""
        res = await db.execute(
            select(DomainEventRecord)
            .where(
                DomainEventRecord.aggregate_type == aggregate_type,
                DomainEventRecord.aggregate_id == aggregate_id,
            )
            .order_by(DomainEventRecord.stream_version.asc())
        )
        return list(res.scalars().all())

    async def replay_aggregate(
        self,
        db: AsyncSession,
        aggregate_type: str,
        aggregate_id: str,
    ) -> Dict[str, Any]:
        """Deterministically reconstruct current aggregate state by replaying its event stream."""
        events = await self.load_stream(db, aggregate_type, aggregate_id)
        state: Dict[str, Any] = {}
        history: List[Dict[str, Any]] = []

        for ev in events:
            payload = json.loads(ev.payload_json)
            state = apply_domain_event(
                state,
                ev.event_type,
                payload,
                ev.stream_version,
                ev.occurred_at.isoformat(),
            )
            history.append(
                {
                    "id": ev.id,
                    "sequence_no": ev.sequence_no,
                    "stream_version": ev.stream_version,
                    "event_type": ev.event_type,
                    "actor_id": ev.actor_id,
                    "event_hash": ev.event_hash,
                    "prev_hash": ev.prev_hash,
                    "occurred_at": ev.occurred_at.isoformat(),
                    "payload": payload,
                }
            )

        return {
            "aggregate_type": aggregate_type,
            "aggregate_id": aggregate_id,
            "version": events[-1].stream_version if events else 0,
            "exists": len(events) > 0,
            "state": state,
            "event_count": len(events),
            "events": history,
        }

    async def verify_chain_integrity(
        self,
        db: AsyncSession,
        limit: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Walk the global event chain in sequence order and verify:
        1. Every event's `prev_hash` matches the preceding event's `event_hash` (or genesis).
        2. Every event's `event_hash` matches a freshly computed SHA-256 digest.
        """
        stmt = select(DomainEventRecord).order_by(DomainEventRecord.sequence_no.asc())
        if limit is not None and limit > 0:
            stmt = stmt.limit(limit)

        rows = list((await db.execute(stmt)).scalars().all())
        expected_prev = GENESIS_HASH
        checked = 0
        latest_hash = GENESIS_HASH

        for ev in rows:
            checked += 1
            if ev.prev_hash != expected_prev:
                return {
                    "valid": False,
                    "checked_events": checked,
                    "broken_sequence": ev.sequence_no,
                    "reason": "prev_hash linkage mismatch",
                    "latest_hash": latest_hash,
                }

            recomputed = compute_event_hash(
                sequence_no=ev.sequence_no,
                aggregate_type=ev.aggregate_type,
                aggregate_id=ev.aggregate_id,
                stream_version=ev.stream_version,
                event_type=ev.event_type,
                actor_id=ev.actor_id,
                payload_json=ev.payload_json,
                prev_hash=ev.prev_hash,
                occurred_at_iso=ev.occurred_at.isoformat(),
            )
            if ev.event_hash != recomputed:
                return {
                    "valid": False,
                    "checked_events": checked,
                    "broken_sequence": ev.sequence_no,
                    "reason": "event_hash digest mismatch (tampering detected)",
                    "latest_hash": latest_hash,
                }

            expected_prev = ev.event_hash
            latest_hash = ev.event_hash

        total_events = await db.scalar(select(func.count(DomainEventRecord.id))) or 0
        return {
            "valid": True,
            "checked_events": checked,
            "total_events": int(total_events),
            "broken_sequence": None,
            "latest_hash": latest_hash,
        }


event_store = EventStore()
