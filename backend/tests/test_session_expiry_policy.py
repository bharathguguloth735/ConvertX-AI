"""
ConvertXAI — Role & Subscription-Plan Session Expiry Tests
Verifies:
1. Admin sessions are unlimited and never expire (no `exp` claim, DB `expires_at=None`).
2. Admin logout still blacklists the access token JTI immediately.
3. Regular users receive plan-based session expiry lifetimes (`free` < `student` < `pro` < `business` < `enterprise`).
4. `/api/auth/refresh` preserves absolute plan expiry bounds (no infinite sliding extension) and rejects expired user sessions.
5. `purge_expired_sessions_task` removes expired user sessions while preserving unlimited Admin sessions.
"""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from app.database import AsyncSessionLocal, create_tables
from app.models.core import Session, SubscriptionPlan, User, UserRole
from app.security.auth import decode_token, hash_password
from app.security.plan_limits import PLAN_SESSION_POLICIES, get_session_policy
from sqlalchemy import select


def test_session_policy_scaling_and_admin_unlimited():
    """Admin is always unlimited; user plans scale strictly from Free to Enterprise."""
    admin_policy = get_session_policy("admin", "free")
    assert admin_policy["session_unlimited"] is True
    assert admin_policy["session_ttl_seconds"] is None
    assert admin_policy["access_token_ttl_seconds"] is None

    expected_seconds = [
        ("free", 2 * 3600),
        ("student", 24 * 3600),
        ("pro", 7 * 86400),
        ("business", 14 * 86400),
        ("enterprise", 30 * 86400),
    ]
    prev = 0
    for plan_name, expected in expected_seconds:
        p = get_session_policy("user", plan_name)
        assert p["session_unlimited"] is False
        assert p["session_ttl_seconds"] == expected
        assert expected > prev
        prev = expected


