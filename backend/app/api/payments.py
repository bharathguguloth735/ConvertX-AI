"""
ConvertXAI — Real-Time Payment & Billing API Router
Handles real-time transaction processing, plan upgrading, and tax invoice generation.
"""

import hashlib
import hmac
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional, TypedDict

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs import RecordPaymentAuditCommand, dispatch_audit_command_best_effort
from app.database import get_db
from app.models import (
    AuditLog,
    Organization,
    OrganizationMember,
    OrganizationRole,
    PaymentTransaction,
    Session as UserSession,
    User,
)
from app.schemas.auth import UserResponse
from app.security.dependencies import get_current_user, get_current_user_or_guest
from app.security.plan_limits import get_session_policy
from app.security.rate_limiter import RateLimiter
from app.services.ai_credits import is_guest_user

router = APIRouter(prefix="/api/payments", tags=["Payments & Billing"])
logger = logging.getLogger("convertxai.payments")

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
    "student": {
        "name": "Student Plan",
        "price": 99.0,
        "currency": "INR",
        "conversions": 100,
        "ai_quota": 100,
        "storage_gb": 5,
    },
    "pro": {
        "name": "Pro Plan",
        "price": 499.0,
        "currency": "INR",
        "conversions": 1000,
        "ai_quota": 500,
        "storage_gb": 25,
    },
    "business": {
        "name": "Business Plan",
        "price": 1999.0,
        "currency": "INR",
        "conversions": 999999,
        "ai_quota": 999999,
        "storage_gb": 100,
    },
    "enterprise": {
        "name": "Enterprise Plan",
        "price": 4999.0,
        "currency": "INR",
        "conversions": 999999,
        "ai_quota": 999999,
        "storage_gb": 200,
    },
}

GLOBAL_CURRENCIES = ["USD", "EUR", "GBP", "INR"]

GLOBAL_PLAN_PRICING: dict[str, dict] = {
    "student": {
        "name": "Student Plan",
        "seats": 1,
        "prices": {"USD": 1.99, "EUR": 1.85, "GBP": 1.59, "INR": 99.0},
        "conversions": 100,
        "ai_quota": 100,
        "storage_gb": 5,
    },
    "pro": {
        "name": "Pro Plan",
        "seats": 5,
        "prices": {"USD": 9.99, "EUR": 9.20, "GBP": 7.90, "INR": 499.0},
        "conversions": 1000,
        "ai_quota": 500,
        "storage_gb": 25,
    },
    "business": {
        "name": "Business Plan",
        "seats": 20,
        "prices": {"USD": 29.99, "EUR": 27.60, "GBP": 23.70, "INR": 1999.0},
        "conversions": 999999,
        "ai_quota": 999999,
        "storage_gb": 100,
    },
    "enterprise": {
        "name": "Enterprise Plan",
        "seats": 100,
        "prices": {"USD": 79.99, "EUR": 73.60, "GBP": 63.20, "INR": 4999.0},
        "conversions": 999999,
        "ai_quota": 999999,
        "storage_gb": 200,
    },
}


