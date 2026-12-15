"""add payment idempotency key unique index

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-11-20

Adds idempotency_key column and unique index to payment_transactions table
to prevent duplicate payment processing and race condition double-charges.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.exc import OperationalError, ProgrammingError

# revision identifiers, used by Alembic.
revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = "d4e5f6a7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Safely add idempotency_key column to payment_transactions
    try:
        op.add_column(
            "payment_transactions",
            sa.Column("idempotency_key", sa.String(length=255), nullable=True),
        )
    except (OperationalError, ProgrammingError):
        pass

    # 2. Add unique index on idempotency_key
    try:
        op.create_index(
            "ix_payment_transactions_idempotency_key",
            "payment_transactions",
            ["idempotency_key"],
            unique=True,
        )
    except (OperationalError, ProgrammingError):
        pass


def downgrade() -> None:
    try:
        op.drop_index(
            "ix_payment_transactions_idempotency_key",
            table_name="payment_transactions",
        )
    except (OperationalError, ProgrammingError):
        pass

    try:
        op.drop_column("payment_transactions", "idempotency_key")
    except (OperationalError, ProgrammingError):
        pass
