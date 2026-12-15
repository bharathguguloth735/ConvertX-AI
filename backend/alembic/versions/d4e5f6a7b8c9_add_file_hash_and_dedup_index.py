"""add_file_hash_and_dedup_index

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-11-01

Adds file_hash column to files table for SHA-256 deduplication and index on (user_id, file_hash).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.exc import OperationalError, ProgrammingError

# revision identifiers, used by Alembic.
revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "5e42cdef8e11"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add file_hash column safely (if not already present)
    try:
        op.add_column("files", sa.Column("file_hash", sa.String(length=64), nullable=True))
    except (OperationalError, ProgrammingError):
        pass

    # 2. Add individual index on file_hash
    try:
        op.create_index("ix_files_file_hash", "files", ["file_hash"], unique=False)
    except (OperationalError, ProgrammingError):
        pass

    # 3. Add compound index on (user_id, file_hash)
    try:
        op.create_index("ix_files_user_hash", "files", ["user_id", "file_hash"], unique=False)
    except (OperationalError, ProgrammingError):
        pass


def downgrade() -> None:
    try:
        op.drop_index("ix_files_user_hash", table_name="files")
    except (OperationalError, ProgrammingError):
        pass

    try:
        op.drop_index("ix_files_file_hash", table_name="files")
    except (OperationalError, ProgrammingError):
        pass

    try:
        op.drop_column("files", "file_hash")
    except (OperationalError, ProgrammingError):
        pass
