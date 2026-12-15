"""composite_indexes

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-09-16

Phase 5 database optimization migration.
Adds composite indexes on frequently queried combinations:
  - jobs(user_id, status)
  - files(user_id, created_at)
  - tool_usages(tool_type, created_at)
  - audit_logs(created_at)
  - sessions(user_id, expires_at)
  - support_tickets(status, created_at)
"""

from typing import Sequence, Union

from alembic import op
from sqlalchemy.exc import OperationalError, ProgrammingError

# revision identifiers, used by Alembic.
revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


INDEXES = [
    ("ix_jobs_user_status", "jobs", ["user_id", "status"]),
    ("ix_files_user_created", "files", ["user_id", "created_at"]),
    ("ix_tool_usages_type_created", "tool_usages", ["tool_type", "created_at"]),
    ("ix_audit_logs_created", "audit_logs", ["created_at"]),
    ("ix_sessions_user_expires", "sessions", ["user_id", "expires_at"]),
    ("ix_support_tickets_status_created", "support_tickets", ["status", "created_at"]),
]


def upgrade() -> None:
    for index_name, table_name, columns in INDEXES:
        try:
            op.create_index(index_name, table_name, columns, unique=False)
        except (OperationalError, ProgrammingError, Exception) as exc:
            msg = str(exc).lower()
            if "already exists" in msg or "duplicate" in msg:
                pass
            else:
                raise


def downgrade() -> None:
    for index_name, table_name, _ in reversed(INDEXES):
        try:
            op.drop_index(index_name, table_name=table_name)
        except (OperationalError, ProgrammingError, Exception) as exc:
            msg = str(exc).lower()
            if "does not exist" in msg or "no such index" in msg:
                pass
            else:
                raise
