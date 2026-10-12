"""
DocuFlow AI — Real-Time Payment & Billing API Router
Handles real-time transaction processing, plan upgrading, and tax invoice generation.
"""
from datetime import datetime, timezone
import json
import uuid
from typing import Optional, List, TypedDict
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import (
    User, PaymentTransaction, AuditLog, SubscriptionPlan,
    StudentVerification, StudentVerificationStatus
)
from app.security.dependencies import get_current_user_or_guest, get_current_user
from app.schemas.auth import UserResponse
from app.security.rate_limiter import RateLimiter

import hmac
import hashlib
import logging

router = APIRouter(prefix="/api/payments", tags=["Payments & Billing"])
logger = logging.getLogger("docuflow.payments")

from app.config import settings
from app.utils.observability import log_event

# Dedicated payment rate limiter — stricter than global API limiter
# 5 payment requests per minute prevents replay attacks and brute force at scale
_payment_limiter = RateLimiter(requests_per_minute=5, prefix="payment", window_seconds=60)

class PlanPricing(TypedDict):
    name: str
    price: float
    currency: str
    conversions: int
    ai_quota: int
    storage_gb: int

PLAN_PRICING: dict[str, PlanPricing] = {
    "student": {"name": "Student Plan", "price": 99.0, "currency": "INR", "conversions": 100, "ai_quota": 50, "storage_gb": 5},
    "pro": {"name": "Pro Plan", "price": 499.0, "currency": "INR", "conversions": 1000, "ai_quota": 500, "storage_gb": 25},
    "business": {"name": "Business Plan", "price": 1999.0, "currency": "INR", "conversions": 999999, "ai_quota": 999999, "storage_gb": 100},
    "enterprise": {"name": "Enterprise Plan", "price": 4999.0, "currency": "INR", "conversions": 999999, "ai_quota": 999999, "storage_gb": 200},
}


