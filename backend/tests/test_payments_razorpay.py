"""
Comprehensive tests for Razorpay checkout, quota resets, session extension, webhook recovery, and tax invoices.
"""

import hashlib
import hmac
import json
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from app.api.payments import _payment_limiter
from app.config import settings
from app.models.core import PaymentTransaction, Session as UserSession, SubscriptionPlan, User
from app.security.auth import create_access_token, hash_password


@pytest.fixture(autouse=True)
def _reset_payment_rate_limiter():
    """Keep shared local payment rate-limiter bucket clean around isolated payment unit tests."""
    _payment_limiter.in_memory_requests.clear()
    yield
    _payment_limiter.in_memory_requests.clear()


@pytest.mark.asyncio
async def test_payment_endpoints_reject_unauthenticated_and_guest_users(sync_db, async_client):
    """Unauthenticated and throwaway guest tokens must receive 401 so they cannot upgrade disposable rows."""
    res_unauth = await async_client.post(
        "/api/payments/create-order",
        json={"plan_id": "pro", "billing_name": "Guest", "billing_email": "g@example.com"},
    )
    assert res_unauth.status_code == 401

    guest_id = f"guest_{uuid.uuid4().hex[:10]}"
    guest = User(
        id=guest_id,
        email=f"{guest_id}@guest.convertxai.ai",
        username=guest_id,
        hashed_password=hash_password("GuestPass123!"),
        role="user",
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
    )
    sync_db.add(guest)
    sync_db.commit()

    guest_tok = create_access_token({"sub": guest.id, "email": guest.email, "role": "user"})
    res_guest = await async_client.post(
        "/api/payments/create-order",
        headers={"Authorization": f"Bearer {guest_tok}"},
        json={"plan_id": "pro"},
    )
    assert res_guest.status_code == 401

    res_verify_unauth = await async_client.post(
        "/api/payments/verify",
        json={
            "order_id": "order_unauth",
            "transaction_id": "pay_unauth",
            "plan_id": "pro",
            "amount": 499.0,
            "payment_method": "Razorpay",
        },
    )
    assert res_verify_unauth.status_code == 401


@pytest.mark.asyncio
async def test_create_order_includes_enterprise_and_reports_razorpay_error(
    monkeypatch, mock_user, auth_headers, async_client
):
    """Invalid plan error lists enterprise, and Razorpay SDK errors surface in razorpay_order_error."""
    bad_plan = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "ultra"},
    )
    assert bad_plan.status_code == 400
    assert "enterprise" in bad_plan.json()["detail"].lower()

    class FailingRazorpayClient:
        def __init__(self, auth):
            self.order = SimpleNamespace(create=lambda _payload: (_ for _ in ()).throw(RuntimeError("Gateway down")))

    import razorpay

    monkeypatch.setattr(razorpay, "Client", FailingRazorpayClient)
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_mock_key")
    monkeypatch.setattr(settings, "razorpay_key_secret", "rzp_test_mock_secret")

    res = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "enterprise", "billing_name": "Org Lead", "billing_email": mock_user.email},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["amount"] == 4999.0
    assert payload["razorpay_order_id"] is None
    assert "Gateway down" in (payload["razorpay_order_error"] or "")


@pytest.mark.asyncio
async def test_verify_payment_resets_quotas_and_extends_active_session(
    monkeypatch, sync_db, mock_user, auth_headers, async_client
):
    """Upgrading via Razorpay resets both AI and conversion quotas and extends active session TTL from 2h to 7d."""
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    mock_user.plan = SubscriptionPlan.FREE.value
    mock_user.conversions_used = 9
    mock_user.ai_requests_used = 17
    sync_db.add(mock_user)

    sess = UserSession(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        refresh_token=f"rt_{uuid.uuid4().hex}",
        expires_at=now_naive + timedelta(hours=2),
    )
    sync_db.add(sess)
    sync_db.commit()

    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_verify_key")
    monkeypatch.setattr(settings, "razorpay_key_secret", "rzp_test_verify_secret")

    class FakeRzpClient:
        def __init__(self, auth):
            self.order = SimpleNamespace(
                create=lambda payload: {
                    "id": "order_rzp_live_123",
                    "amount": payload["amount"],
                    "currency": "INR",
                }
            )

    import razorpay

    monkeypatch.setattr(razorpay, "Client", FakeRzpClient)

    order_res = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "pro", "billing_name": "Pro Upgrader", "billing_email": mock_user.email},
    )
    assert order_res.status_code == 200
    order_data = order_res.json()
    assert order_data["razorpay_order_id"] == "order_rzp_live_123"
    assert order_data["razorpay_order_error"] is None

    pay_id = f"pay_{uuid.uuid4().hex[:12]}"
    rzp_sig = hmac.new(
        b"rzp_test_verify_secret",
        f"order_rzp_live_123|{pay_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    verify_res = await async_client.post(
        "/api/payments/verify",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "order_token": order_data["order_token"],
            "razorpay_order_id": "order_rzp_live_123",
            "razorpay_payment_id": pay_id,
            "razorpay_signature": rzp_sig,
            "transaction_id": pay_id,
            "plan_id": "pro",
            "amount": 499.0,
            "payment_method": "Razorpay",
            "billing_name": "Pro Upgrader",
            "billing_email": mock_user.email,
        },
    )
    assert verify_res.status_code == 200
    v_payload = verify_res.json()
    assert v_payload["success"] is True
    assert v_payload["plan"] == "pro"
    assert v_payload["user"]["plan"] == "pro"
    assert v_payload["user"]["conversions_used"] == 0
    assert v_payload["user"]["ai_requests_used"] == 0

    sync_db.expire_all()
    updated_sess = sync_db.get(UserSession, sess.id)
    assert updated_sess is not None
    assert updated_sess.expires_at is not None
    assert updated_sess.expires_at > now_naive + timedelta(days=6)

    # Idempotent replay returns full receipt & user payload
    replay_res = await async_client.post(
        "/api/payments/verify",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "order_token": order_data["order_token"],
            "razorpay_order_id": "order_rzp_live_123",
            "razorpay_payment_id": pay_id,
            "razorpay_signature": rzp_sig,
            "transaction_id": pay_id,
            "plan_id": "pro",
            "amount": 499.0,
            "payment_method": "Razorpay",
        },
    )
    assert replay_res.status_code == 200
    r_payload = replay_res.json()
    assert r_payload["invoice_number"].startswith("INV-CNTAI-2026-")
    assert r_payload["user"]["plan"] == "pro"


