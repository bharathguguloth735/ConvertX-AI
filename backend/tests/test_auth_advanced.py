"""
ConvertXAI — Advanced Authentication, JWT Rotation & RBAC Test Suite
Tests:
1. Cryptographic password hashing, unique salting, and constant-time verification.
2. Strict JWT claim type separation (access token vs refresh token).
3. Token tampering, forged signatures, and expiration detection.
4. Refresh Token Rotation (RTR) and replay attack detection.
5. Role-Based Access Control (RBAC) matrix (Anonymous -> User -> Admin).
6. Brute-force login lockout defense.
"""

import uuid
from datetime import timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.auth import _MAX_FAILED_ATTEMPTS, _check_and_record_login_failure
from app.config import settings
from app.models.core import SubscriptionPlan, UserRole
from app.security.auth import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.security.dependencies import get_current_user
from fastapi import HTTPException
from jose import JWTError, jwt


def test_password_hashing_and_verification_cryptography():
    """Verify bcrypt cryptographic hashing, salt uniqueness, and constant-time matching."""
    plain = "SuperSecretP@ssw0rd2026!"

    # 1. Unique salts for same password
    h1 = hash_password(plain)
    h2 = hash_password(plain)
    assert h1 != h2
    assert h1.startswith("$2b$") or h1.startswith("$2a$")

    # 2. Correct password verifies
    assert verify_password(plain, h1) is True
    assert verify_password(plain, h2) is True

    # 3. Incorrect password fails
    assert verify_password("WrongPassword123", h1) is False

    # 4. Corrupted hash fails gracefully without raising exceptions
    assert verify_password(plain, "corrupted_hash_string") is False
    assert verify_password(plain, "") is False


def test_jwt_claims_and_type_enforcement():
    """Verify access and refresh tokens maintain strict claim boundaries and type separation."""
    user_id = "test_sub_uuid_12345"

    access_tok = create_access_token({"sub": user_id, "email": "test@example.com", "role": "user"})
    refresh_tok = create_refresh_token({"sub": user_id})

    # Decode claims
    access_claims = decode_token(access_tok)
    refresh_claims = decode_token(refresh_tok)

    assert access_claims["sub"] == user_id
    assert access_claims["type"] == "access"
    assert "exp" in access_claims

    assert refresh_claims["sub"] == user_id
    assert refresh_claims["type"] == "refresh"
    assert "exp" in refresh_claims

    # Expire access token earlier than refresh token
    assert access_claims["exp"] < refresh_claims["exp"]


def test_jwt_tampering_and_forged_signatures():
    """Verify tampered payloads, altered signatures, and expired tokens are rejected."""
    user_id = "target_victim_user_id"

    # 1. Forged token signed with attacker's secret key
    forged_token = jwt.encode(
        {"sub": user_id, "type": "access"},
        "malicious_attacker_secret_key",
        algorithm=settings.jwt_algorithm,
    )
    with pytest.raises(JWTError):
        decode_token(forged_token)

    # 2. Expired token
    expired_token = create_access_token({"sub": user_id}, expires_delta=timedelta(minutes=-15))
    with pytest.raises(JWTError):
        decode_token(expired_token)

    # 3. Payload tampering (manipulate characters in the encoded token)
    valid_token = create_access_token({"sub": user_id})
    parts = valid_token.split(".")
    # Tamper with middle part (payload)
    tampered = f"{parts[0]}.{parts[1][:-2]}AA.{parts[2]}"
    with pytest.raises(JWTError):
        decode_token(tampered)


@pytest.mark.asyncio
async def test_refresh_token_rotation_and_replay_detection(async_client, sync_db):
    """
    Verify Refresh Token Rotation (RTR).
    Using an already-rotated refresh token must trigger replay detection and rejection.
    """
    uid = uuid.uuid4().hex[:8]
    email = f"rtr_{uid}@example.com"
    username = f"rtr_{uid}"
    pwd = "SecurePassword123!"
    reg_resp = await async_client.post(
        "/api/auth/register",
        json={"email": email, "username": username, "password": pwd},
    )
    assert reg_resp.status_code in (200, 201), reg_resp.text

    # Log in to get tokens
    login_resp = await async_client.post(
        "/api/auth/login",
        data={"username": email, "password": pwd},
    )
    assert login_resp.status_code == 200, login_resp.text
    initial_tokens = login_resp.json()
    r1 = initial_tokens["refresh_token"]

    # 2. Rotate refresh token: call /refresh with r1
    rot_resp = await async_client.post("/api/auth/refresh", json={"refresh_token": r1})
    assert rot_resp.status_code == 200, rot_resp.text
    new_tokens = rot_resp.json()
    r2 = new_tokens["refresh_token"]

    # r2 must be a newly generated token distinct from r1
    assert r2 != r1
    assert "access_token" in new_tokens

    # 3. REPLAY ATTACK SIMULATION: Attacker attempts to use old token r1 again
    replay_resp = await async_client.post("/api/auth/refresh", json={"refresh_token": r1})
    assert replay_resp.status_code == 401
    assert "not found or expired" in replay_resp.json()["detail"].lower()

    # 4. Valid new token r2 works as expected
    valid_refresh = await async_client.post("/api/auth/refresh", json={"refresh_token": r2})
    assert valid_refresh.status_code == 200


