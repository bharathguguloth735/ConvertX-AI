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

# revision identifiers, used by Alembic.
revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = "d4e5f6a7b8c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("payment_transactions"):
        return
    cols = {c["name"] for c in inspector.get_columns("payment_transactions")}
    if "idempotency_key" not in cols:
        op.add_column(
            "payment_transactions",
            sa.Column("idempotency_key", sa.String(length=255), nullable=True),
        )
    indexes = {i["name"] for i in inspector.get_indexes("payment_transactions")}
    if "ix_payment_transactions_idempotency_key" not in indexes:
        op.create_index(
            "ix_payment_transactions_idempotency_key",
            "payment_transactions",
            ["idempotency_key"],
            unique=True,
        )


def downgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if not inspector.has_table("payment_transactions"):
        return
    indexes = {i["name"] for i in inspector.get_indexes("payment_transactions")}
    if "ix_payment_transactions_idempotency_key" in indexes:
        op.drop_index("ix_payment_transactions_idempotency_key", table_name="payment_transactions")
    cols = {c["name"] for c in inspector.get_columns("payment_transactions")}
    if "idempotency_key" in cols:
        op.drop_column("payment_transactions", "idempotency_key")
