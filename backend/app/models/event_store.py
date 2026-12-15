"""
ConvertXAI — Append-Only Domain Event Store & CQRS Audit Read Projection Models.
Provides cryptographic SHA-256 hash-chaining, optimistic concurrency control,
and strict separation between immutable write-side events and query-side projections.
"""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class DomainEventRecord(Base):
    """
    Immutable, append-only domain event log for audit-critical operations
    (billing, refunds, admin privileges, security revocations, GDPR erasure).
    """

    __tablename__ = "domain_events"
    __table_args__ = (
        UniqueConstraint(
            "aggregate_type",
            "aggregate_id",
            "stream_version",
            name="uq_domain_events_stream_version",
        ),
        Index("ix_domain_events_agg_ver", "aggregate_type", "aggregate_id", "stream_version"),
        Index("ix_domain_events_type_occurred", "event_type", "occurred_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False, unique=True, index=True)
    aggregate_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    aggregate_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    stream_version: Mapped[int] = mapped_column(Integer, nullable=False)
    event_type: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    correlation_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, unique=True, index=True)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    event_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utc_now_naive)


class AuditReadProjection(Base):
    """
    CQRS Read-Side Materialized Projection for fast timeline queries,
    severity filtering, and latest replayed aggregate state inspection.
    """

    __tablename__ = "audit_read_projections"
    __table_args__ = (Index("ix_audit_proj_agg_occurred", "aggregate_type", "aggregate_id", "occurred_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    sequence_no: Mapped[int] = mapped_column(Integer, nullable=False, unique=True, index=True)
    aggregate_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    aggregate_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    stream_version: Mapped[int] = mapped_column(Integer, nullable=False)
    event_type: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    severity: Mapped[str] = mapped_column(String(20), nullable=False, default="info", index=True)
    summary: Mapped[str] = mapped_column(String(500), nullable=False)
    projected_state_json: Mapped[str] = mapped_column(Text, nullable=False)
    correlation_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    event_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utc_now_naive, index=True)
