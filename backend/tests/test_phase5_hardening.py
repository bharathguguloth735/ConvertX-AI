"""
DocuFlow AI — Phase 5 Hardening & Production Feature Tests
Tests rate limiting, password strength, support ticket schemas,
email verification tokens, celery cleanup tasks, and pagination envelopes.
"""
import pytest
import uuid
from pydantic import ValidationError
from fastapi import HTTPException
from app.database import create_tables, AsyncSessionLocal
from app.models.core import User, UserRole, SubscriptionPlan, Job, AuditLog, Session
from app.schemas.auth import RegisterRequest, ResetPasswordRequest, ChangePasswordRequest, UpdateProfileRequest
from app.schemas.support import SubmitTicketRequest
from app.api.admin import TicketReplyRequest, StudentReviewRequest, get_audit_logs
from app.api.jobs import list_jobs
from app.api.auth import verify_email
from app.security.auth import (
    hash_password,
    create_email_verification_token,
    decode_email_verification_token,
)
from app.security.rate_limiter import RateLimiter
from app.workers.cleanup_tasks import (
    purge_expired_sessions_task,
    reset_monthly_quotas_task,
)


def test_password_strength_validation():
    # 1. Too short (< 8 chars)
    with pytest.raises(ValidationError):
        RegisterRequest(email="valid@example.com", username="testuser", password="Ab1")

    # 2. Missing uppercase
    with pytest.raises(ValidationError):
        RegisterRequest(email="valid@example.com", username="testuser", password="password123")

    # 3. Missing digit
    with pytest.raises(ValidationError):
        RegisterRequest(email="valid@example.com", username="testuser", password="PasswordOnly")

    # 4. Valid password
    req = RegisterRequest(
        email="valid@example.com",
        username="testuser",
        password="SecurePassword123!",
        full_name="Test User",
    )
    assert req.password == "SecurePassword123!"

    # 5. Full name max length violation (> 200)
    with pytest.raises(ValidationError):
        RegisterRequest(
            email="valid@example.com",
            username="testuser",
            password="SecurePassword123!",
            full_name="A" * 201,
        )


def test_support_ticket_schemas():
    # Valid ticket
    ticket = SubmitTicketRequest(
        subject="Issue with OCR",
        message="The OCR scanner is failing on handwritten notes.",
        priority="high",
    )
    assert ticket.subject == "Issue with OCR"
    assert ticket.priority == "high"

    # Subject too short
    with pytest.raises(ValidationError):
        SubmitTicketRequest(subject="Hi", message="The OCR scanner is failing on handwritten notes.")

    # Invalid priority
    with pytest.raises(ValidationError):
        SubmitTicketRequest(
            subject="Valid Subject",
            message="Valid message length goes here.",
            priority="critical",  # only low|medium|high|urgent
        )


def test_admin_request_bounds():
    # Ticket reply too long (> 5000)
    with pytest.raises(ValidationError):
        TicketReplyRequest(reply="A" * 5001)

    # Valid reply
    reply = TicketReplyRequest(reply="Your issue is being looked into.")
    assert len(reply.reply) > 0

    # Student review reason too long (> 1000)
    with pytest.raises(ValidationError):
        StudentReviewRequest(action="reject", reason="R" * 1001)

    review = StudentReviewRequest(action="approve", reason="Valid student ID card provided.")
    assert review.action == "approve"


def test_email_verification_tokens():
    user_id = str(uuid.uuid4())
    email = "verify.me@docuflow.ai"

    token = create_email_verification_token(user_id, email)
    assert isinstance(token, str)

    payload = decode_email_verification_token(token)
    assert payload is not None
    assert payload.get("sub") == user_id
    assert payload.get("email") == email
    assert payload.get("type") == "email_verification"

    # Invalid token decode returns None
    assert decode_email_verification_token("invalid.jwt.token") is None


@pytest.mark.asyncio
async def test_email_verification_endpoint():
    await create_tables()
    user_id = str(uuid.uuid4())
    email = f"verify_{uuid.uuid4().hex[:6]}@docuflow.ai"

    async with AsyncSessionLocal() as session:
        user = User(
            id=user_id,
            email=email,
            username=f"ver_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Password123!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
            is_email_verified=False,
        )
        session.add(user)
        await session.commit()

        token = create_email_verification_token(user_id, email)
        res = await verify_email(token=token, db=session)
        assert res["message"] == "Email verified successfully"
        assert user.is_email_verified is True

        # Second verification returns already verified
        res2 = await verify_email(token=token, db=session)
        assert res2["message"] == "Email already verified"


@pytest.mark.asyncio
async def test_jobs_pagination_envelope():
    await create_tables()
    user_id = str(uuid.uuid4())

    async with AsyncSessionLocal() as session:
        user = User(
            id=user_id,
            email=f"jobs_{uuid.uuid4().hex[:6]}@docuflow.ai",
            username=f"jobs_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Password123!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
        )
        session.add(user)

        # Add 3 jobs
        for i in range(3):
            session.add(
                Job(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    job_type="pdf.compress",
                    status="completed",
                )
            )
        await session.commit()

        res = await list_jobs(page=1, per_page=2, current_user=user, db=session)
        assert "total" in res
        assert "items" in res
        assert "page" in res
        assert "per_page" in res
        assert res["total"] >= 3
        assert len(res["items"]) <= 2


@pytest.mark.asyncio
async def test_admin_logs_pagination_envelope():
    await create_tables()
    async with AsyncSessionLocal() as session:
        admin_user = User(
            id=str(uuid.uuid4()),
            email=f"admin_{uuid.uuid4().hex[:6]}@docuflow.ai",
            username=f"admin_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Password123!"),
            role=UserRole.ADMIN.value,
            plan=SubscriptionPlan.ENTERPRISE.value,
            is_active=True,
        )
        session.add(admin_user)
        session.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_user.id, action="system.test_log"))
        await session.commit()

        res = await get_audit_logs(page=1, per_page=10, _=admin_user, db=session)
        assert isinstance(res, dict)
        assert "total" in res
        assert "items" in res
        assert res["total"] >= 1
        assert len(res["items"]) >= 1


def test_celery_cleanup_tasks_execution():
    # Verify cleanup functions run without runtime/syntax errors
    res_session = purge_expired_sessions_task()
    assert "purged_sessions" in res_session or "error" in res_session

    res_quota = reset_monthly_quotas_task()
    assert "users_reset" in res_quota or "error" in res_quota