@pytest.mark.asyncio
async def test_rbac_access_control_matrix(async_client, auth_headers, admin_auth_headers):
    """
    Verify Role-Based Access Control matrix across public, user, and admin tiers:
    - Anonymous -> 401
    - Regular User -> 403
    - Admin User -> 200
    """
    target_admin_url = "/api/admin/users"

    # Tier 1: Anonymous request
    anon_resp = await async_client.get(target_admin_url)
    assert anon_resp.status_code == 401

    # Tier 2: Regular user request -> 403 Forbidden
    user_resp = await async_client.get(target_admin_url, headers=auth_headers)
    assert user_resp.status_code == 403

    # Tier 3: Admin user request -> 200 OK
    admin_resp = await async_client.get(target_admin_url, headers=admin_auth_headers)
    assert admin_resp.status_code == 200
    assert "items" in admin_resp.json()


@pytest.mark.asyncio
async def test_brute_force_lockout_threshold():
    """Verify that exceeding _MAX_FAILED_ATTEMPTS raises HTTP 429 Account Locked."""
    mock_redis = AsyncMock()
    # Simulate consecutive failed attempts
    mock_redis.incr = AsyncMock(return_value=_MAX_FAILED_ATTEMPTS)
    mock_redis.expire = AsyncMock()

    with patch("app.api.auth._get_redis_client", return_value=mock_redis):
        with pytest.raises(HTTPException) as exc_info:
            await _check_and_record_login_failure("test_user_locked_id")

        assert exc_info.value.status_code == 429
        assert "temporarily locked" in exc_info.value.detail.lower()
        assert exc_info.value.headers is not None and "Retry-After" in exc_info.value.headers


@pytest.mark.asyncio
async def test_jwt_access_token_blacklist_revocation():
    """Verify JWT access token blacklisting (revocation) invalidates tokens on get_current_user."""

    from app.security.auth import blacklist_token, is_token_blacklisted

    token = create_access_token({"sub": "test_revoked_user"})
    payload = decode_token(token)
    jti = payload["jti"]

    # Before blacklisting
    assert await is_token_blacklisted(jti) is False

    # Blacklist token for 60 seconds
    await blacklist_token(jti, 60)
    assert await is_token_blacklisted(jti) is True

    # Attempting to use the blacklisted token should fail with 401 "Token has been revoked"
    mock_db = AsyncMock()
    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(token=token, db=mock_db)

    assert exc_info.value.status_code == 401
    assert "revoked" in exc_info.value.detail.lower()


@pytest.mark.asyncio
async def test_guest_user_isolation():
    """Verify each unauthenticated guest request receives an isolated, unique guest identity."""
    from app.security.dependencies import get_current_user_or_guest

    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    g1 = await get_current_user_or_guest(token=None, db=mock_db)
    g2 = await get_current_user_or_guest(token=None, db=mock_db)

    # Must have unique guest IDs (no static shared database row)
    assert g1.id != g2.id
    assert g1.id.startswith("guest_")
    assert g2.id.startswith("guest_")
    assert g1.email != g2.email
    assert g1.role == UserRole.USER
    assert g2.role == UserRole.USER
    assert g1.plan == SubscriptionPlan.FREE
    assert g1.is_email_verified is False


@pytest.mark.asyncio
async def test_session_cookie_sync_and_cross_origin_refresh_guard(async_client):
    """
    Verify /api/auth/session-cookie mirrors first-party HttpOnly cookies without rotating tokens,
    and /api/auth/refresh cookie origin checks allow trusted ConvertX Vercel origins while blocking untrusted origins.
    """
    from app.database import create_tables

    await create_tables()
    uid = uuid.uuid4().hex[:8]
    email = f"cookiesync_{uid}@example.com"
    pwd = "CookieSyncPassword123!"

    reg = await async_client.post(
        "/api/auth/register",
        json={"email": email, "username": f"cs_{uid}", "password": pwd},
    )
    assert reg.status_code in (200, 201), reg.text

    login = await async_client.post("/api/auth/login", data={"username": email, "password": pwd})
    assert login.status_code == 200, login.text
    tokens = login.json()
    access_tok = tokens["access_token"]
    refresh_tok = tokens["refresh_token"]

    # Sync cookie endpoint requires matching user & active session refresh token
    bad_sync = await async_client.post(
        "/api/auth/session-cookie",
        json={"refresh_token": "not_a_valid_refresh_token"},
        headers={"Authorization": f"Bearer {access_tok}"},
    )
    assert bad_sync.status_code == 401

    good_sync = await async_client.post(
        "/api/auth/session-cookie",
        json={"refresh_token": refresh_tok},
        headers={"Authorization": f"Bearer {access_tok}"},
    )
    assert good_sync.status_code == 200
    assert good_sync.json()["cookie_synced"] is True
    assert "refresh_token=" in (good_sync.headers.get("set-cookie") or "")

    # Untrusted cross-origin cookie refresh is blocked (403)
    blocked = await async_client.post(
        "/api/auth/refresh",
        headers={"Origin": "https://evil-attacker.example.com"},
        cookies={"refresh_token": refresh_tok},
    )
    assert blocked.status_code == 403

    # Canonical production frontend origin is allowed to refresh with cookie
    allowed = await async_client.post(
        "/api/auth/refresh",
        headers={"Origin": "https://convertx-ai.vercel.app"},
        cookies={"refresh_token": refresh_tok},
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["access_token"] != access_tok

