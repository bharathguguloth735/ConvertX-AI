"""add_file_hash_and_dedup_index

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-11-01

Adds file_hash column to files table for SHA-256 deduplication and index on (user_id, file_hash).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "5e42cdef8e11"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("files"):
        return
    cols = {c["name"] for c in inspector.get_columns("files")}
    if "file_hash" not in cols:
        op.add_column("files", sa.Column("file_hash", sa.String(length=64), nullable=True))

    indexes = {i["name"] for i in inspector.get_indexes("files")}
    if "ix_files_file_hash" not in indexes:
        op.create_index("ix_files_file_hash", "files", ["file_hash"], unique=False)
    if "ix_files_user_hash" not in indexes:
        op.create_index("ix_files_user_hash", "files", ["user_id", "file_hash"], unique=False)


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("files"):
        return
    indexes = {i["name"] for i in inspector.get_indexes("files")}
    if "ix_files_user_hash" in indexes:
        op.drop_index("ix_files_user_hash", table_name="files")
    if "ix_files_file_hash" in indexes:
        op.drop_index("ix_files_file_hash", table_name="files")
    cols = {c["name"] for c in inspector.get_columns("files")}
    if "file_hash" in cols:
        op.drop_column("files", "file_hash")
