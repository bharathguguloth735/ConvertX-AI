"""
Unit and integration tests for Payment Idempotency Key unique index and SlowAPI Rate Limiting.
"""

import uuid
from datetime import datetime, timezone

import pytest
from app.main import app
from app.models.core import PaymentTransaction, SubscriptionPlan, User, UserRole
from app.security.auth import hash_password
from app.security.rate_limiter import SLOWAPI_AVAILABLE, limiter
from sqlalchemy.exc import IntegrityError


def test_payment_idempotency_key_uniqueness(sync_db):
    """Verify that idempotency_key is enforced with a unique constraint on payment_transactions."""
    uid = uuid.uuid4().hex[:10]
    user = User(
        id=f"usr_{uid}",
        email=f"usr_{uid}@example.com",
        username=f"user_{uid}",
        hashed_password=hash_password("StrongPassword123!"),
        full_name="Idempotency Test User",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.PRO.value,
        is_active=True,
        conversions_used=0,
        ai_requests_used=0,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    sync_db.add(user)
    sync_db.commit()

    shared_idempotency_key = f"idemp_test_key_{uuid.uuid4().hex}"

    # First transaction with idempotency key
    txn1 = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user.id,
        order_id=f"order_{uuid.uuid4().hex[:8]}",
        transaction_id=f"txn_{uuid.uuid4().hex[:8]}",
        idempotency_key=shared_idempotency_key,
        plan="pro",
        amount=499.0,
        currency="INR",
        payment_method="upi",
        payment_status="success",
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    sync_db.add(txn1)
    sync_db.commit()

    # Second transaction attempting to reuse the exact same idempotency key
    txn2 = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user.id,
        order_id=f"order_{uuid.uuid4().hex[:8]}",
        transaction_id=f"txn_{uuid.uuid4().hex[:8]}",
        idempotency_key=shared_idempotency_key,
        plan="pro",
        amount=499.0,
        currency="INR",
        payment_method="upi",
        payment_status="success",
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    sync_db.add(txn2)

    with pytest.raises(IntegrityError):
        sync_db.commit()

    sync_db.rollback()


def test_slowapi_limiter_registered_on_fastapi_app():
    """Verify that slowapi is installed and registered on app.state.limiter."""
    if SLOWAPI_AVAILABLE:
        assert hasattr(app.state, "limiter"), "app.state must have limiter attached"
        assert app.state.limiter is not None, "SlowAPI limiter instance must be initialized"
        assert limiter is not None
        # Check limiter has key_func and storage
        assert callable(limiter._key_func)
        assert limiter._storage is not None
    else:
        assert not hasattr(app.state, "limiter") or app.state.limiter is None