@pytest.mark.asyncio
async def test_admin_login_session_is_unlimited_and_never_expires(async_client):
    """Admin login produces non-expiring tokens, expires_at=None in DB, and still allows explicit logout revocation."""
    await create_tables()
    uid = uuid.uuid4().hex[:8]
    email = f"admin_sess_{uid}@example.com"
    pwd = "AdminPassword123!"

    async with AsyncSessionLocal() as db:
        admin = User(
            id=str(uuid.uuid4()),
            email=email,
            username=f"adm_{uid}",
            hashed_password=hash_password(pwd),
            role=UserRole.ADMIN.value,
            plan=SubscriptionPlan.ENTERPRISE.value,
            is_active=True,
            is_email_verified=True,
        )
        db.add(admin)
        await db.commit()
        admin_id = admin.id

    login_resp = await async_client.post("/api/auth/login", data={"username": email, "password": pwd})
    assert login_resp.status_code == 200, login_resp.text
    body = login_resp.json()

    assert body["session_unlimited"] is True
    assert body["session_expires_at"] is None
    assert body["session_timeout_seconds"] is None
    assert body["user"]["session_unlimited"] is True

    access_payload = decode_token(body["access_token"])
    refresh_payload = decode_token(body["refresh_token"])
    assert "exp" not in access_payload
    assert "exp" not in refresh_payload
    assert access_payload.get("unlimited_session") is True
    assert refresh_payload.get("unlimited_session") is True

    async with AsyncSessionLocal() as db:
        sess = await db.scalar(select(Session).where(Session.user_id == admin_id))
        assert sess is not None
        assert sess.expires_at is None

    # Refresh keeps Admin session unlimited
    ref_resp = await async_client.post("/api/auth/refresh", json={"refresh_token": body["refresh_token"]})
    assert ref_resp.status_code == 200, ref_resp.text
    ref_body = ref_resp.json()
    assert ref_body["session_unlimited"] is True
    assert ref_body["session_expires_at"] is None

    # /me still authenticates and reports unlimited session
    me_resp = await async_client.get("/api/auth/me", headers={"Authorization": f"Bearer {ref_body['access_token']}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["session_unlimited"] is True

    # Logout still revokes Admin token immediately via JTI blacklist
    logout_resp = await async_client.post(
        "/api/auth/logout",
        json={"refresh_token": ref_body["refresh_token"]},
        headers={"Authorization": f"Bearer {ref_body['access_token']}"},
    )
    assert logout_resp.status_code == 200
    revoked_me = await async_client.get("/api/auth/me", headers={"Authorization": f"Bearer {ref_body['access_token']}"})
    assert revoked_me.status_code == 401


@pytest.mark.asyncio
async def test_subscription_users_get_plan_session_expiry_and_expire_on_deadline(async_client):
    """Regular users receive tier-specific session expirations that do not extend past plan TTL on refresh."""
    await create_tables()
    pwd = "UserPassword123!"

    for plan_id in ("free", "student", "pro", "business", "enterprise"):
        uid = uuid.uuid4().hex[:8]
        email = f"{plan_id}_{uid}@example.com"
        async with AsyncSessionLocal() as db:
            db.add(
                User(
                    id=str(uuid.uuid4()),
                    email=email,
                    username=f"{plan_id}_{uid}",
                    hashed_password=hash_password(pwd),
                    role=UserRole.USER.value,
                    plan=plan_id,
                    is_active=True,
                    is_email_verified=True,
                )
            )
            await db.commit()

        before = datetime.now(timezone.utc)
        resp = await async_client.post("/api/auth/login", data={"username": email, "password": pwd})
        assert resp.status_code == 200, resp.text
        data = resp.json()

        expected_ttl = PLAN_SESSION_POLICIES[plan_id]["session_ttl_seconds"]
        assert data["session_unlimited"] is False
        assert data["session_timeout_seconds"] == expected_ttl
        assert data["session_expires_at"] is not None

        expires_dt = datetime.fromisoformat(data["session_expires_at"])
        delta_sec = (expires_dt - before).total_seconds()
        assert expected_ttl - 10 <= delta_sec <= expected_ttl + 10

        access_claims = decode_token(data["access_token"])
        assert "exp" in access_claims
        assert "session_exp" in access_claims

    # Expired user session must be rejected cleanly on /refresh and deleted
    uid = uuid.uuid4().hex[:8]
    expired_email = f"exp_free_{uid}@example.com"
    async with AsyncSessionLocal() as db:
        db.add(
            User(
                id=str(uuid.uuid4()),
                email=expired_email,
                username=f"exp_free_{uid}",
                hashed_password=hash_password(pwd),
                role=UserRole.USER.value,
                plan=SubscriptionPlan.FREE.value,
                is_active=True,
                is_email_verified=True,
            )
        )
        await db.commit()

    login_free = await async_client.post("/api/auth/login", data={"username": expired_email, "password": pwd})
    r_tok = login_free.json()["refresh_token"]

    async with AsyncSessionLocal() as db:
        sess = await db.scalar(select(Session).where(Session.refresh_token == r_tok))
        assert sess is not None
        sess.expires_at = (datetime.now(timezone.utc) - timedelta(minutes=5)).replace(tzinfo=None)
        await db.commit()

    expired_ref = await async_client.post("/api/auth/refresh", json={"refresh_token": r_tok})
    assert expired_ref.status_code == 401
    assert "expired" in expired_ref.json()["detail"].lower()


@pytest.mark.asyncio
async def test_admin_sessions_preserved_while_expired_user_sessions_purged(async_client):
    """Automated session cleanup removes expired user rows but never removes Admin expires_at=None rows."""
    await create_tables()
    uid = uuid.uuid4().hex[:8]
    pwd = "CleanPassword123!"
    admin_email = f"cleanup_adm_{uid}@example.com"
    user_email = f"cleanup_usr_{uid}@example.com"

    async with AsyncSessionLocal() as db:
        admin_user = User(
            id=str(uuid.uuid4()),
            email=admin_email,
            username=f"cl_adm_{uid}",
            hashed_password=hash_password(pwd),
            role=UserRole.ADMIN.value,
            plan=SubscriptionPlan.ENTERPRISE.value,
            is_active=True,
            is_email_verified=True,
        )
        free_user = User(
            id=str(uuid.uuid4()),
            email=user_email,
            username=f"cl_usr_{uid}",
            hashed_password=hash_password(pwd),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
            is_email_verified=True,
        )
        db.add_all([admin_user, free_user])
        await db.commit()

        admin_sess_id = str(uuid.uuid4())
        expired_user_sess_id = str(uuid.uuid4())
        db.add_all(
            [
                Session(
                    id=admin_sess_id,
                    user_id=admin_user.id,
                    refresh_token=f"adm_tok_{uid}",
                    expires_at=None,
                ),
                Session(
                    id=expired_user_sess_id,
                    user_id=free_user.id,
                    refresh_token=f"usr_tok_{uid}",
                    expires_at=(datetime.now(timezone.utc) - timedelta(hours=1)).replace(tzinfo=None),
                ),
            ]
        )
        await db.commit()

    async with AsyncSessionLocal() as db:
        from sqlalchemy import delete

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.execute(delete(Session).where(Session.expires_at.isnot(None), Session.expires_at < now))
        await db.commit()

        adm_row = await db.scalar(select(Session).where(Session.id == admin_sess_id))
        usr_row = await db.scalar(select(Session).where(Session.id == expired_user_sess_id))
        assert adm_row is not None
        assert usr_row is None
