"""add_missing_columns_from_startup_alters — superseded by baseline

Revision ID: a1f2c3d4e5b6
Revises: 6b73eae4e560
Create Date: 2026-09-13 01:10:00.000000

Originally added columns that were added via ad-hoc ALTER TABLE statements
in database.py on every startup. Those columns are now part of the baseline
migration (6b73eae4e560), so this migration is a no-op for databases created
after the baseline was expanded.

For databases that existed before the baseline rewrite (i.e. pre-Phase-4
SQLite dev databases), this migration would attempt to re-add already-present
columns — which batch_alter_table handles gracefully by skipping existing ones.
Such legacy databases should be migrated with:
    alembic downgrade base && alembic upgrade head
to start fresh, or keep running this no-op stamp.
"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = "a1f2c3d4e5b6"
down_revision: Union[str, Sequence[str], None] = "6b73eae4e560"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """No-op: columns are now created in the initial_schema_baseline migration."""
    pass


def downgrade() -> None:
    """No-op: columns are managed by the baseline migration."""
    pass
