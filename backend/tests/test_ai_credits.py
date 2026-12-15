"""
Tests for Process-Based AI Credits & One-Time Guest Trial Enforcement.
"""

import uuid

import pytest
from app.database import AsyncSessionLocal
from app.main import app
from app.models import SubscriptionPlan, User, UserRole
from app.security.auth import create_access_token, hash_password
from app.security.plan_limits import PLAN_RULES
from app.services.ai_credits import (
    AI_PROCESS_DEFINITIONS,
    AICreditsExhaustedException,
    authorize_ai_process,
    get_credit_summary,
    reset_guest_trial_store,
)
from httpx import ASGITransport, AsyncClient


@pytest.fixture(autouse=True)
def _clean_guest_trials():
    reset_guest_trial_store()
    yield
    reset_guest_trial_store()


async def _create_db_user(plan: str = "free", ai_used: int = 0, role: str = "user") -> tuple[User, str]:
    uid = uuid.uuid4().hex[:10]
    user = User(
        id=f"cred_{uid}",
        email=f"cred_{uid}@example.com",
        username=f"cred_{uid}",
        hashed_password=hash_password("StrongPass123!"),
        full_name="Credit Test User",
        role=role,
        plan=plan,
        is_active=True,
        is_email_verified=True,
        ai_requests_used=ai_used,
    )
    async with AsyncSessionLocal() as session:
        session.add(user)
        await session.commit()
        await session.refresh(user)
    token = create_access_token({"sub": user.id, "email": user.email, "role": role})
    return user, token


def test_plan_rules_and_process_costs():
    assert PLAN_RULES["free"]["ai_requests_per_month"] == 20
    assert PLAN_RULES["student"]["ai_requests_per_month"] == 100
    assert PLAN_RULES["pro"]["ai_requests_per_month"] == 500
    assert PLAN_RULES["business"]["ai_requests_per_month"] == -1
    assert PLAN_RULES["enterprise"]["ai_requests_per_month"] == -1

    assert AI_PROCESS_DEFINITIONS["summarize"]["cost"] == 1
    assert AI_PROCESS_DEFINITIONS["index_document"]["cost"] == 2
    assert AI_PROCESS_DEFINITIONS["ask_document"]["cost"] == 1
    assert AI_PROCESS_DEFINITIONS["transcribe"]["cost"] == 3


def test_credit_summary_and_exhaustion():
    free_user = User(
        id="free_1",
        email="f@example.com",
        username="f1",
        hashed_password="x",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        ai_requests_used=19,
    )
    summary = get_credit_summary(free_user)
    assert summary["credits_used"] == 19
    assert summary["credits_limit"] == 20
    assert summary["credits_remaining"] == 1

    # 1-credit process allowed
    authorize_ai_process(free_user, "summarize")
    # 2-credit process blocked
    with pytest.raises(AICreditsExhaustedException) as exc:
        authorize_ai_process(free_user, "summarize_file")
    assert exc.value.error_code == "AI_CREDITS_EXHAUSTED"
    assert exc.value.details["required_credits"] == 2
    assert exc.value.details["credits_remaining"] == 1


@pytest.mark.asyncio
async def test_guest_one_time_single_step_then_requires_login():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1st guest call allowed
        r1 = await client.post(
            "/api/ai/summarize", json={"text": "ConvertXAI summarizes documents quickly.", "style": "short"}
        )
        assert r1.status_code == 200
        d1 = r1.json()
        assert "summary" in d1
        assert d1["credits"]["is_guest"] is True

        # 2nd guest call must fail and prompt login with free starter credits explanation
        r2 = await client.post("/api/ai/summarize", json={"text": "Second summarize request", "style": "short"})
        assert r2.status_code == 403
        d2 = r2.json()
        assert d2["error_code"] == "AI_GUEST_TRIAL_EXHAUSTED"
        assert d2["details"]["requires_login"] is True
        assert d2["details"]["free_credits_on_signup"] == 20


@pytest.mark.asyncio
async def test_guest_one_upload_plus_one_answer_then_requires_login():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1st step: upload/index document as guest
        files = {"file": ("contract.txt", b"This service agreement sets net payment terms to 30 days.", "text/plain")}
        idx_res = await client.post("/api/ai/index-document", files=files)
        assert idx_res.status_code == 200
        doc_id = idx_res.json()["document_id"]

        # 2nd upload as guest is blocked immediately
        idx_res_2 = await client.post("/api/ai/index-document", files=files)
        assert idx_res_2.status_code == 403
        assert idx_res_2.json()["error_code"] == "AI_GUEST_TRIAL_EXHAUSTED"

        # 1st Q&A answer on uploaded doc is allowed (1 upload + 1 answer flow)
        q1 = await client.post(
            "/api/ai/ask-document", json={"document_id": doc_id, "question": "What are payment terms?"}
        )
        assert q1.status_code == 200
        assert "answer" in q1.json()

        # 2nd Q&A answer must require login
        q2 = await client.post("/api/ai/ask-document", json={"document_id": doc_id, "question": "Follow-up question?"})
        assert q2.status_code == 403
        q2_data = q2.json()
        assert q2_data["error_code"] == "AI_GUEST_TRIAL_EXHAUSTED"
        assert q2_data["details"]["requires_login"] is True


@pytest.mark.asyncio
async def test_authenticated_free_user_credit_deduction_and_usage_tracking():
    user, token = await _create_db_user(plan="free", ai_used=0)
    headers = {"Authorization": f"Bearer {token}"}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Initial credit ticket
        c0 = await client.get("/api/ai/credits", headers=headers)
        assert c0.status_code == 200
        assert c0.json()["credits_used"] == 0
        assert c0.json()["credits_limit"] == 20
        assert c0.json()["credits_remaining"] == 20

        # Run 1-credit summarize + 2-credit index_document
        r1 = await client.post(
            "/api/ai/summarize",
            json={"text": "Annual revenue report Q4 2026 highlights strong recurring growth.", "style": "short"},
            headers=headers,
        )
        assert r1.status_code == 200
        assert r1.json()["credits"]["credits_used"] == 1
        assert r1.json()["credits"]["credits_remaining"] == 19

        files = {"file": ("invoice_sample.txt", b"Invoice #INV-1001 Total $250.00", "text/plain")}
        r2 = await client.post("/api/ai/extract-invoice", files=files, headers=headers)
        assert r2.status_code == 200
        assert r2.json()["credits"]["credits_used"] == 3
        assert r2.json()["credits"]["credits_remaining"] == 17

        # Verify /auth/usage reflects exact used and remaining credits
        u_res = await client.get("/api/auth/usage", headers=headers)
        assert u_res.status_code == 200
        u_data = u_res.json()
        assert u_data["ai_credits_used"] == 3
        assert u_data["ai_credits_limit"] == 20
        assert u_data["ai_credits_remaining"] == 17