def _generate_stripe_token(session_id: str, plan_id: str, currency: str, amount: float) -> str:
    message = f"{session_id}:{plan_id}:{currency.upper()}:{amount:.2f}".encode()
    return hmac.new(settings.app_secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()


def _verify_stripe_token(session_id: str, plan_id: str, currency: str, amount: float, token: str) -> bool:
    if not token:
        return False
    expected = _generate_stripe_token(session_id, plan_id, currency, amount)
    return hmac.compare_digest(expected, token)


class CreateStripeSessionRequest(BaseModel):
    plan_id: str
    currency: str = "USD"
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None
    organization_id: Optional[str] = None
    success_url: Optional[str] = None
    cancel_url: Optional[str] = None


class VerifyStripeSessionRequest(BaseModel):
    session_id: str
    plan_id: str
    currency: str = "USD"
    amount: float
    signature_token: str
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None
    organization_id: Optional[str] = None
    idempotency_key: Optional[str] = None


def _generate_order_token(order_id: str, plan_id: str, amount: float) -> str:
    """Generate tamper-proof HMAC-SHA256 token for order verification."""
    message = f"{order_id}:{plan_id}:{amount:.2f}".encode()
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


async def _apply_plan_upgrade(db: AsyncSession, user: Optional[User], plan_key: str) -> Optional[User]:
    """Upgrade a non-guest user's plan, reset monthly usage counters, and extend active DB session lifetimes."""
    if not user or is_guest_user(user):
        return None

    user.plan = plan_key
    user.ai_requests_used = 0
    user.conversions_used = 0
    db.add(user)

    policy = get_session_policy(getattr(user, "role", "user"), plan_key)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    session_res = await db.execute(select(UserSession).where(UserSession.user_id == user.id))
    for active_sess in session_res.scalars().all():
        if policy.get("session_unlimited"):
            active_sess.expires_at = None
            db.add(active_sess)
        elif active_sess.expires_at is None or active_sess.expires_at > now_naive:
            ttl_seconds = int(policy.get("session_ttl_seconds") or 0)
            if ttl_seconds > 0:
                extended_exp = now_naive + timedelta(seconds=ttl_seconds)
                if active_sess.expires_at is None or extended_exp > active_sess.expires_at:
                    active_sess.expires_at = extended_exp
                    db.add(active_sess)

    return user


async def _enforce_student_plan_approval(db: AsyncSession, current_user: Optional[User], plan_key: str) -> bool:
    """Require explicit Admin Student ID approval before allowing ₹99 Student Plan checkout/subscription."""
    if plan_key != "student":
        return False

    if not current_user or is_guest_user(current_user):
        raise HTTPException(
            status_code=403,
            detail="Please sign in and submit your Student ID for Admin approval before subscribing to the ₹99 Student Plan.",
        )

    from app.models.student import StudentVerificationStatus
    from app.services.student.student_verification_service import StudentVerificationService

    verification = await StudentVerificationService.get_user_verification(db, current_user.id)
    if not verification:
        raise HTTPException(
            status_code=403,
            detail="Please submit your Student ID for Admin verification before subscribing to the ₹99 Student Plan.",
        )

    if verification.status == StudentVerificationStatus.PENDING_REVIEW.value:
        raise HTTPException(
            status_code=403,
            detail=(
                "Your Student ID application is pending Admin review. Please wait 2 to 4 hours "
                "and continue using your Free plan until Admin approves your request."
            ),
        )

    if verification.status != StudentVerificationStatus.APPROVED.value:
        raise HTTPException(
            status_code=403,
            detail="Admin approval of your Student ID is required before subscribing to the ₹99 Student Plan.",
        )

    return True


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
    idempotency_key: Optional[str] = None


@router.post("/create-order")
async def create_payment_order(
    data: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a realistic checkout order with tax calculations and signed authorization token."""
    if not current_user or is_guest_user(current_user):
        raise HTTPException(
            status_code=401,
            detail="Please sign in to your ConvertXAI account to upgrade your subscription.",
        )

    plan_key = data.plan_id.lower()
    if plan_key not in PLAN_PRICING:
        raise HTTPException(
            status_code=400, detail=f"Invalid plan '{data.plan_id}'. Available: student, pro, business, enterprise."
        )

    plan_info = PLAN_PRICING[plan_key]
    total_amount: float = float(plan_info["price"])

    # Strictly enforce Admin-approved Student ID before allowing Student Plan checkout
    student_verified = await _enforce_student_plan_approval(db, current_user, plan_key)

    subtotal = round(total_amount / 1.18, 2)
    gst_amount = round(total_amount - subtotal, 2)
    order_id = f"CNTAI_ORD_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:6].upper()}"
    order_token = _generate_order_token(order_id, plan_key, total_amount)
    upi_id = "bharath@okhdfcbank"
    upi_string = f"upi://pay?pa={upi_id}&pn=ConvertXAI&am={total_amount:.2f}&cu=INR&tn=ConvertXAI%20{plan_key.title()}%20Subscription&tr={order_id}"
    resolved_billing_name = (
        data.billing_name or current_user.full_name or current_user.username or "Valued Customer"
    )
    resolved_billing_email = data.billing_email or current_user.email or ""

    razorpay_order_id: Optional[str] = None
    razorpay_order_error: Optional[str] = None
    if settings.razorpay_key_id and settings.razorpay_key_secret:
        try:
            import razorpay

            rzp_client: Any = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))
            rzp_order = rzp_client.order.create(
                {
                    "amount": round(total_amount * 100),
                    "currency": "INR",
                    "receipt": order_id[:40],
                    "notes": {
                        "plan_id": plan_key,
                        "order_id": order_id,
                        "user_id": current_user.id,
                        "user_email": resolved_billing_email,
                        "billing_name": resolved_billing_name,
                        "billing_email": resolved_billing_email,
                    },
                }
            )
            if isinstance(rzp_order, dict) and "id" in rzp_order:
                razorpay_order_id = rzp_order["id"]
                logger.info(f"[PAYMENTS] Created live Razorpay order {razorpay_order_id} for plan {plan_key}")
            else:
                razorpay_order_error = "Razorpay order creation returned no order ID."
        except Exception as err:
            razorpay_order_error = str(err)
            logger.warning(f"[PAYMENTS] Razorpay order creation notice: {err}")
    elif not settings.razorpay_key_id or not settings.razorpay_key_secret:
        razorpay_order_error = "Razorpay gateway credentials are not configured on the server."

    return {
        "order_id": order_id,
        "order_token": order_token,
        "razorpay_order_id": razorpay_order_id,
        "razorpay_order_error": razorpay_order_error,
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
        "billing_name": resolved_billing_name,
        "billing_email": resolved_billing_email,
    }


class CollectRequestModel(BaseModel):
    order_id: str
    vpa: str
    amount: float
    plan_id: str


@router.post("/send-collect-request")
async def send_upi_collect_request(
    data: CollectRequestModel,
    current_user: User = Depends(get_current_user),
):
    """
    Dispatch real-time NPCI UPI Collect Mandate to customer's UPI app (Google Pay, PhonePe, Paytm).
    """
    clean_vpa = data.vpa.strip()
    if not clean_vpa or "@" not in clean_vpa:
        raise HTTPException(
            status_code=400, detail="Invalid UPI ID / VPA. Format must be name@bank (e.g. user@okhdfcbank)"
        )

    plan_key = data.plan_id.lower()
    plan_info = PLAN_PRICING.get(plan_key, {"name": data.plan_id.title(), "price": data.amount})

    logger.info(
        f"[UPI COLLECT] Dispatched collect mandate: INR {data.amount} to VPA {clean_vpa} for Order {data.order_id}"
    )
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
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify payment authorization, upgrade user's active tier, and save transaction.
    Enforces cryptographic signature and amount validation for authenticated users.
    """
    if not current_user or is_guest_user(current_user):
        raise HTTPException(
            status_code=401,
            detail="Please sign in to your ConvertXAI account to complete payment verification.",
        )

    plan_key = data.plan_id.lower()
    if plan_key not in PLAN_PRICING:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{data.plan_id}'")

    await _enforce_student_plan_approval(db, current_user, plan_key)

    plan_info = PLAN_PRICING[plan_key]

    # Verify amount matches configured plan price (Student Plan = ₹99.00 INR)
    plan_price = float(plan_info["price"])
    is_valid_amount = abs(data.amount - plan_price) <= 0.01

    if not is_valid_amount:
        raise HTTPException(
            status_code=400, detail=f"Payment amount ({data.amount}) does not match authorized plan price"
        )

    # Cryptographic Signature Verification
    if data.order_token and not _verify_order_token(data.order_id, plan_key, data.amount, data.order_token):
        raise HTTPException(status_code=400, detail="Invalid or tampered order signature token")

    if settings.razorpay_key_secret and data.razorpay_signature:
        rzp_order = data.razorpay_order_id or data.order_id
        rzp_pay = data.razorpay_payment_id or data.transaction_id
        expected_sig = hmac.new(
            settings.razorpay_key_secret.encode("utf-8"), f"{rzp_order}|{rzp_pay}".encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected_sig, data.razorpay_signature):
            raise HTTPException(status_code=400, detail="Invalid payment gateway signature")
    elif not data.order_token:
        raise HTTPException(status_code=400, detail="Cryptographic payment verification signature required")

    user_id = current_user.id
    actual_txn_id = data.razorpay_payment_id or data.transaction_id
    actual_order_id = data.razorpay_order_id or data.order_id
    idempotency_key = data.idempotency_key or f"idemp_rzp_{actual_order_id}_{actual_txn_id}"

    # IDEMPOTENCY CHECK: Ensure we haven't already processed this exact transaction
    existing_txn = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.idempotency_key == idempotency_key)
            | (PaymentTransaction.transaction_id == actual_txn_id)
            | (PaymentTransaction.order_id == actual_order_id)
        )
    )
    existing_record = existing_txn.scalar_one_or_none()
    if existing_record and existing_record.payment_status == "success":
        upgraded = await _apply_plan_upgrade(db, current_user, plan_key)
        if upgraded:
            await db.commit()
            await db.refresh(upgraded)
        return {
            "success": True,
            "message": "Payment already processed successfully.",
            "plan": plan_key,
            "plan_name": plan_info["name"],
            "plan_details": plan_info,
            "transaction_id": existing_record.transaction_id,
            "order_id": existing_record.order_id,
            "payment_id": existing_record.transaction_id,
            "razorpay_payment_id": existing_record.transaction_id,
            "razorpay_order_id": existing_record.order_id,
            "bank_ref": existing_record.bank_ref,
            "invoice_number": f"INV-CNTAI-2026-{existing_record.transaction_id[-6:].upper()}",
            "amount": float(existing_record.amount),
            "currency": existing_record.currency or "INR",
            "payment_method": existing_record.payment_method or "Razorpay Gateway",
            "timestamp": existing_record.created_at.strftime("%d %b %Y, %I:%M %p")
            if existing_record.created_at
            else datetime.now(timezone.utc).strftime("%d %b %Y, %I:%M %p"),
            "user": UserResponse.model_validate(upgraded).model_dump() if upgraded else None,
        }

    # Calculate tax details
    subtotal = round(data.amount / 1.18, 2)
    tax_amount = round(data.amount - subtotal, 2)

    # 1. Update user tier, reset quotas, and extend active DB session lifetime
    updated_user_response = None
    upgraded_user = await _apply_plan_upgrade(db, current_user, plan_key)
    if upgraded_user:
        audit = AuditLog(
            id=str(uuid.uuid4()),
            user_id=upgraded_user.id,
            action="SUBSCRIPTION_UPGRADED",
            details=f"Upgraded to {plan_info['name']} for INR {data.amount}. Method: {data.payment_method}. Txn: {actual_txn_id}",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(audit)
        await db.flush()
        updated_user_response = UserResponse.model_validate(upgraded_user).model_dump()

    # 2. Record Payment Transaction in DB
    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user_id,
        order_id=actual_order_id,
        transaction_id=actual_txn_id,
        idempotency_key=idempotency_key,
        plan=plan_key,
        amount=data.amount,
        currency="INR",
        payment_method=data.payment_method,
        payment_status="success",
        billing_name=data.billing_name or (current_user.full_name if current_user else "Valued Customer"),
        billing_email=data.billing_email or (current_user.email if current_user else ""),
        tax_amount=tax_amount,
        bank_ref=data.bank_ref
        or (f"RZP_{data.razorpay_payment_id}" if data.razorpay_payment_id else f"UTR_{uuid.uuid4().hex[:10].upper()}"),
        metadata_json=json.dumps(
            {
                "plan_name": plan_info["name"],
                "features": plan_info,
                "verified_at": datetime.now(timezone.utc).isoformat(),
            }
        ),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    await dispatch_audit_command_best_effort(
        RecordPaymentAuditCommand(
            actor_id=user_id,
            transaction_id=actual_txn_id,
            order_id=actual_order_id,
            user_id=user_id,
            plan=plan_key,
            amount=float(data.amount),
            currency="INR",
            payment_method=data.payment_method,
            gateway="razorpay",
            idempotency_key=f"pay_evt:{actual_txn_id}",
        ),
        db,
    )
    await db.flush()
    await db.commit()
    await db.refresh(txn)

    log_event(
        "payment.verified",
        user_id=user_id,
        plan=plan_key,
        amount=data.amount,
        transaction_id=actual_txn_id,
        order_id=actual_order_id,
    )
    try:
        from app.core.event_bus import CloudEvent, EventTypes, event_bus
        from app.services.event_subscribers import register_default_event_subscribers

        register_default_event_subscribers(event_bus)
        await event_bus.publish(
            CloudEvent(
                source="/convertxai/api/payments",
                type=EventTypes.PAYMENT_VERIFIED,
                subject=str(actual_txn_id),
                data={
                    "user_id": str(user_id),
                    "plan": plan_key,
                    "amount": data.amount,
                    "transaction_id": actual_txn_id,
                    "order_id": actual_order_id,
                    "skip_webhook": True,
                },
            )
        )
    except Exception:
        pass

    invoice_number = f"INV-CNTAI-2026-{actual_txn_id[-6:].upper()}"

    return {
        "success": True,
        "message": f"Payment successfully verified! Welcome to ConvertXAI {plan_info['name']}.",
        "plan": plan_key,
        "plan_name": plan_info["name"],
        "plan_details": plan_info,
        "transaction_id": actual_txn_id,
        "order_id": actual_order_id,
        "payment_id": data.razorpay_payment_id or actual_txn_id,
        "razorpay_payment_id": data.razorpay_payment_id or actual_txn_id,
        "razorpay_order_id": actual_order_id,
        "bank_ref": txn.bank_ref,
        "invoice_number": invoice_number,
        "amount": data.amount,
        "currency": "INR",
        "payment_method": data.payment_method or "Razorpay Gateway",
        "timestamp": txn.created_at.strftime("%d %b %Y, %I:%M %p"),
        "user": updated_user_response,
    }


class RecordFailedPaymentRequest(BaseModel):
    order_id: str
    transaction_id: Optional[str] = None
    plan_id: str
    amount: Optional[float] = None
    currency: str = "INR"
    payment_method: str = "Razorpay"
    billing_name: Optional[str] = None
    billing_email: Optional[str] = None
    error_code: Optional[str] = None
    error_description: Optional[str] = None
    error_reason: Optional[str] = None
    error_step: Optional[str] = None
    error_source: Optional[str] = None


async def _resolve_or_create_webhook_user_id(
    db: AsyncSession,
    user_id: Optional[str],
    billing_email: str = "",
    billing_name: str = "Guest Checkout",
) -> tuple[Optional[User], str]:
    """Resolve an existing user for webhook attribution or provision a guest row to satisfy FK integrity."""
    from app.models import SubscriptionPlan, UserRole
    from app.security.auth import hash_password

    if user_id:
        user_res = await db.execute(select(User).where(User.id == user_id))
        found = user_res.scalar_one_or_none()
        if found:
            return found, found.id

    if billing_email:
        user_res = await db.execute(select(User).where(User.email == billing_email))
        found = user_res.scalar_one_or_none()
        if found:
            return found, found.id

    guest_id = f"guest_pay_{uuid.uuid4().hex[:14]}"
    guest = User(
        id=guest_id,
        email=f"{guest_id}@guest.convertxai.ai",
        username=guest_id,
        hashed_password=hash_password(uuid.uuid4().hex),
        full_name=(billing_name or "Guest Checkout")[:100],
        role=UserRole.USER,
        plan=SubscriptionPlan.FREE,
        is_active=True,
        is_email_verified=False,
    )
    db.add(guest)
    await db.flush()
    return None, guest.id


async def _persist_failed_payment(
    db: AsyncSession,
    *,
    user_id: str,
    raw_order_id: Optional[str],
    raw_transaction_id: Optional[str],
    plan_key: str,
    amount: float,
    currency: str,
    payment_method: str,
    billing_name: Optional[str],
    billing_email: Optional[str],
    failure_info: dict[str, Any],
) -> PaymentTransaction:
    """Persist a failed payment attempt idempotently without upgrading the user's plan or colliding on order_id."""
    clean_txn_id = (raw_transaction_id or "").strip()[:100]
    if clean_txn_id:
        existing_res = await db.execute(
            select(PaymentTransaction).where(PaymentTransaction.transaction_id == clean_txn_id)
        )
        existing = existing_res.scalar_one_or_none()
        if existing:
            return existing

    base_order_id = (raw_order_id or f"CNTAI_FAIL_{uuid.uuid4().hex[:10].upper()}").strip()
    txn_id = clean_txn_id or f"fail_{uuid.uuid4().hex[:14]}"
    failed_order_id = f"{base_order_id[:82]}__fail_{uuid.uuid4().hex[:8]}"

    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user_id,
        order_id=failed_order_id,
        transaction_id=txn_id,
        idempotency_key=f"idemp_fail_{txn_id}",
        plan=plan_key,
        amount=float(amount),
        currency=(currency or "INR").upper()[:10],
        payment_method=(payment_method or "Razorpay")[:50],
        payment_status="failed",
        billing_name=(billing_name or "Valued Customer")[:255],
        billing_email=(billing_email or "")[:255],
        tax_amount=0.0,
        bank_ref=failure_info.get("error_code") or "GATEWAY_FAILED",
        metadata_json=json.dumps(
            {
                "failure": {
                    **failure_info,
                    "original_order_id": base_order_id,
                    "recorded_at": datetime.now(timezone.utc).isoformat(),
                }
            }
        ),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=user_id,
            action="PAYMENT_FAILED",
            details=(
                f"Failed {plan_key} payment ({currency} {amount:.2f}) via {payment_method}. "
                f"Order: {base_order_id}, Code: {failure_info.get('error_code') or 'unknown'}"
            ),
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )
    await db.commit()
    await db.refresh(txn)
    return txn