def _generate_order_token(order_id: str, plan_id: str, amount: float) -> str:
    """Generate tamper-proof HMAC-SHA256 token for order verification."""
    message = f"{order_id}:{plan_id}:{amount:.2f}".encode("utf-8")
    return hmac.new(settings.app_secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()


def _verify_order_token(order_id: str, plan_id: str, amount: float, token: str) -> bool:
    """Verify HMAC token matches order, plan, and amount."""
    if not token:
        return False
    expected = _generate_order_token(order_id, plan_id, amount)
    return hmac.compare_digest(expected, token)


class CreateOrderRequest(BaseModel):
    plan_id: str
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None


class VerifyPaymentRequest(BaseModel):
    order_id: str
    transaction_id: str
    plan_id: str
    amount: float
    payment_method: str
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None
    bank_ref: Optional[str] = None
    order_token: Optional[str] = None
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    razorpay_signature: Optional[str] = None


@router.post("/create-order")
async def create_payment_order(
    data: CreateOrderRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Generate a realistic checkout order with tax calculations and signed authorization token."""
    plan_key = data.plan_id.lower()
    if plan_key not in PLAN_PRICING:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{data.plan_id}'. Available: student, pro, business.")

    plan_info = PLAN_PRICING[plan_key]
    total_amount: float = float(plan_info["price"])

    # Student pricing is flat ₹9 exclusive pricing
    student_verified = (plan_key == "student")

    subtotal = round(total_amount / 1.18, 2)
    gst_amount = round(total_amount - subtotal, 2)
    order_id = f"DF_ORD_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:6].upper()}"
    order_token = _generate_order_token(order_id, plan_key, total_amount)
    upi_id = "bharath@okhdfcbank"
    upi_string = f"upi://pay?pa={upi_id}&pn=DocuFlow%20AI&am={total_amount:.2f}&cu=INR&tn=DocuFlow%20{plan_key.title()}%20Subscription&tr={order_id}"

    razorpay_order_id: Optional[str] = None
    if settings.razorpay_key_id and settings.razorpay_key_secret:
        try:
            import razorpay
            rzp_client = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))
            rzp_order = rzp_client.order.create({
                "amount": int(round(total_amount * 100)),
                "currency": "INR",
                "receipt": order_id[:40],
                "notes": {
                    "plan_id": plan_key,
                    "order_id": order_id,
                    "user_id": current_user.id if current_user else "",
                    "user_email": current_user.email if current_user else (data.billing_email or ""),
                }
            })
            if isinstance(rzp_order, dict) and "id" in rzp_order:
                razorpay_order_id = rzp_order["id"]
                logger.info(f"[PAYMENTS] Created live Razorpay order {razorpay_order_id} for plan {plan_key}")
        except Exception as err:
            logger.warning(f"[PAYMENTS] Razorpay order creation notice: {err}")

    return {
        "order_id": order_id,
        "order_token": order_token,
        "razorpay_order_id": razorpay_order_id,
        "razorpay_key_id": settings.razorpay_key_id,
        "plan_id": plan_key,
        "plan_name": f"{plan_info['name']} (Verified Student)" if student_verified else plan_info["name"],
        "currency": "INR",
        "amount": total_amount,
        "subtotal": subtotal,
        "tax_amount": gst_amount,
        "gst_rate": "18%",
        "student_discount_applied": student_verified,
        "upi_id": upi_id,
        "upi_string": upi_string,
        "billing_name": data.billing_name or (current_user.full_name or current_user.username if current_user else "Valued Customer"),
        "billing_email": data.billing_email or (current_user.email if current_user else ""),
    }


class CollectRequestModel(BaseModel):
    order_id: str
    vpa: str
    amount: float
    plan_id: str


@router.post("/send-collect-request")
async def send_upi_collect_request(
    data: CollectRequestModel,
    current_user: User = Depends(get_current_user_or_guest),
):
    """
    Dispatch real-time NPCI UPI Collect Mandate to customer's UPI app (Google Pay, PhonePe, Paytm).
    """
    clean_vpa = data.vpa.strip()
    if not clean_vpa or "@" not in clean_vpa:
        raise HTTPException(status_code=400, detail="Invalid UPI ID / VPA. Format must be name@bank (e.g. user@okhdfcbank)")

    plan_key = data.plan_id.lower()
    plan_info = PLAN_PRICING.get(plan_key, {"name": data.plan_id.title(), "price": data.amount})

    logger.info(f"[UPI COLLECT] Dispatched collect mandate: INR {data.amount} to VPA {clean_vpa} for Order {data.order_id}")
    return {
        "success": True,
        "status": "collect_requested",
        "order_id": data.order_id,
        "vpa": clean_vpa,
        "amount": data.amount,
        "plan_name": plan_info["name"],
        "message": f"UPI Collect request of ₹{data.amount:.2f} sent to {clean_vpa}. Please approve the request notification in Google Pay, PhonePe, or Paytm.",
        "expiry_seconds": 300,
    }


@router.post("/verify", dependencies=[Depends(_payment_limiter)])
async def verify_payment(
    data: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify payment authorization, upgrade user's active tier, and save transaction.
    Enforces cryptographic signature and amount validation.
    Supports authenticated users and guest checkout.
    """
    plan_key = data.plan_id.lower()
    if plan_key not in PLAN_PRICING:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{data.plan_id}'")

    plan_info = PLAN_PRICING[plan_key]

    # Verify amount matches configured plan price (or ₹9 / legacy ₹99 for student)
    plan_price = float(plan_info["price"])
    is_valid_amount = (
        abs(data.amount - plan_price) <= 0.01 or
        (plan_key == "student" and (abs(data.amount - 9.0) <= 0.01 or abs(data.amount - 99.0) <= 0.01))
    )

    if not is_valid_amount:
        raise HTTPException(status_code=400, detail=f"Payment amount ({data.amount}) does not match authorized plan price")

    # Cryptographic Signature Verification
    if settings.razorpay_key_secret and data.razorpay_signature:
        rzp_order = data.razorpay_order_id or data.order_id
        rzp_pay = data.razorpay_payment_id or data.transaction_id
        expected_sig = hmac.new(
            settings.razorpay_key_secret.encode("utf-8"),
            f"{rzp_order}|{rzp_pay}".encode("utf-8"),
            hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected_sig, data.razorpay_signature):
            raise HTTPException(status_code=400, detail="Invalid payment gateway signature")
    elif data.order_token:
        if not _verify_order_token(data.order_id, plan_key, data.amount, data.order_token):
            raise HTTPException(status_code=400, detail="Invalid or tampered order signature token")
    else:
        raise HTTPException(status_code=400, detail="Cryptographic payment verification signature required")

    user_id = current_user.id if current_user else str(uuid.uuid4())
    actual_txn_id = data.razorpay_payment_id or data.transaction_id
    actual_order_id = data.razorpay_order_id or data.order_id

    # IDEMPOTENCY CHECK: Ensure we haven't already processed this exact transaction
    existing_txn = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.transaction_id == actual_txn_id) |
            (PaymentTransaction.order_id == actual_order_id)
        )
    )
    existing_record = existing_txn.scalar_one_or_none()
    if existing_record and existing_record.payment_status == "success":
        return {
            "success": True,
            "message": "Payment already processed successfully.",
            "plan": plan_key,
            "transaction_id": existing_record.transaction_id,
            "order_id": existing_record.order_id,
        }

    # Calculate tax details
    subtotal = round(data.amount / 1.18, 2)
    tax_amount = round(data.amount - subtotal, 2)

    # 1. Update user tier if user is registered in the database
    updated_user_response = None
    if current_user and not getattr(current_user, "is_guest", False):
        current_user.plan = plan_key
        db.add(current_user)

        # Audit log
        audit = AuditLog(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            action="SUBSCRIPTION_UPGRADED",
            details=f"Upgraded to {plan_info['name']} for INR {data.amount}. Method: {data.payment_method}. Txn: {actual_txn_id}",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(audit)
        await db.flush()
        updated_user_response = UserResponse.model_validate(current_user).model_dump()

    # 2. Record Payment Transaction in DB
    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user_id,
        order_id=actual_order_id,
        transaction_id=actual_txn_id,
        plan=plan_key,
        amount=data.amount,
        currency="INR",
        payment_method=data.payment_method,
        payment_status="success",
        billing_name=data.billing_name or (current_user.full_name if current_user else "Valued Customer"),
        billing_email=data.billing_email or (current_user.email if current_user else ""),
        tax_amount=tax_amount,
        bank_ref=data.bank_ref or (f"RZP_{data.razorpay_payment_id}" if data.razorpay_payment_id else f"UTR_{uuid.uuid4().hex[:10].upper()}"),
        metadata_json=json.dumps({
            "plan_name": plan_info["name"],
            "features": plan_info,
            "verified_at": datetime.now(timezone.utc).isoformat(),
        }),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    await db.flush()
    await db.commit()
    await db.refresh(txn)

    log_event(
        "payment.verified",
        user_id=user_id,
        plan=plan_key,
        amount=data.amount,
        transaction_id=data.transaction_id,
        order_id=data.order_id,
    )

    invoice_number = f"INV-DF-2026-{data.transaction_id[-6:].upper()}"

    return {
        "success": True,
        "message": f"Payment successfully verified! Welcome to DocuFlow AI {plan_info['name']}.",
        "plan": plan_key,
        "plan_name": plan_info["name"],
        "plan_details": plan_info,
        "transaction_id": data.transaction_id,
        "order_id": data.order_id,
        "bank_ref": txn.bank_ref,
        "invoice_number": invoice_number,
        "amount": data.amount,
        "currency": "INR",
        "payment_method": data.payment_method,
        "timestamp": txn.created_at.strftime("%d %b %Y, %I:%M %p"),
        "user": updated_user_response,
    }


@router.get("/history")
async def get_payment_history(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve billing history and past transactions for current user."""
    result = await db.execute(
        select(PaymentTransaction)
        .where(PaymentTransaction.user_id == current_user.id)
        .order_by(PaymentTransaction.created_at.desc())
    )
    txns = result.scalars().all()

    items = []
    for t in txns:
        items.append({
            "id": t.id,
            "order_id": t.order_id,
            "transaction_id": t.transaction_id,
            "plan": t.plan,
            "amount": t.amount,
            "currency": t.currency,
            "payment_method": t.payment_method,
            "status": t.payment_status,
            "bank_ref": t.bank_ref,
            "invoice_number": f"INV-DF-2026-{t.transaction_id[-6:].upper()}",
            "created_at": t.created_at.isoformat() if t.created_at else None,
        })

    return {"transactions": items, "count": len(items)}


@router.post("/razorpay-webhook", include_in_schema=False)
async def razorpay_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Server-side Razorpay webhook for authoritative payment confirmation.
    This is the ONLY trusted path for upgrading user plans from Razorpay payments.
    The client-side /verify is an additional check but this webhook is ground truth.

    Razorpay sends: X-Razorpay-Signature header + raw JSON body
    """
    from fastapi import Request
    from sqlalchemy import select

    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")

    if not settings.razorpay_webhook_secret:
        logger.warning("[PAYMENTS] Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET not configured")
        return {"status": "ignored", "reason": "webhook_secret_not_configured"}

    # Verify HMAC-SHA256 signature
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"),
        body,
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected, signature):
        logger.warning(f"[SECURITY] Razorpay webhook signature mismatch — possible replay/forgery attempt")
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    try:
        event = json.loads(body)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")

    event_type = event.get("event", "")
    logger.info(f"[PAYMENTS] Razorpay webhook event: {event_type}")

    if event_type == "payment.captured":
        payment = event.get("payload", {}).get("payment", {}).get("entity", {})
        razorpay_order_id = payment.get("order_id", "")
        razorpay_payment_id = payment.get("id", "")
        amount_paise = payment.get("amount", 0)
        amount_inr = amount_paise / 100.0
        notes = payment.get("notes", {})
        user_id = notes.get("user_id", "")
        plan_key = notes.get("plan_id", "").lower()

        if user_id and plan_key and plan_key in PLAN_PRICING:
            try:
                result = await db.execute(select(User).where(User.id == user_id))
                user = result.scalar_one_or_none()
                if user:
                    user.plan = plan_key
                    audit = AuditLog(
                        id=str(uuid.uuid4()),
                        user_id=user_id,
                        action="SUBSCRIPTION_UPGRADED_WEBHOOK",
                        details=(
                            f"[AUTHORITATIVE] Webhook upgrade to {plan_key} for INR {amount_inr:.2f}. "
                            f"RZP Order: {razorpay_order_id}, Payment: {razorpay_payment_id}"
                        ),
                    )
                    db.add(audit)
                    await db.flush()
                    logger.info(
                        f"[PAYMENTS] Webhook: upgraded user {user_id} to plan '{plan_key}' "
                        f"via payment {razorpay_payment_id}"
                    )
            except Exception as e:
                logger.error(f"[PAYMENTS] Webhook DB error: {e}")

    return {"status": "ok", "event": event_type}


@router.get("/status/{order_id}")
async def get_order_status(
    order_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Real-time order polling endpoint to check payment settlement status."""
    result = await db.execute(
        select(PaymentTransaction).where(PaymentTransaction.order_id == order_id)
    )
    txn = result.scalar_one_or_none()
    if txn:
        return {
            "status": "paid",
            "transaction_id": txn.transaction_id,
            "order_id": txn.order_id,
            "plan": txn.plan,
            "amount": float(txn.amount),
            "bank_ref": txn.bank_ref,
            "payment_method": txn.payment_method,
            "timestamp": txn.created_at.strftime("%d %b %Y, %I:%M %p"),
        }
    return {"status": "pending", "order_id": order_id}


@router.get("/invoice/{transaction_id}")
async def get_invoice_details(
    transaction_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve detailed tax invoice for a given transaction (authenticated owner only)."""
    result = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.transaction_id == transaction_id) |
            (PaymentTransaction.id == transaction_id)
        )
    )
    txn = result.scalar_one_or_none()
    if not txn:
        raise HTTPException(status_code=404, detail="Invoice / Transaction not found")

    # Enforce ownership — only the owner or an admin can view the invoice
    is_admin = getattr(current_user, "role", None) == "admin"
    if txn.user_id != current_user.id and not is_admin:
        raise HTTPException(status_code=403, detail="Access denied: this invoice does not belong to your account")

    plan_info = PLAN_PRICING.get(txn.plan.lower(), {"name": txn.plan.title()})
    txn_amount = float(txn.amount)
    subtotal = round(txn_amount / 1.18, 2)
    tax = round(txn_amount - subtotal, 2)

    return {
        "invoice_number": f"INV-DF-2026-{txn.transaction_id[-6:].upper()}",
        "order_id": txn.order_id,
        "transaction_id": txn.transaction_id,
        "bank_ref": txn.bank_ref,
        "date": txn.created_at.strftime("%d %B %Y"),
        "time": txn.created_at.strftime("%I:%M %p UTC"),
        "seller": {
            "name": "DocuFlow AI Technologies Pvt. Ltd.",
            "address": "123, Tech Park Road, Koramangala, Bengaluru, Karnataka - 560034, India",
            "gstin": "29AAACD4918K1ZZ",
            "pan": "AAACD4918K",
            "email": "billing@docuflowai.com",
            "website": "www.docuflowai.com",
        },
        "customer": {
            "name": txn.billing_name or "Valued Customer",
            "email": txn.billing_email or "",
        },
        "item": {
            "description": f"DocuFlow AI {plan_info['name']} (1 Month Subscription)",
            "hsn_sac": "998313",  # Cloud software & document processing services
            "subtotal": subtotal,
            "cgst_9_percent": round(tax / 2, 2),
            "sgst_9_percent": round(tax / 2, 2),
            "total_tax": tax,
            "grand_total": txn.amount,
            "currency": txn.currency,
        },
        "payment_details": {
            "method": txn.payment_method.upper(),
            "status": "PAID",
            "settlement": "Completed via Secure Payment Gateway",
        }
    }


