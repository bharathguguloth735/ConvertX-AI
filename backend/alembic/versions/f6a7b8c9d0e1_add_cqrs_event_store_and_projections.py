"""add cqrs event store and audit read projections

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-11-26

Creates immutable hash-chained `domain_events` table and CQRS read-side
materialized `audit_read_projections` table for audit-critical operations.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "f6a7b8c9d0e1"
down_revision: Union[str, Sequence[str], None] = "e5f6a7b8c9d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("domain_events"):
        op.create_table(
            "domain_events",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("sequence_no", sa.Integer(), nullable=False),
            sa.Column("aggregate_type", sa.String(length=80), nullable=False),
            sa.Column("aggregate_id", sa.String(length=128), nullable=False),
            sa.Column("stream_version", sa.Integer(), nullable=False),
            sa.Column("event_type", sa.String(length=120), nullable=False),
            sa.Column("actor_id", sa.String(length=64), nullable=True),
            sa.Column("correlation_id", sa.String(length=128), nullable=True),
            sa.Column("idempotency_key", sa.String(length=255), nullable=True),
            sa.Column("payload_json", sa.Text(), nullable=False),
            sa.Column("metadata_json", sa.Text(), nullable=True),
            sa.Column("prev_hash", sa.String(length=64), nullable=False),
            sa.Column("event_hash", sa.String(length=64), nullable=False),
            sa.Column("occurred_at", sa.DateTime(), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "aggregate_type",
                "aggregate_id",
                "stream_version",
                name="uq_domain_events_stream_version",
            ),
        )
        op.create_index("ix_domain_events_id", "domain_events", ["id"], unique=False)
        op.create_index("ix_domain_events_sequence_no", "domain_events", ["sequence_no"], unique=True)
        op.create_index("ix_domain_events_aggregate_type", "domain_events", ["aggregate_type"], unique=False)
        op.create_index("ix_domain_events_aggregate_id", "domain_events", ["aggregate_id"], unique=False)
        op.create_index("ix_domain_events_event_type", "domain_events", ["event_type"], unique=False)
        op.create_index("ix_domain_events_actor_id", "domain_events", ["actor_id"], unique=False)
        op.create_index("ix_domain_events_correlation_id", "domain_events", ["correlation_id"], unique=False)
        op.create_index("ix_domain_events_idempotency_key", "domain_events", ["idempotency_key"], unique=True)
        op.create_index("ix_domain_events_event_hash", "domain_events", ["event_hash"], unique=False)
        op.create_index(
            "ix_domain_events_agg_ver",
            "domain_events",
            ["aggregate_type", "aggregate_id", "stream_version"],
            unique=False,
        )
        op.create_index(
            "ix_domain_events_type_occurred",
            "domain_events",
            ["event_type", "occurred_at"],
            unique=False,
        )

    if not inspector.has_table("audit_read_projections"):
        op.create_table(
            "audit_read_projections",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("sequence_no", sa.Integer(), nullable=False),
            sa.Column("aggregate_type", sa.String(length=80), nullable=False),
            sa.Column("aggregate_id", sa.String(length=128), nullable=False),
            sa.Column("stream_version", sa.Integer(), nullable=False),
            sa.Column("event_type", sa.String(length=120), nullable=False),
            sa.Column("actor_id", sa.String(length=64), nullable=True),
            sa.Column("severity", sa.String(length=20), nullable=False),
            sa.Column("summary", sa.String(length=500), nullable=False),
            sa.Column("projected_state_json", sa.Text(), nullable=False),
            sa.Column("correlation_id", sa.String(length=128), nullable=True),
            sa.Column("event_hash", sa.String(length=64), nullable=False),
            sa.Column("occurred_at", sa.DateTime(), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_audit_read_projections_id", "audit_read_projections", ["id"], unique=False)
        op.create_index(
            "ix_audit_read_projections_sequence_no",
            "audit_read_projections",
            ["sequence_no"],
            unique=True,
        )
        op.create_index(
            "ix_audit_read_projections_aggregate_type",
            "audit_read_projections",
            ["aggregate_type"],
            unique=False,
        )
        op.create_index(
            "ix_audit_read_projections_aggregate_id",
            "audit_read_projections",
            ["aggregate_id"],
            unique=False,
        )
        op.create_index(
            "ix_audit_read_projections_event_type",
            "audit_read_projections",
            ["event_type"],
            unique=False,
        )
        op.create_index(
            "ix_audit_read_projections_actor_id",
            "audit_read_projections",
            ["actor_id"],
            unique=False,
        )
        op.create_index(
            "ix_audit_read_projections_severity",
            "audit_read_projections",
            ["severity"],
            unique=False,
        )
        op.create_index(
            "ix_audit_read_projections_occurred_at",
            "audit_read_projections",
            ["occurred_at"],
            unique=False,
        )
        op.create_index(
            "ix_audit_proj_agg_occurred",
            "audit_read_projections",
            ["aggregate_type", "aggregate_id", "occurred_at"],
            unique=False,
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if inspector.has_table("audit_read_projections"):
        for index_name in (
            "ix_audit_proj_agg_occurred",
            "ix_audit_read_projections_occurred_at",
            "ix_audit_read_projections_severity",
            "ix_audit_read_projections_actor_id",
            "ix_audit_read_projections_event_type",
            "ix_audit_read_projections_aggregate_id",
            "ix_audit_read_projections_aggregate_type",
            "ix_audit_read_projections_sequence_no",
            "ix_audit_read_projections_id",
        ):
            op.drop_index(index_name, table_name="audit_read_projections")
        op.drop_table("audit_read_projections")

    if inspector.has_table("domain_events"):
        for index_name in (
            "ix_domain_events_type_occurred",
            "ix_domain_events_agg_ver",
            "ix_domain_events_event_hash",
            "ix_domain_events_idempotency_key",
            "ix_domain_events_correlation_id",
            "ix_domain_events_actor_id",
            "ix_domain_events_event_type",
            "ix_domain_events_aggregate_id",
            "ix_domain_events_aggregate_type",
            "ix_domain_events_sequence_no",
            "ix_domain_events_id",
        ):
            op.drop_index(index_name, table_name="domain_events")
        op.drop_table("domain_events")