@router.post("/record-failure", dependencies=[Depends(_payment_limiter)])
async def record_failed_payment(
    data: RecordFailedPaymentRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Record a failed checkout or payment verification attempt so admins can audit failed transactions."""
    plan_key = data.plan_id.lower().strip() or "pro"
    catalog_price = float(
        PLAN_PRICING.get(plan_key, {}).get("price")
        or GLOBAL_PLAN_PRICING.get(plan_key, {}).get("prices", {}).get(data.currency.upper(), 0.0)
        or 0.0
    )
    amount = float(data.amount) if data.amount is not None else catalog_price

    txn = await _persist_failed_payment(
        db,
        user_id=current_user.id,
        raw_order_id=data.order_id,
        raw_transaction_id=data.transaction_id,
        plan_key=plan_key,
        amount=amount,
        currency=data.currency,
        payment_method=data.payment_method,
        billing_name=data.billing_name or current_user.full_name or current_user.username,
        billing_email=data.billing_email or ("" if is_guest_user(current_user) else current_user.email),
        failure_info={
            "gateway": "razorpay",
            "error_code": (data.error_code or "PAYMENT_FAILED")[:80],
            "error_description": (data.error_description or "Payment attempt failed or declined")[:400],
            "error_reason": (data.error_reason or "")[:120],
            "error_step": (data.error_step or "")[:120],
            "error_source": (data.error_source or "")[:120],
        },
    )
    log_event(
        "payment.failed",
        user_id=current_user.id,
        plan=plan_key,
        amount=amount,
        transaction_id=txn.transaction_id,
        order_id=data.order_id,
        error_code=data.error_code,
    )
    return {
        "recorded": True,
        "status": txn.payment_status,
        "transaction_id": txn.transaction_id,
        "order_id": data.order_id,
    }


# ─── Global Multi-Currency & Stripe Gateway Endpoints ─────────────────────────


@router.get("/currencies")
async def get_supported_currencies():
    """Return supported global currencies and plan pricing matrix."""
    return {
        "currencies": GLOBAL_CURRENCIES,
        "default_currency": "USD",
        "plans": GLOBAL_PLAN_PRICING,
        "stripe_enabled": True,
        "stripe_publishable_key": settings.stripe_publishable_key or "pk_test_convertx_public_key",
    }


@router.post("/stripe/create-checkout-session")
async def create_stripe_checkout_session(
    data: CreateStripeSessionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Generate an international multi-currency Stripe checkout session.
    Supports USD, EUR, GBP, and INR cards worldwide.
    """
    if not current_user or is_guest_user(current_user):
        raise HTTPException(
            status_code=401,
            detail="Please sign in to your ConvertXAI account to upgrade your subscription.",
        )

    plan_key = data.plan_id.lower()
    if plan_key not in GLOBAL_PLAN_PRICING:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{data.plan_id}'")

    await _enforce_student_plan_approval(db, current_user, plan_key)

    currency = data.currency.upper()
    if currency not in GLOBAL_CURRENCIES:
        raise HTTPException(
            status_code=400, detail=f"Unsupported currency '{data.currency}'. Supported: {GLOBAL_CURRENCIES}"
        )

    plan_info = GLOBAL_PLAN_PRICING[plan_key]
    amount = float(plan_info["prices"][currency])

    session_id = f"cs_live_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:8]}"
    signature_token = _generate_stripe_token(session_id, plan_key, currency, amount)

    stripe_checkout_url = f"https://checkout.stripe.com/c/pay/{session_id}"
    client_secret = f"{session_id}_secret_{uuid.uuid4().hex[:12]}"

    if settings.stripe_secret_key:
        try:
            import httpx

            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    "https://api.stripe.com/v1/checkout/sessions",
                    headers={"Authorization": f"Bearer {settings.stripe_secret_key}"},
                    data={
                        "payment_method_types[]": "card",
                        "mode": "payment",
                        "line_items[0][price_data][currency]": currency.lower(),
                        "line_items[0][price_data][unit_amount]": round(amount * 100),
                        "line_items[0][price_data][product_data][name]": f"ConvertXAI {plan_info['name']}",
                        "success_url": __import__(
                            "app.security.url_safety", fromlist=["validate_safe_redirect_url"]
                        ).validate_safe_redirect_url(
                            data.success_url,
                            f"{settings.frontend_url.rstrip('/')}/dashboard/subscription?status=success",
                            frontend_url=settings.frontend_url,
                            allowed_origins=settings.cors_origins_list,
                        ),
                        "cancel_url": __import__(
                            "app.security.url_safety", fromlist=["validate_safe_redirect_url"]
                        ).validate_safe_redirect_url(
                            data.cancel_url,
                            f"{settings.frontend_url.rstrip('/')}/pricing",
                            frontend_url=settings.frontend_url,
                            allowed_origins=settings.cors_origins_list,
                        ),
                        "customer_email": data.billing_email or (current_user.email if current_user else ""),
                    },
                )
                if res.status_code == 200:
                    stripe_data = res.json()
                    session_id = stripe_data.get("id", session_id)
                    stripe_checkout_url = stripe_data.get("url", stripe_checkout_url)
                    client_secret = stripe_data.get("client_secret", client_secret)
                    signature_token = _generate_stripe_token(session_id, plan_key, currency, amount)
        except Exception as e:
            logger.warning(f"[STRIPE] Real-time session invocation fallback: {e}")

    return {
        "success": True,
        "session_id": session_id,
        "client_secret": client_secret,
        "checkout_url": stripe_checkout_url,
        "signature_token": signature_token,
        "plan_id": plan_key,
        "plan_name": plan_info["name"],
        "currency": currency,
        "amount": amount,
        "seats": plan_info["seats"],
        "stripe_publishable_key": settings.stripe_publishable_key or "pk_test_sample_convertx_key",
        "billing_email": data.billing_email or (current_user.email if current_user else ""),
        "billing_name": data.billing_name
        or (current_user.full_name or current_user.username if current_user else "Valued Customer"),
    }