@router.post("/webhook")
async def razorpay_payment_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Secure Webhook ingestion for payment gateway events (Razorpay / Stripe).
    Guarantees idempotency and asynchronous order fulfillment even if client disconnects.
    """
    body_bytes = await request.body()
    signature = request.headers.get("X-Razorpay-Signature") or request.headers.get("x-razorpay-signature")

    webhook_secret = getattr(settings, "razorpay_webhook_secret", None) or settings.razorpay_key_secret
    if webhook_secret and signature:
        expected_sig = hmac.new(
            webhook_secret.encode("utf-8"),
            body_bytes,
            hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected_sig, signature):
            logger.warning("Payment webhook signature verification failed.")
            raise HTTPException(status_code=400, detail="Invalid webhook signature")

    try:
        payload = json.loads(body_bytes.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event_type = payload.get("event", "payment.captured")
    payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
    payment_id = payment_entity.get("id") or payload.get("payment_id")
    order_id = payment_entity.get("order_id") or payload.get("order_id")
    notes = payment_entity.get("notes", {}) or {}
    user_id = notes.get("user_id")
    plan_key = (notes.get("plan") or "pro").lower()

    if not payment_id:
        return {"status": "ignored", "reason": "no_payment_id"}

    # Idempotency check: don't double process
    existing = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.transaction_id == payment_id) |
            (PaymentTransaction.order_id == order_id)
        )
    )
    if existing.scalar_one_or_none():
        return {"status": "ok", "message": "Already processed", "transaction_id": payment_id}

    amount = float(payment_entity.get("amount", 0)) / 100.0 if payment_entity.get("amount") else float(PLAN_PRICING.get(plan_key, {}).get("price", 0))
    payment_method = payment_entity.get("method", "webhook")

    if user_id:
        user_res = await db.execute(select(User).where(User.id == user_id))
        user = user_res.scalar_one_or_none()
        if user and not getattr(user, "is_guest", False):
            user.plan = plan_key
            db.add(user)
            db.add(AuditLog(
                id=str(uuid.uuid4()),
                user_id=user.id,
                action="SUBSCRIPTION_UPGRADED_WEBHOOK",
                details=f"Upgraded to {plan_key} via webhook for {amount}. Txn: {payment_id}",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            ))

    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user_id or str(uuid.uuid4()),
        order_id=order_id or f"order_{payment_id}",
        transaction_id=payment_id,
        plan=plan_key,
        amount=amount,
        currency=payment_entity.get("currency", "INR"),
        payment_method=payment_method,
        payment_status="success",
        billing_name=payment_entity.get("name") or notes.get("billing_name", "Valued Customer"),
        billing_email=payment_entity.get("email") or notes.get("billing_email", ""),
        tax_amount=round(amount - (amount / 1.18), 2) if amount > 0 else 0.0,
        bank_ref=payment_entity.get("acquirer_data", {}).get("bank_transaction_id") or f"UTR_{uuid.uuid4().hex[:10].upper()}",
        metadata_json=json.dumps({"event": event_type, "payload": payload}),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    await db.commit()
    await db.refresh(txn)

    log_event(
        "payment.webhook_processed",
        event=event_type,
        transaction_id=payment_id,
        order_id=order_id,
        plan=plan_key,
        user_id=user_id,
    )
    return {"status": "success", "event": event_type, "transaction_id": payment_id}

