import uuid
from datetime import datetime, timezone

import pytest
from app.models.core import PaymentTransaction


@pytest.mark.asyncio
async def test_tax_breakdown_gst_and_vat(mock_user, sync_db, auth_headers, async_client):
    suffix = uuid.uuid4().hex[:8]
    order_inr = f"ORD_TAX_INR_{suffix}"
    txn_id_inr = f"TXN_TAX_INR_{suffix}"
    order_eur = f"ORD_TAX_EUR_{suffix}"
    txn_id_eur = f"TXN_TAX_EUR_{suffix}"

    # 1. INR Transaction (GST 18%)
    txn_inr = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        order_id=order_inr,
        transaction_id=txn_id_inr,
        amount=1180.0,
        currency="INR",
        plan="pro",
        payment_method="razorpay",
        payment_status="success",
        tax_amount=180.0,
        billing_name="Tax Tester",
        billing_email=mock_user.email,
        created_at=datetime.now(timezone.utc),
    )
    sync_db.add(txn_inr)

    # 2. EUR Transaction (VAT 20%)
    txn_eur = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        order_id=order_eur,
        transaction_id=txn_id_eur,
        amount=120.0,
        currency="EUR",
        plan="business",
        payment_method="stripe",
        payment_status="success",
        tax_amount=20.0,
        billing_name="EU Tester",
        billing_email=mock_user.email,
        created_at=datetime.now(timezone.utc),
    )
    sync_db.add(txn_eur)
    sync_db.commit()

    # Check INR invoice
    res_inr = await async_client.get(f"/api/payments/invoice/{txn_id_inr}", headers=auth_headers)
    assert res_inr.status_code == 200
    data_inr = res_inr.json()
    assert data_inr["item"]["currency"] == "INR"
    assert data_inr["item"]["tax_type"] == "GST"
    assert data_inr["item"]["tax_rate"] == "18% GST"
    assert data_inr["item"]["subtotal"] == 1000.0
    assert data_inr["item"]["tax_amount"] == 180.0
    assert data_inr["item"]["grand_total"] == 1180.0

    # Check EUR invoice
    res_eur = await async_client.get(f"/api/payments/invoice/{txn_id_eur}", headers=auth_headers)
    assert res_eur.status_code == 200
    data_eur = res_eur.json()
    assert data_eur["item"]["currency"] == "EUR"
    assert data_eur["item"]["tax_type"] == "VAT"
    assert data_eur["item"]["tax_rate"] == "20% VAT"
    assert data_eur["item"]["subtotal"] == 100.0
    assert data_eur["item"]["tax_amount"] == 20.0
    assert data_eur["item"]["grand_total"] == 120.0