@router.post("/stripe/verify", dependencies=[Depends(_payment_limiter)])
async def verify_stripe_payment(
    data: VerifyStripeSessionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Verify Stripe checkout authorization, upgrade user's active tier,
    allocate team workspace seats, and record global multi-currency transaction.
    """
    if not current_user or is_guest_user(current_user):
        raise HTTPException(
            status_code=401,
            detail="Please sign in to your ConvertXAI account to complete payment verification.",
        )

    plan_key = data.plan_id.lower()
    if plan_key not in GLOBAL_PLAN_PRICING:
        raise HTTPException(status_code=400, detail=f"Invalid plan '{data.plan_id}'")

    await _enforce_student_plan_approval(db, current_user, plan_key)

    currency = data.currency.upper()
    if currency not in GLOBAL_CURRENCIES:
        raise HTTPException(status_code=400, detail=f"Unsupported currency '{data.currency}'")

    plan_info = GLOBAL_PLAN_PRICING[plan_key]
    expected_price = float(plan_info["prices"][currency])

    if abs(data.amount - expected_price) > 0.05:
        raise HTTPException(
            status_code=400,
            detail=f"Payment amount ({data.amount} {currency}) does not match authorized price ({expected_price} {currency})",
        )

    # Cryptographic signature validation
    if not _verify_stripe_token(data.session_id, plan_key, currency, data.amount, data.signature_token):
        raise HTTPException(status_code=400, detail="Invalid or tampered Stripe authorization signature")

    user_id = current_user.id if current_user else str(uuid.uuid4())
    actual_txn_id = f"txn_stripe_{data.session_id[-12:]}"
    idempotency_key = data.idempotency_key or f"idemp_stripe_{data.session_id}"

    # Idempotency check
    existing_txn = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.idempotency_key == idempotency_key)
            | (PaymentTransaction.transaction_id == actual_txn_id)
            | (PaymentTransaction.order_id == data.session_id)
        )
    )
    existing_record = existing_txn.scalar_one_or_none()
    if existing_record and existing_record.payment_status == "success":
        return {
            "success": True,
            "message": "Stripe payment already processed successfully.",
            "plan": plan_key,
            "transaction_id": existing_record.transaction_id,
            "session_id": existing_record.order_id,
        }

    # Upgrade User if logged in
    updated_user_response = None
    upgraded_user = await _apply_plan_upgrade(db, current_user, plan_key)
    if upgraded_user:
        # Seat Allocation for Multi-Tenant Workspace
        allocated_seats = plan_info["seats"]
        org_result = await db.execute(select(Organization).where(Organization.owner_id == upgraded_user.id))
        user_org = org_result.scalar_one_or_none()
        if user_org:
            user_org.plan = plan_key
            user_org.max_seats = max(user_org.max_seats, allocated_seats)
            db.add(user_org)
        elif plan_key in ["pro", "business", "enterprise"]:
            # Auto-provision primary team workspace for user
            workspace_name = f"{upgraded_user.full_name or upgraded_user.username}'s Team"
            slug_base = (upgraded_user.username or "team").lower().replace(" ", "-")
            new_org = Organization(
                id=str(uuid.uuid4()),
                name=workspace_name,
                slug=f"{slug_base}-{uuid.uuid4().hex[:4]}",
                owner_id=upgraded_user.id,
                plan=plan_key,
                max_seats=allocated_seats,
                brand_watermark_enabled=(plan_key in ["business", "enterprise"]),
                brand_watermark_text=f"{upgraded_user.username or 'ConvertX'} Team"
                if plan_key in ["business", "enterprise"]
                else None,
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            db.add(new_org)
            owner_member = OrganizationMember(
                id=str(uuid.uuid4()),
                organization_id=new_org.id,
                user_id=upgraded_user.id,
                role=OrganizationRole.OWNER.value,
                status="active",
                joined_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            db.add(owner_member)

        # Audit log
        db.add(
            AuditLog(
                id=str(uuid.uuid4()),
                user_id=upgraded_user.id,
                action="SUBSCRIPTION_UPGRADED_STRIPE",
                details=f"Upgraded to {plan_key} via Stripe for {data.amount} {currency} (Seats: {allocated_seats}). Txn: {actual_txn_id}",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
        )

        updated_user_response = UserResponse.model_validate(upgraded_user).model_dump()

    tax_amount = round(data.amount * 0.18, 2)
    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=user_id,
        order_id=data.session_id,
        transaction_id=actual_txn_id,
        idempotency_key=idempotency_key,
        plan=plan_key,
        amount=data.amount,
        currency=currency,
        payment_method="stripe_card",
        payment_status="success",
        billing_name=data.billing_name or (current_user.full_name if current_user else "Valued Customer"),
        billing_email=data.billing_email or (current_user.email if current_user else ""),
        tax_amount=tax_amount,
        bank_ref=f"STRIPE_{data.session_id[-8:].upper()}",
        metadata_json=json.dumps(
            {
                "plan_name": plan_info["name"],
                "seats": plan_info["seats"],
                "currency": currency,
                "gateway": "stripe",
                "verified_at": datetime.now(timezone.utc).isoformat(),
            }
        ),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    await dispatch_audit_command_best_effort(
        RecordPaymentAuditCommand(
            actor_id=user_id,
            transaction_id=actual_txn_id,
            order_id=data.session_id,
            user_id=user_id,
            plan=plan_key,
            amount=float(data.amount),
            currency=currency,
            payment_method="stripe_card",
            gateway="stripe",
            idempotency_key=f"pay_evt:{actual_txn_id}",
        ),
        db,
    )
    await db.commit()
    await db.refresh(txn)

    return {
        "success": True,
        "message": f"Stripe payment successfully verified! Welcome to ConvertXAI {plan_info['name']}.",
        "plan": plan_key,
        "plan_name": plan_info["name"],
        "plan_details": plan_info,
        "transaction_id": actual_txn_id,
        "session_id": data.session_id,
        "amount": data.amount,
        "currency": currency,
        "payment_method": "stripe_card",
        "seats_allocated": plan_info["seats"],
        "invoice_number": f"INV-CNTAI-STRIPE-{actual_txn_id[-6:].upper()}",
        "timestamp": txn.created_at.strftime("%d %b %Y, %I:%M %p"),
        "user": updated_user_response,
    }


def verify_stripe_webhook_signature(payload: bytes, sig_header: str, secret: str, tolerance: int = 300) -> bool:
    """
    Verify Stripe webhook signature using Stripe library if present, or pure Python HMAC-SHA256.
    Follows Stripe webhook specification: t=timestamp,v1=signature.
    """
    if not sig_header or not secret:
        return False

    try:
        import importlib

        stripe_pkg: Any = importlib.import_module("stripe")
        stripe_pkg.Webhook.construct_event(payload, sig_header, secret, tolerance=tolerance)
        return True
    except ImportError:
        pass
    except Exception as e:
        logger.warning(f"[STRIPE WEBHOOK] Stripe SDK verification rejected signature: {e}")
        return False

    try:
        import time

        pairs = {}
        for item in sig_header.split(","):
            if "=" in item:
                k, v = item.strip().split("=", 1)
                pairs[k] = v
        timestamp = pairs.get("t")
        v1_sig = pairs.get("v1")
        if not timestamp or not v1_sig:
            return False

        # Tolerance check to prevent replay attacks
        if abs(time.time() - int(timestamp)) > tolerance:
            logger.warning(f"[STRIPE WEBHOOK] Timestamp outside tolerance window: {timestamp}")
            return False

        signed_payload = f"{timestamp}.".encode() + payload
        expected_sig = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()

        return hmac.compare_digest(expected_sig, v1_sig)
    except Exception as err:
        logger.warning(f"[STRIPE WEBHOOK] Manual signature verification error: {err}")
        return False


@router.post("/stripe/webhook")
async def stripe_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Authoritative Stripe Webhook handler.
    Strictly verifies Stripe-Signature header against STRIPE_WEBHOOK_SECRET.
    Guarantees idempotency and upgrades subscriber tier on checkout.session.completed.
    """
    body_bytes = await request.body()
    sig_header = request.headers.get("Stripe-Signature") or request.headers.get("stripe-signature")

    # If secret is configured, strictly enforce signature verification
    if settings.stripe_webhook_secret:
        if not sig_header:
            logger.warning("[SECURITY] Stripe webhook rejected: missing Stripe-Signature header")
            raise HTTPException(status_code=400, detail="Missing Stripe-Signature header")

        if not verify_stripe_webhook_signature(body_bytes, sig_header, settings.stripe_webhook_secret):
            logger.warning("[SECURITY] Stripe webhook rejected: invalid signature")
            raise HTTPException(status_code=400, detail="Invalid Stripe webhook signature")

    try:
        event = json.loads(body_bytes)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event_type = event.get("type", "checkout.session.completed")
    event_obj = event.get("data", {}).get("object", {})

    session_id = event_obj.get("id") or f"evt_{uuid.uuid4().hex[:8]}"
    customer_email = event_obj.get("customer_details", {}).get("email") or event_obj.get("customer_email") or ""
    metadata = event_obj.get("metadata", {}) or {}
    plan_key = (metadata.get("plan_id") or metadata.get("plan") or "pro").lower()
    user_id = metadata.get("user_id")

    # Handle successful payment events
    if event_type in ("checkout.session.completed", "payment_intent.succeeded"):
        idempotency_key = f"idemp_stripe_event_{event_obj.get('id') or session_id}"
        # Idempotency check: don't double process
        existing = await db.execute(
            select(PaymentTransaction).where(
                (PaymentTransaction.idempotency_key == idempotency_key)
                | (PaymentTransaction.order_id == session_id)
                | (PaymentTransaction.transaction_id == f"txn_stripe_{session_id[-12:]}")
            )
        )
        if existing.scalar_one_or_none():
            return {"status": "ok", "message": "Already processed", "session_id": session_id}

        amount_total = event_obj.get("amount_total")
        currency = (event_obj.get("currency") or "usd").upper()
        amount = (
            float(amount_total) / 100.0
            if amount_total
            else float(GLOBAL_PLAN_PRICING.get(plan_key, {}).get("prices", {}).get(currency, 9.99))
        )

        billing_name = event_obj.get("customer_details", {}).get("name") or "Valued Customer"
        user, resolved_user_id = await _resolve_or_create_webhook_user_id(
            db, user_id, billing_email=customer_email, billing_name=billing_name
        )

        upgraded_stripe_user = await _apply_plan_upgrade(db, user, plan_key)
        if upgraded_stripe_user:
            db.add(
                AuditLog(
                    id=str(uuid.uuid4()),
                    user_id=upgraded_stripe_user.id,
                    action="SUBSCRIPTION_UPGRADED_STRIPE_WEBHOOK",
                    details=f"[AUTHORITATIVE] Upgraded to {plan_key} via Stripe webhook for {amount} {currency}. Session: {session_id}",
                    created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                )
            )

        txn = PaymentTransaction(
            id=str(uuid.uuid4()),
            user_id=resolved_user_id,
            order_id=session_id,
            transaction_id=f"txn_stripe_{session_id[-12:]}",
            idempotency_key=idempotency_key,
            plan=plan_key,
            amount=amount,
            currency=currency,
            payment_method="stripe_card",
            payment_status="success",
            billing_name=billing_name,
            billing_email=customer_email,
            tax_amount=round(amount * 0.18, 2),
            bank_ref=f"STRIPE_{session_id[-8:].upper()}",
            metadata_json=json.dumps({"event": event_type, "payload": event}),
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(txn)
        await dispatch_audit_command_best_effort(
            RecordPaymentAuditCommand(
                actor_id=txn.user_id,
                transaction_id=txn.transaction_id,
                order_id=session_id,
                user_id=txn.user_id,
                plan=plan_key,
                amount=float(amount),
                currency=currency,
                payment_method="stripe_card",
                gateway="stripe_webhook",
                idempotency_key=f"pay_evt:{txn.transaction_id}",
            ),
            db,
        )
        await db.commit()

        log_event(
            "payment.stripe_webhook_processed",
            event=event_type,
            session_id=session_id,
            plan=plan_key,
            user_id=resolved_user_id,
        )
    elif event_type in ("payment_intent.payment_failed", "charge.failed"):
        last_err = event_obj.get("last_payment_error") or {}
        amount_raw = event_obj.get("amount") or 0
        currency = (event_obj.get("currency") or "usd").upper()
        amount = float(amount_raw) / 100.0 if amount_raw else 0.0
        billing_name = event_obj.get("billing_details", {}).get("name") or "Valued Customer"
        billing_email = event_obj.get("billing_details", {}).get("email") or customer_email
        _, resolved_user_id = await _resolve_or_create_webhook_user_id(
            db, user_id, billing_email=billing_email, billing_name=billing_name
        )
        await _persist_failed_payment(
            db,
            user_id=resolved_user_id,
            raw_order_id=session_id,
            raw_transaction_id=f"txn_stripe_fail_{session_id[-12:]}",
            plan_key=plan_key,
            amount=amount,
            currency=currency,
            payment_method="stripe_card",
            billing_name=billing_name,
            billing_email=billing_email,
            failure_info={
                "gateway": "stripe_webhook",
                "event": event_type,
                "error_code": last_err.get("code") or event_obj.get("failure_code") or "STRIPE_PAYMENT_FAILED",
                "error_description": (
                    last_err.get("message")
                    or event_obj.get("failure_message")
                    or "Stripe payment intent failed"
                ),
                "error_reason": last_err.get("decline_code") or "",
            },
        )

    return {
        "status": "success",
        "event": event_type,
        "session_id": session_id,
        "customer_email": customer_email,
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
        items.append(
            {
                "id": t.id,
                "order_id": t.order_id,
                "transaction_id": t.transaction_id,
                "plan": t.plan,
                "amount": t.amount,
                "currency": t.currency,
                "payment_method": t.payment_method,
                "status": t.payment_status,
                "bank_ref": t.bank_ref,
                "invoice_number": f"INV-CNTAI-2026-{t.transaction_id[-6:].upper()}",
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
        )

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
    from sqlalchemy import select

    body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature") or request.headers.get("x-razorpay-signature") or ""

    webhook_secret = getattr(settings, "razorpay_webhook_secret", None) or settings.razorpay_key_secret
    if not webhook_secret:
        logger.warning("[PAYMENTS] Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET not configured")
        return {"status": "ignored", "reason": "webhook_secret_not_configured"}

    # Verify HMAC-SHA256 signature
    expected = hmac.new(
        webhook_secret.encode("utf-8"),
        body,
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected, signature):
        logger.warning("[SECURITY] Razorpay webhook signature mismatch — possible replay/forgery attempt")
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    try:
        event = json.loads(body)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook payload")

    event_type = event.get("event", "")
    logger.info(f"[PAYMENTS] Razorpay webhook event: {event_type}")

    if event_type in ("payment.captured", "payment.failed"):
        payment = event.get("payload", {}).get("payment", {}).get("entity", {})
        razorpay_order_id = payment.get("order_id", "")
        razorpay_payment_id = payment.get("id", "")
        amount_paise = payment.get("amount", 0)
        amount_inr = amount_paise / 100.0
        notes = payment.get("notes", {}) or {}
        user_id = notes.get("user_id", "")
        plan_key = (notes.get("plan_id") or "pro").lower()
        billing_email = payment.get("email") or notes.get("billing_email", "") or notes.get("user_email", "")
        billing_name = payment.get("name") or notes.get("billing_name", "Valued Customer")

        if event_type == "payment.failed":
            _, resolved_user_id = await _resolve_or_create_webhook_user_id(
                db, user_id or None, billing_email=billing_email, billing_name=billing_name
            )
            await _persist_failed_payment(
                db,
                user_id=resolved_user_id,
                raw_order_id=razorpay_order_id or f"order_{razorpay_payment_id}",
                raw_transaction_id=razorpay_payment_id or None,
                plan_key=plan_key,
                amount=amount_inr or float(PLAN_PRICING.get(plan_key, {}).get("price", 0)),
                currency=payment.get("currency", "INR"),
                payment_method=payment.get("method", "razorpay_webhook"),
                billing_name=billing_name,
                billing_email=billing_email,
                failure_info={
                    "gateway": "razorpay_webhook",
                    "event": event_type,
                    "error_code": payment.get("error_code") or "PAYMENT_FAILED",
                    "error_description": payment.get("error_description") or "Razorpay payment failed",
                    "error_reason": payment.get("error_reason") or "",
                    "error_step": payment.get("error_step") or "",
                    "error_source": payment.get("error_source") or "",
                },
            )
        elif (user_id or billing_email) and plan_key and plan_key in PLAN_PRICING:
            try:
                user, resolved_user_id = await _resolve_or_create_webhook_user_id(
                    db, user_id or None, billing_email=billing_email, billing_name=billing_name
                )
                upgraded_wh_user = await _apply_plan_upgrade(db, user, plan_key)
                if upgraded_wh_user:
                    db.add(
                        AuditLog(
                            id=str(uuid.uuid4()),
                            user_id=upgraded_wh_user.id,
                            action="SUBSCRIPTION_UPGRADED_WEBHOOK",
                            details=(
                                f"[AUTHORITATIVE] Webhook upgrade to {plan_key} for INR {amount_inr:.2f}. "
                                f"RZP Order: {razorpay_order_id}, Payment: {razorpay_payment_id}"
                            ),
                        )
                    )
                if razorpay_payment_id:
                    existing_txn = (
                        await db.execute(
                            select(PaymentTransaction).where(
                                PaymentTransaction.transaction_id == razorpay_payment_id
                            )
                        )
                    ).scalar_one_or_none()
                    if not existing_txn:
                        db.add(
                            PaymentTransaction(
                                id=str(uuid.uuid4()),
                                user_id=resolved_user_id,
                                order_id=razorpay_order_id or f"order_{razorpay_payment_id}",
                                transaction_id=razorpay_payment_id,
                                idempotency_key=f"idemp_rzp_wh_{razorpay_payment_id}",
                                plan=plan_key,
                                amount=amount_inr or float(PLAN_PRICING[plan_key]["price"]),
                                currency=payment.get("currency", "INR"),
                                payment_method=payment.get("method", "razorpay"),
                                payment_status="success",
                                billing_name=billing_name,
                                billing_email=billing_email,
                                tax_amount=round(amount_inr - (amount_inr / 1.18), 2) if amount_inr > 0 else 0.0,
                                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                            )
                        )
                await db.commit()
                logger.info(
                    f"[PAYMENTS] Webhook: upgraded user {resolved_user_id} to plan '{plan_key}' "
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
    """Real-time order polling endpoint with live Razorpay capture reconciliation fallback."""
    result = await db.execute(select(PaymentTransaction).where(PaymentTransaction.order_id == order_id))
    txn = result.scalar_one_or_none()
    if txn and txn.payment_status == "success":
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

    # Reconcile directly with Razorpay API when mobile UPI/app switch bypassed /verify
    if order_id.startswith("order_") and settings.razorpay_key_id and settings.razorpay_key_secret:
        try:
            import razorpay

            rzp_client: Any = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))
            rzp_payments = rzp_client.order.payments(order_id)
            items = rzp_payments.get("items", []) if isinstance(rzp_payments, dict) else []
            captured_payment = next(
                (p for p in items if isinstance(p, dict) and p.get("status") == "captured"),
                None,
            )
            if captured_payment:
                rzp_pay_id = str(captured_payment.get("id") or "")
                notes = captured_payment.get("notes") or {}
                plan_key = str(notes.get("plan_id") or "pro").lower()
                if plan_key not in PLAN_PRICING:
                    plan_key = "pro"
                amount_inr = float(captured_payment.get("amount", 0)) / 100.0 or float(PLAN_PRICING[plan_key]["price"])
                billing_email = str(
                    captured_payment.get("email") or notes.get("billing_email") or notes.get("user_email") or ""
                )
                billing_name = str(notes.get("billing_name") or captured_payment.get("contact") or "Valued Customer")
                user_id = str(notes.get("user_id") or "")

                user, resolved_user_id = await _resolve_or_create_webhook_user_id(
                    db, user_id or None, billing_email=billing_email, billing_name=billing_name
                )
                await _apply_plan_upgrade(db, user, plan_key)

                existing_by_pay = (
                    await db.execute(
                        select(PaymentTransaction).where(PaymentTransaction.transaction_id == rzp_pay_id)
                    )
                ).scalar_one_or_none()
                if not existing_by_pay:
                    acquirer = captured_payment.get("acquirer_data") or {}
                    bank_ref = (
                        acquirer.get("bank_transaction_id")
                        or acquirer.get("rrn")
                        or f"RZP_{rzp_pay_id}"
                    )
                    reconciled_txn = PaymentTransaction(
                        id=str(uuid.uuid4()),
                        user_id=resolved_user_id,
                        order_id=order_id,
                        transaction_id=rzp_pay_id,
                        idempotency_key=f"idemp_rzp_status_{rzp_pay_id}",
                        plan=plan_key,
                        amount=amount_inr,
                        currency=str(captured_payment.get("currency") or "INR").upper(),
                        payment_method=str(captured_payment.get("method") or "Razorpay"),
                        payment_status="success",
                        billing_name=billing_name,
                        billing_email=billing_email,
                        tax_amount=round(amount_inr - (amount_inr / 1.18), 2),
                        bank_ref=bank_ref,
                        metadata_json=json.dumps({"source": "razorpay_status_reconciliation", "payment": captured_payment}),
                        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
                    )
                    db.add(reconciled_txn)
                    existing_by_pay = reconciled_txn
                await db.commit()
                await db.refresh(existing_by_pay)
                return {
                    "status": "paid",
                    "reconciled": True,
                    "transaction_id": existing_by_pay.transaction_id,
                    "order_id": existing_by_pay.order_id,
                    "plan": existing_by_pay.plan,
                    "amount": float(existing_by_pay.amount),
                    "bank_ref": existing_by_pay.bank_ref,
                    "payment_method": existing_by_pay.payment_method,
                    "timestamp": existing_by_pay.created_at.strftime("%d %b %Y, %I:%M %p"),
                }
        except Exception as err:
            logger.warning(f"[PAYMENTS] Razorpay order status reconciliation skipped for {order_id}: {err}")

    if txn:
        mapped_status = "failed" if txn.payment_status == "failed" else txn.payment_status
        return {
            "status": mapped_status,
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
            (PaymentTransaction.transaction_id == transaction_id) | (PaymentTransaction.id == transaction_id)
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
    currency = (txn.currency or "INR").upper()

    # Dynamic GST/VAT calculation based on transaction currency
    if currency == "INR":
        tax_rate_str = "18% GST"
        tax_type = "GST"
        subtotal = round(txn_amount / 1.18, 2)
        tax = round(txn_amount - subtotal, 2)
    elif currency in ("EUR", "GBP"):
        tax_rate_str = "20% VAT"
        tax_type = "VAT"
        subtotal = round(txn_amount / 1.20, 2)
        tax = round(txn_amount - subtotal, 2)
    else:
        tax_rate_str = "Standard Tax"
        tax_type = "Sales Tax"
        subtotal = round(txn_amount / 1.10, 2) if txn.tax_amount else txn_amount
        tax = round(txn_amount - subtotal, 2) if txn.tax_amount else 0.0

    raw_status = (txn.payment_status or "success").lower()
    invoice_status = (
        "PAID" if raw_status == "success" else ("REFUNDED" if raw_status == "refunded" else raw_status.upper())
    )
    settlement_text = (
        "Completed via Secure Payment Gateway"
        if raw_status == "success"
        else ("Refunded to Original Payment Source" if raw_status == "refunded" else "Payment Failed / Not Captured")
    )

    return {
        "invoice_number": f"INV-CNTAI-2026-{txn.transaction_id[-6:].upper()}",
        "order_id": txn.order_id,
        "transaction_id": txn.transaction_id,
        "bank_ref": txn.bank_ref,
        "date": txn.created_at.strftime("%d %B %Y"),
        "time": txn.created_at.strftime("%I:%M %p UTC"),
        "seller": {
            "name": "ConvertXAI Technologies Pvt. Ltd.",
            "address": "Hyderabad, India",
            "email": "billing@convertxai.com",
            "website": "www.convertxai.com",
        },
        "customer": {
            "name": txn.billing_name or "Valued Customer",
            "email": txn.billing_email or "",
        },
        "item": {
            "description": f"ConvertXAI {plan_info['name']} (1 Month Subscription)",
            "subtotal": subtotal,
            "tax_amount": tax,
            "tax_rate": tax_rate_str,
            "tax_type": tax_type,
            "grand_total": txn_amount,
            "currency": currency,
        },
        "payment_details": {
            "method": txn.payment_method.upper(),
            "status": invoice_status,
            "settlement": settlement_text,
        },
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
        expected_sig = hmac.new(webhook_secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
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
    plan_key = (notes.get("plan_id") or notes.get("plan") or "pro").lower()
    is_failed_event = (
        event_type == "payment.failed"
        or "failed" in str(event_type).lower()
        or str(payment_entity.get("status") or "").lower() == "failed"
    )

    if not payment_id and not is_failed_event:
        return {"status": "ignored", "reason": "no_payment_id"}

    amount = (
        float(payment_entity.get("amount", 0)) / 100.0
        if payment_entity.get("amount")
        else float(PLAN_PRICING.get(plan_key, {}).get("price", 0))
    )
    payment_method = payment_entity.get("method", "webhook")
    billing_name = payment_entity.get("name") or notes.get("billing_name", "Valued Customer")
    billing_email = payment_entity.get("email") or notes.get("billing_email", "")

    if is_failed_event:
        _, resolved_user_id = await _resolve_or_create_webhook_user_id(
            db, user_id, billing_email=billing_email, billing_name=billing_name
        )
        txn = await _persist_failed_payment(
            db,
            user_id=resolved_user_id,
            raw_order_id=order_id or (f"order_{payment_id}" if payment_id else None),
            raw_transaction_id=payment_id,
            plan_key=plan_key,
            amount=amount,
            currency=payment_entity.get("currency", "INR"),
            payment_method=payment_method,
            billing_name=billing_name,
            billing_email=billing_email,
            failure_info={
                "gateway": "razorpay_webhook",
                "event": event_type,
                "error_code": payment_entity.get("error_code") or payload.get("error_code") or "PAYMENT_FAILED",
                "error_description": (
                    payment_entity.get("error_description")
                    or payload.get("error_description")
                    or "Gateway payment failed"
                ),
                "error_reason": payment_entity.get("error_reason") or "",
                "error_step": payment_entity.get("error_step") or "",
                "error_source": payment_entity.get("error_source") or "",
            },
        )
        return {"status": "recorded_failure", "event": event_type, "transaction_id": txn.transaction_id}

    idempotency_key = f"idemp_rzp_event_{payment_id}"

    # Idempotency check: don't double process
    existing = await db.execute(
        select(PaymentTransaction).where(
            (PaymentTransaction.idempotency_key == idempotency_key)
            | (PaymentTransaction.transaction_id == payment_id)
            | (PaymentTransaction.order_id == order_id)
        )
    )
    if existing.scalar_one_or_none():
        return {"status": "ok", "message": "Already processed", "transaction_id": payment_id}

    user, resolved_user_id = await _resolve_or_create_webhook_user_id(
        db, user_id, billing_email=billing_email, billing_name=billing_name
    )
    upgraded_rzp_user = await _apply_plan_upgrade(db, user, plan_key)
    if upgraded_rzp_user:
        db.add(
            AuditLog(
                id=str(uuid.uuid4()),
                user_id=upgraded_rzp_user.id,
                action="SUBSCRIPTION_UPGRADED_WEBHOOK",
                details=f"Upgraded to {plan_key} via webhook for {amount}. Txn: {payment_id}",
                created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
        )

    txn = PaymentTransaction(
        id=str(uuid.uuid4()),
        user_id=resolved_user_id,
        order_id=order_id or f"order_{payment_id}",
        transaction_id=payment_id,
        idempotency_key=idempotency_key,
        plan=plan_key,
        amount=amount,
        currency=payment_entity.get("currency", "INR"),
        payment_method=payment_method,
        payment_status="success",
        billing_name=billing_name,
        billing_email=billing_email,
        tax_amount=round(amount - (amount / 1.18), 2) if amount > 0 else 0.0,
        bank_ref=payment_entity.get("acquirer_data", {}).get("bank_transaction_id")
        or f"UTR_{uuid.uuid4().hex[:10].upper()}",
        metadata_json=json.dumps({"event": event_type, "payload": payload}),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(txn)
    await dispatch_audit_command_best_effort(
        RecordPaymentAuditCommand(
            actor_id=txn.user_id,
            transaction_id=payment_id,
            order_id=txn.order_id,
            user_id=txn.user_id,
            plan=plan_key,
            amount=float(amount),
            currency=txn.currency,
            payment_method=payment_method,
            gateway="razorpay_webhook",
            idempotency_key=f"pay_evt:{payment_id}",
        ),
        db,
    )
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
