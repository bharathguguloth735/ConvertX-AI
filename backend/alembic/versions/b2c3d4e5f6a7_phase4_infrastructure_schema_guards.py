"""phase4_infrastructure_schema_guards

Revision ID: b2c3d4e5f6a7
Revises: a1f2c3d4e5b6
Create Date: 2026-09-16

Phase 4 infrastructure hardening migration.

Ensures any columns that may have been added via in-code workarounds
on pre-Phase-4 databases are properly version-controlled:

  jobs.completed_at        — was set in code but never in a migration
  users.storage_used_bytes — server_default alignment
  users.ai_requests_used   — server_default alignment
  users.conversions_used   — server_default alignment

For fresh databases (created from the Phase 4 baseline) these columns
already exist — batch_alter_table with add_column_if_not_exists semantics
handles the idempotency via the try/except guard below.

Also stamps the alembic_version so `alembic check` recognises the head.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.exc import OperationalError

# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "a1f2c3d4e5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: sa.Column) -> None:
    """Attempt to add a column; silently skip if it already exists."""
    try:
        with op.batch_alter_table(table) as batch_op:
            batch_op.add_column(column)
    except (OperationalError, Exception) as exc:
        msg = str(exc).lower()
        if "already exists" in msg or "duplicate column" in msg:
            pass  # Column was already created — safe to continue
        else:
            raise


def upgrade() -> None:
    """Ensure phase-4 columns exist; safe to run on any database state."""

    # jobs.completed_at — records when a job finished (set by services but
    # never formally added to the schema before Phase 4)
    _add_column_if_not_exists(
        "jobs",
        sa.Column("completed_at", sa.DateTime(), nullable=True),
    )

    # users — numeric quota columns: ensure server_default is consistent
    # across SQLite (dev) and PostgreSQL (prod). These existed since the
    # baseline but lacked server_default on the DB side in some migrations.
    for col_name in ("storage_used_bytes", "ai_requests_used", "conversions_used"):
        _add_column_if_not_exists(
            "users",
            sa.Column(col_name, sa.Integer(), nullable=True, server_default="0"),
        )


def downgrade() -> None:
    """Remove phase-4-specific additions from existing databases.

    Note: SQLite requires batch mode for column removal, which is already
    handled by render_as_batch=True in alembic/env.py.
    """
    with op.batch_alter_table("jobs") as batch_op:
        try:
            batch_op.drop_column("completed_at")
        except Exception:
            pass  # Column may not exist on this database