@pytest.mark.asyncio
async def test_razorpay_webhook_uses_key_secret_fallback_and_status_reconciles_mobile_upi(
    monkeypatch, sync_db, mock_user, auth_headers, async_client
):
    """razorpay-webhook falls back to key_secret when webhook_secret is unset, and /status reconciles captured orders."""
    mock_user.plan = SubscriptionPlan.FREE.value
    mock_user.conversions_used = 8
    mock_user.ai_requests_used = 12
    sync_db.add(mock_user)
    sync_db.commit()

    monkeypatch.setattr(settings, "razorpay_webhook_secret", None)
    monkeypatch.setattr(settings, "razorpay_key_id", "rzp_test_k")
    monkeypatch.setattr(settings, "razorpay_key_secret", "rzp_test_fallback_secret")

    # 1. Verify /razorpay-webhook processes signed payment.captured using key_secret fallback
    wh_pay_id = f"pay_wh_{uuid.uuid4().hex[:10]}"
    wh_order_id = f"order_wh_{uuid.uuid4().hex[:10]}"
    wh_body = json.dumps(
        {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": wh_pay_id,
                        "order_id": wh_order_id,
                        "amount": 199900,
                        "currency": "INR",
                        "method": "upi",
                        "email": mock_user.email,
                        "notes": {"user_id": mock_user.id, "plan_id": "business"},
                    }
                }
            },
        }
    ).encode("utf-8")
    wh_sig = hmac.new(b"rzp_test_fallback_secret", wh_body, hashlib.sha256).hexdigest()

    wh_res = await async_client.post(
        "/api/payments/razorpay-webhook",
        content=wh_body,
        headers={"X-Razorpay-Signature": wh_sig, "Content-Type": "application/json"},
    )
    assert wh_res.status_code == 200
    assert wh_res.json()["status"] == "ok"

    sync_db.expire_all()
    refreshed_user = sync_db.get(User, mock_user.id)
    assert refreshed_user.plan == "business"
    assert refreshed_user.conversions_used == 0
    assert refreshed_user.ai_requests_used == 0

    # 2. Verify /status/{order_id} reconciles missed mobile UPI capture directly from Razorpay API
    st_order_id = f"order_mob_{uuid.uuid4().hex[:10]}"
    st_pay_id = f"pay_mob_{uuid.uuid4().hex[:10]}"

    class ReconcileRzpClient:
        def __init__(self, auth):
            self.order = SimpleNamespace(
                payments=lambda oid: {
                    "items": [
                        {
                            "id": st_pay_id,
                            "order_id": oid,
                            "status": "captured",
                            "amount": 499900,
                            "currency": "INR",
                            "method": "upi",
                            "email": mock_user.email,
                            "notes": {"user_id": mock_user.id, "plan_id": "enterprise"},
                            "acquirer_data": {"rrn": "123456789012"},
                        }
                    ]
                }
            )

    import razorpay

    monkeypatch.setattr(razorpay, "Client", ReconcileRzpClient)
    status_res = await async_client.get(f"/api/payments/status/{st_order_id}")
    assert status_res.status_code == 200
    st_data = status_res.json()
    assert st_data["status"] == "paid"
    assert st_data["reconciled"] is True
    assert st_data["transaction_id"] == st_pay_id

    sync_db.expire_all()
    assert sync_db.get(User, mock_user.id).plan == "enterprise"

    # 3. Verify invoice reflects refunded status rather than hardcoding PAID
    ref_txn_id = f"pay_ref_{uuid.uuid4().hex[:10]}"
    ref_txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        order_id=f"order_ref_{uuid.uuid4().hex[:8]}",
        transaction_id=ref_txn_id,
        idempotency_key=f"idemp_ref_{ref_txn_id}",
        plan="pro",
        amount=499.0,
        currency="INR",
        payment_method="Razorpay",
        payment_status="refunded",
        billing_name="Refund User",
        billing_email=mock_user.email,
    )
    sync_db.add(ref_txn)
    sync_db.commit()

    inv_res = await async_client.get(f"/api/payments/invoice/{ref_txn_id}", headers=auth_headers)
    assert inv_res.status_code == 200
    assert inv_res.json()["payment_details"]["status"] == "REFUNDED"
