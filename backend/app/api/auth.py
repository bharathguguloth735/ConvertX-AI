"""
ConvertXAI — Authentication API Router
"""

import asyncio
import logging
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional, Set

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response, UploadFile, status
from fastapi import File as FastAPIFile
from fastapi.responses import FileResponse
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.cqrs import RecordSecurityEventCommand, dispatch_audit_command_best_effort
from app.database import get_db
from app.models import File, FileStatus, Session, SubscriptionPlan, User, UserRole
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginResponse,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    UpdateProfileRequest,
    UserResponse,
    UserUsageResponse,
)
from app.security.auth import (
    blacklist_token,
    create_access_token,
    create_email_verification_token,
    create_password_reset_token,
    create_refresh_token,
    decode_email_verification_token,
    decode_password_reset_token,
    decode_token,
    hash_password,
    sync_configured_admin_user,
    verify_password,
)
from app.security.captcha import verify_captcha_dependency
from app.security.dependencies import get_current_user
from app.security.input_sanitizer import sanitize_email, sanitize_username
from app.security.rate_limiter import _get_redis_client, auth_rate_limiter, extract_client_ip
from app.utils.observability import log_event

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
logger = logging.getLogger("convertxai.auth")
_background_tasks: Set[asyncio.Task[Any]] = set()

# ── Brute-force login lockout constants ───────────────────────────────────────
_MAX_FAILED_ATTEMPTS = 5  # max consecutive failures before lockout
_LOCKOUT_SECONDS = 900  # 15-minute lockout window
_ATTEMPT_WINDOW = 300  # 5-minute sliding window for failed attempts
_MAX_IN_MEMORY_LOCK_ENTRIES = 10_000
_in_memory_login_failures: dict[str, list[float]] = {}
_in_memory_lockouts: dict[str, float] = {}
_DUMMY_BCRYPT_HASH: Optional[str] = None


def _get_dummy_bcrypt_hash() -> str:
    global _DUMMY_BCRYPT_HASH
    if _DUMMY_BCRYPT_HASH is None:
        _DUMMY_BCRYPT_HASH = hash_password("ConvertXAI-ConstantTime-Dummy-Password-!9")
    return _DUMMY_BCRYPT_HASH


def _should_use_secure_cookie() -> bool:
    return bool(settings.is_production or settings.app_env == "staging" or settings.enforce_https)


def set_refresh_cookie(response: Response, refresh_token: str, max_age: Optional[int]) -> None:
    """Attach the HttpOnly refresh_token cookie with uniform security attributes."""
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=_should_use_secure_cookie(),
        samesite="lax",
        max_age=max_age,
        path="/api/auth",
    )


def clear_refresh_cookie(response: Response) -> None:
    """Clear the HttpOnly refresh_token cookie using matching attributes so browsers delete it reliably."""
    response.delete_cookie(
        key="refresh_token",
        path="/api/auth",
        secure=_should_use_secure_cookie(),
        httponly=True,
        samesite="lax",
    )


def _record_in_memory_failure(user_id: str) -> None:
    now = time.time()
    unlock_at = _in_memory_lockouts.get(user_id)
    if unlock_at and unlock_at > now:
        remaining = max(int(unlock_at - now), 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(f"Account is temporarily locked. Try again in {remaining} seconds or reset your password."),
            headers={"Retry-After": str(remaining)},
        )

    attempts = [ts for ts in _in_memory_login_failures.get(user_id, []) if now - ts < _ATTEMPT_WINDOW]
    attempts.append(now)
    if user_id not in _in_memory_login_failures and len(_in_memory_login_failures) >= _MAX_IN_MEMORY_LOCK_ENTRIES:
        oldest_key = next(iter(_in_memory_login_failures))
        _in_memory_login_failures.pop(oldest_key, None)
    _in_memory_login_failures[user_id] = attempts

    if len(attempts) >= _MAX_FAILED_ATTEMPTS:
        if user_id not in _in_memory_lockouts and len(_in_memory_lockouts) >= _MAX_IN_MEMORY_LOCK_ENTRIES:
            oldest_lock = next(iter(_in_memory_lockouts))
            _in_memory_lockouts.pop(oldest_lock, None)
        _in_memory_lockouts[user_id] = now + _LOCKOUT_SECONDS
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Account temporarily locked after {_MAX_FAILED_ATTEMPTS} failed attempts. "
                f"Try again in {_LOCKOUT_SECONDS // 60} minutes or reset your password."
            ),
            headers={"Retry-After": str(_LOCKOUT_SECONDS)},
        )


def _check_in_memory_lock(user_id: str) -> None:
    now = time.time()
    unlock_at = _in_memory_lockouts.get(user_id)
    if not unlock_at:
        return
    if unlock_at > now:
        remaining = max(int(unlock_at - now), 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(f"Account is temporarily locked. Try again in {remaining} seconds or reset your password."),
            headers={"Retry-After": str(remaining)},
        )
    _in_memory_lockouts.pop(user_id, None)
    _in_memory_login_failures.pop(user_id, None)


async def _check_and_record_login_failure(user_id: str) -> None:
    """
    Increment the failed-login counter for a user_id in Redis, falling back to
    bounded in-memory tracking if Redis is unavailable so brute-force lockout stays active.
    Raises HTTP 429 with lockout time if the threshold is exceeded.
    """
    client = None
    try:
        client = await _get_redis_client()
    except Exception as e:
        logger.debug("Redis unavailable for login lockout (using in-memory fallback)", exc_info=e)

    if not client:
        _record_in_memory_failure(user_id)
        return

    try:
        key = f"auth:fail:{user_id}"
        fails = await client.incr(key)
        if fails == 1:
            await client.expire(key, _ATTEMPT_WINDOW)
        if fails >= _MAX_FAILED_ATTEMPTS:
            await client.expire(key, _LOCKOUT_SECONDS)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Account temporarily locked after {_MAX_FAILED_ATTEMPTS} failed attempts. "
                    f"Try again in {_LOCKOUT_SECONDS // 60} minutes or reset your password."
                ),
                headers={"Retry-After": str(_LOCKOUT_SECONDS)},
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.debug("Redis login lockout error (using in-memory fallback)", exc_info=e)
        _record_in_memory_failure(user_id)


async def _check_account_locked(user_id: str) -> None:
    """Raise HTTP 429 if the account is currently locked out."""
    client = None
    try:
        client = await _get_redis_client()
    except Exception as e:
        logger.debug("Redis unavailable for lock check (using in-memory fallback)", exc_info=e)

    if not client:
        _check_in_memory_lock(user_id)
        return

    try:
        key = f"auth:fail:{user_id}"
        val = await client.get(key)
        if val and int(val) >= _MAX_FAILED_ATTEMPTS:
            ttl = await client.ttl(key)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(f"Account is temporarily locked. Try again in {max(ttl, 1)} seconds or reset your password."),
                headers={"Retry-After": str(max(ttl, 1))},
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.debug("Account lock check error (checking in-memory fallback)", exc_info=e)
        _check_in_memory_lock(user_id)


async def _clear_login_failures(user_id: str) -> None:
    """Clear failed-login counter on successful login."""
    _in_memory_login_failures.pop(user_id, None)
    _in_memory_lockouts.pop(user_id, None)
    try:
        client = await _get_redis_client()
        if client:
            await client.delete(f"auth:fail:{user_id}")
    except Exception:
        pass


_used_reset_tokens_cache: dict[str, float] = {}


# ── JWT Access Token Blacklist ────────────────────────────────────────────────

_ADMIN_COOKIE_MAX_AGE = 3650 * 86400  # 10 years (effectively non-expiring persistent cookie)
_ADMIN_BLACKLIST_TTL_SECONDS = 365 * 86400


def _format_utc_iso(dt: Optional[datetime]) -> Optional[str]:
    """Serialize naive/aware datetime as an ISO-8601 UTC timestamp with Z/offset."""
    if not dt:
        return None
    aware = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return aware.isoformat()


async def issue_user_session(
    user: User,
    request: Optional[Request],
    db: AsyncSession,
    response: Optional[Response] = None,
    existing_session: Optional[Session] = None,
) -> tuple[str, str, Optional[datetime], dict, int]:
    """
    Create or rotate tokens and database Session honoring role & subscription expiry policy.
    - Admin (`role == "admin"`): unlimited session (`expires_at = None`, `never_expires=True`).
    - Regular users: bounded strictly by subscription tier lifetime anchored from session start.
    """
    from app.security.plan_limits import get_session_policy

    policy = get_session_policy(user.role, user.plan)
    is_unlimited = bool(policy["session_unlimited"])
    now_utc = datetime.now(timezone.utc)
    now_naive = now_utc.replace(tzinfo=None)

    if is_unlimited:
        expires_at: Optional[datetime] = None
        cookie_max_age = _ADMIN_COOKIE_MAX_AGE
        access_token = create_access_token(
            {"sub": user.id, "role": user.role, "plan": user.plan},
            never_expires=True,
        )
        refresh_token = create_refresh_token(
            {"sub": user.id, "role": user.role},
            never_expires=True,
        )
    else:
        ttl_seconds = int(policy["session_ttl_seconds"])
        access_ttl_seconds = int(policy["access_token_ttl_seconds"])
        max_expiry = (now_utc + timedelta(seconds=ttl_seconds)).replace(tzinfo=None)

        if existing_session is not None and existing_session.created_at is not None:
            # Keep total session bounded to original login time + current plan TTL (prevents infinite sliding)
            plan_expiry = existing_session.created_at + timedelta(seconds=ttl_seconds)
            expires_at = min(plan_expiry, max_expiry)
        elif existing_session is not None and existing_session.expires_at is not None:
            expires_at = min(existing_session.expires_at, max_expiry)
        else:
            expires_at = max_expiry

        remaining_seconds = max(1, int((expires_at - now_naive).total_seconds()))
        effective_access_ttl = min(access_ttl_seconds, remaining_seconds)
        cookie_max_age = remaining_seconds
        session_exp_ts = int(expires_at.replace(tzinfo=timezone.utc).timestamp())

        access_token = create_access_token(
            {"sub": user.id, "role": user.role, "plan": user.plan, "session_exp": session_exp_ts},
            expires_delta=timedelta(seconds=effective_access_ttl),
        )
        refresh_token = create_refresh_token(
            {"sub": user.id, "role": user.role, "session_exp": session_exp_ts},
            expires_delta=timedelta(seconds=remaining_seconds),
        )

    if existing_session is None:
        session = Session(
            id=str(uuid.uuid4()),
            user_id=user.id,
            refresh_token=refresh_token,
            ip_address=extract_client_ip(request) if request else None,
            user_agent=request.headers.get("user-agent") if request else None,
            created_at=now_naive,
            expires_at=expires_at,
        )
        db.add(session)
    else:
        existing_session.refresh_token = refresh_token
        existing_session.expires_at = expires_at

    if response is not None:
        set_refresh_cookie(response, refresh_token, cookie_max_age)

    return access_token, refresh_token, expires_at, policy, cookie_max_age


async def _blacklist_current_access_token(request: Request) -> None:
    """
    Blacklist the current access token's JTI on logout.
    The blacklist entry expires when the token would naturally expire,
    or after a long retention window for non-expiring Admin tokens.
    """
    try:
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return
        token = auth_header[7:]
        payload = decode_token(token)
        jti = payload.get("jti")
        if not jti:
            return
        exp = payload.get("exp")
        if exp is None:
            remaining = _ADMIN_BLACKLIST_TTL_SECONDS
        else:
            remaining = int(exp - time.time())
            if remaining <= 0:
                return
        await blacklist_token(jti, remaining)
    except Exception as e:
        logger.debug("JWT blacklist notice (non-fatal)", exc_info=e)


async def _mark_reset_token_used(jti: str) -> bool:
    """
    Mark a password reset token nonce as used in Redis, with an in-memory fallback.
    Returns True if the token was successfully claimed (first use).
    Returns False if already used (replay attack prevention).
    Guarantees strict single-use semantics even if Redis is temporarily unreachable.
    """
    now = time.time()
    # 1. Purge expired nonces from in-memory cache (> 1900s)
    expired_keys = [k for k, exp in _used_reset_tokens_cache.items() if now > exp]
    for k in expired_keys:
        _used_reset_tokens_cache.pop(k, None)

    # 2. Check in-memory replay guard first
    if jti in _used_reset_tokens_cache:
        return False

    # 3. Attempt atomic Redis SET NX
    try:
        client = await _get_redis_client()
        if client:
            key = f"auth:reset_used:{jti}"
            claimed = await client.set(key, "1", nx=True, ex=1900)
            if not claimed:
                _used_reset_tokens_cache[jti] = now + 1900
                return False
    except Exception as e:
        logger.warning("Reset token Redis check error (relying on memory cache)", exc_info=e)

    # 4. Mark token consumed in memory cache (31 min TTL)
    _used_reset_tokens_cache[jti] = now + 1900
    return True


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limiter), Depends(verify_captcha_dependency)],
)
async def register(data: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new user account."""
    # Security Essential #6: Sanitize all user-supplied text inputs
    clean_email = sanitize_email(data.email)
    clean_username = sanitize_username(data.username)

    # Check email uniqueness (case-insensitive)
    result = await db.execute(select(User).where(func.lower(User.email) == clean_email))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=400,
            detail="An account with this email address already exists. Please log in or reset your password.",
        )

    # Check username uniqueness (case-insensitive)
    result = await db.execute(select(User).where(func.lower(User.username) == clean_username.lower()))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=400,
            detail="This username is already taken. Please choose another username.",
        )

    # Data Protection Act Sec. 6 & Sec. 9 validation: explicit consent & children (<18) protection
    if data.dpdp_consent is False:
        raise HTTPException(
            status_code=400,
            detail="Explicit affirmative consent under the Data Protection Act is required to create an account.",
        )

    age_group = (data.age_group or "adult").strip().lower()
    if age_group in ("minor", "minor_unverified", "under_18"):
        raise HTTPException(
            status_code=400,
            detail="Under Data Protection Act Section 9, users under 18 years require verifiable parent or lawful guardian consent.",
        )

    is_minor = age_group == "minor_with_guardian"
    clean_guardian_name: Optional[str] = None
    clean_guardian_email: Optional[str] = None
    guardian_verified = False

    if is_minor:
        clean_guardian_name = (data.guardian_name or "").strip()
        clean_guardian_email = sanitize_email(str(data.guardian_email)) if data.guardian_email else None
        if not clean_guardian_name or len(clean_guardian_name) < 2:
            raise HTTPException(
                status_code=400,
                detail="Parent or legal guardian full name is required for accounts under 18 years (Data Protection Act Sec. 9).",
            )
        if not clean_guardian_email:
            raise HTTPException(
                status_code=400,
                detail="A valid parent or legal guardian email address is required for accounts under 18 years (Data Protection Act Sec. 9).",
            )
        if clean_guardian_email == clean_email:
            raise HTTPException(
                status_code=400,
                detail="Parent or guardian email must be distinct from the minor's account email.",
            )
        if not data.guardian_consent:
            raise HTTPException(
                status_code=400,
                detail="Verifiable parent or legal guardian authorization is required for accounts under 18 years.",
            )
        guardian_verified = True

    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    # Data Protection Act Sec. 9(3): strictly prohibit tracking, behavioral monitoring & targeted marketing for children (<18)
    effective_analytics = False if is_minor else bool(data.analytics_consent)
    effective_marketing = False if is_minor else bool(data.marketing_consent)

    user = User(
        id=str(uuid.uuid4()),
        email=clean_email,
        username=clean_username,
        hashed_password=hash_password(data.password),
        full_name=data.full_name.strip() if (data.full_name and data.full_name.strip()) else None,
        role=UserRole.USER,
        plan=SubscriptionPlan.FREE,
        dpdp_consent_given=True if data.dpdp_consent is None else bool(data.dpdp_consent),
        dpdp_consent_version=(data.consent_version or "2026-DPA-v1").strip(),
        dpdp_consent_at=now_utc,
        analytics_consent=effective_analytics,
        marketing_consent=effective_marketing,
        ai_processing_consent=True,
        age_confirmed_18_plus=not is_minor,
        is_minor_account=is_minor,
        guardian_name=clean_guardian_name,
        guardian_email=clean_guardian_email,
        guardian_consent_verified=guardian_verified,
    )
    db.add(user)
    await db.flush()
    await db.commit()
    await db.refresh(user)

    log_event("user.registered", user_id=user.id, email=user.email)
    try:
        from app.core.event_bus import CloudEvent, EventTypes, event_bus
        from app.services.event_subscribers import register_default_event_subscribers

        register_default_event_subscribers(event_bus)
        await event_bus.publish(
            CloudEvent(
                source="/convertxai/api/auth",
                type=EventTypes.AUTH_USER_REGISTERED,
                subject=user.id,
                data={
                    "user_id": user.id,
                    "role": user.role.value if hasattr(user.role, "value") else user.role,
                    "plan": user.plan.value if hasattr(user.plan, "value") else user.plan,
                    "skip_webhook": True,
                },
            )
        )
    except Exception:
        pass

    # Dispatch email verification asynchronously in background without blocking registration
    async def _dispatch_verification(uid: str, uemail: str, uname: str):
        try:
            from app.services.email.email_service import email_service

            token = create_email_verification_token(uid, uemail)
            verify_url = f"{settings.frontend_url}/verify-email?token={token}"
            await email_service.send_verification_email(
                to_email=uemail,
                verify_url=verify_url,
                name=uname,
            )
        except Exception as e:
            logger.debug("Email verification dispatch notice: %s", e)

    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(_dispatch_verification(user.id, user.email, user.full_name or user.username))
        _background_tasks.add(task)
        task.add_done_callback(_background_tasks.discard)
    except RuntimeError:
        pass

    return UserResponse.model_validate(user)


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(auth_rate_limiter)])
async def login(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    """
    Login with email or username and password.
    Supports JSON payloads, standard URL-encoded form data, and multipart form data.
    Sets secure HttpOnly cookie for refresh token rotation.
    """
    req_username = None
    req_password = None
    content_type = request.headers.get("content-type", "").lower()

    if "application/json" in content_type:
        try:
            body = await request.json()
            if isinstance(body, dict):
                req_username = body.get("username") or body.get("email")
                req_password = body.get("password")
        except Exception:
            pass

    if not req_username or not req_password:
        try:
            form = await request.form()
            req_username = form.get("username") or form.get("email")
            req_password = form.get("password")
        except Exception:
            pass

    if not req_username or not req_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Username or email and password are required.",
        )

    clean_identifier = str(req_username).strip()
    result = await db.execute(
        select(User).where(
            (func.lower(User.email) == clean_identifier.lower())
            | (func.lower(User.username) == clean_identifier.lower())
        )
    )
    user = result.scalar_one_or_none()

    from app.services.login_audit import record_login_attempt

    # Check lockout BEFORE verifying password to prevent timing oracle on locked accounts
    if user:
        try:
            await _check_account_locked(user.id)
        except HTTPException:
            await record_login_attempt(
                identifier=clean_identifier,
                status="locked",
                auth_method="password",
                user_id=user.id,
                failure_reason="account_locked",
                request=request,
            )
            raise

    if not user:
        verify_password(str(req_password), _get_dummy_bcrypt_hash())
        password_ok = False
    else:
        password_ok = verify_password(str(req_password), user.hashed_password)

    if not user or not password_ok:
        # Record failure against the user_id if we found a matching account
        failure_status = "failed"
        failure_reason = "invalid_password" if user else "unknown_account"
        if user:
            try:
                await _check_and_record_login_failure(user.id)
            except HTTPException as exc:
                if exc.status_code == 429:
                    failure_status = "locked"
                    failure_reason = "too_many_failed_attempts_locked"
                await record_login_attempt(
                    identifier=clean_identifier,
                    status=failure_status,
                    auth_method="password",
                    user_id=user.id,
                    failure_reason=failure_reason,
                    request=request,
                )
                raise
        await record_login_attempt(
            identifier=clean_identifier,
            status=failure_status,
            auth_method="password",
            user_id=user.id if user else None,
            failure_reason=failure_reason,
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/username or password. Please verify and try again.",
        )
    if not user.is_active:
        await record_login_attempt(
            identifier=clean_identifier,
            status="failed",
            auth_method="password",
            user_id=user.id,
            failure_reason="account_disabled",
            request=request,
        )
        raise HTTPException(status_code=400, detail="Account is deactivated")

    # Successful login — clear failure counter and ensure configured primary admin role stays synced
    await _clear_login_failures(user.id)
    if user.is_email_verified:
        sync_configured_admin_user(user)

    access_token, refresh_token, expires_at, policy, _ = await issue_user_session(
        user=user,
        request=request,
        db=db,
        response=response,
    )

    user.last_login_at = datetime.now(timezone.utc)
    await db.flush()
    await db.commit()
    await record_login_attempt(
        identifier=user.email or clean_identifier,
        status="success",
        auth_method="password",
        user_id=user.id,
        request=request,
    )

    log_event("user.logged_in", user_id=user.id, session_unlimited=policy["session_unlimited"])

    expires_iso = _format_utc_iso(expires_at)
    user_payload = UserResponse.model_validate(user)
    user_payload.session_expires_at = expires_iso

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        session_expires_at=expires_iso,
        session_unlimited=bool(policy["session_unlimited"]),
        session_timeout_seconds=policy["session_ttl_seconds"],
        session_timeout_label=policy["session_label"],
        user=user_payload,
    )


@router.post("/refresh", response_model=LoginResponse)
async def refresh_token(
    request: Request,
    response: Response,
    data: Optional[RefreshRequest] = None,
    db: AsyncSession = Depends(get_db),
):
    """
    Exchange a refresh token for a new access token + rotated refresh token.
    Enforces non-expiring unlimited sessions for Admin accounts and plan-based expiry for users.
    """
    using_cookie = not (data and data.refresh_token)
    token_str = (data.refresh_token if data and data.refresh_token else None) or request.cookies.get("refresh_token")
    if not token_str:
        raise HTTPException(status_code=401, detail="Refresh token required")

    if using_cookie:
        from urllib.parse import urlparse

        raw_origin = request.headers.get("origin") or request.headers.get("referer")
        if raw_origin is not None:
            if raw_origin.strip().lower() == "null":
                raise HTTPException(status_code=403, detail="Cross-origin cookie refresh blocked")
            parsed_origin = urlparse(raw_origin)
            origin_pair = (parsed_origin.scheme.lower(), parsed_origin.netloc.lower())
            allowed_origins = {(request.url.scheme.lower(), request.url.netloc.lower())}
            for candidate in [
                getattr(settings, "frontend_url", None),
                "https://convertx-ai.vercel.app",
                *settings.cors_origins_list,
            ]:
                if candidate and candidate != "*":
                    parsed_cfg = urlparse(candidate)
                    if parsed_cfg.scheme and parsed_cfg.netloc:
                        allowed_origins.add((parsed_cfg.scheme.lower(), parsed_cfg.netloc.lower()))
            is_vercel_preview = bool(
                settings.is_production
                and origin_pair[0] == "https"
                and re.fullmatch(r"convertx(?:-[a-z0-9-]+)*\.vercel\.app", origin_pair[1])
            )
            if origin_pair not in allowed_origins and not is_vercel_preview:
                raise HTTPException(status_code=403, detail="Cross-origin cookie refresh blocked")

    try:
        payload = decode_token(token_str)
        if payload.get("type") != "refresh":
            raise ValueError("Not a refresh token")
        user_id = payload.get("sub")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    result = await db.execute(select(Session).where(Session.refresh_token == token_str))
    session = result.scalar_one_or_none()
    if not session:
        # Token not found — possible replay attack
        raise HTTPException(status_code=401, detail="Session not found or expired")

    # Load user before enforcing role-based expiry policy
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user or not user.is_active:
        await db.delete(session)
        await db.commit()
        raise HTTPException(status_code=401, detail="User account not found or deactivated")

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    is_admin = (getattr(user, "role", None) or "").lower() == "admin"

    # Admin sessions never expire automatically; non-admin sessions expire strictly per plan deadline
    if not is_admin and session.expires_at and session.expires_at < now_naive:
        await db.delete(session)
        await db.commit()
        clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Session has expired. Please log in again.")

    # Rotate: issue new tokens adhering to role & subscription plan policy
    new_access_token, new_refresh_token, expires_at, policy, _ = await issue_user_session(
        user=user,
        request=request,
        db=db,
        response=response,
        existing_session=session,
    )
    await db.flush()
    await db.commit()

    expires_iso = _format_utc_iso(expires_at)
    user_payload = UserResponse.model_validate(user)
    user_payload.session_expires_at = expires_iso

    return LoginResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        session_expires_at=expires_iso,
        session_unlimited=bool(policy["session_unlimited"]),
        session_timeout_seconds=policy["session_ttl_seconds"],
        session_timeout_label=policy["session_label"],
        user=user_payload,
    )


@router.post("/session-cookie")
async def sync_session_cookie(
    response: Response,
    data: RefreshRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Set/mirror the first-party HttpOnly refresh_token cookie on the caller's origin without rotating tokens.
    Used after cross-origin OAuth redirects so browser reloads carry a first-party session cookie.
    """
    token_str = (data.refresh_token or "").strip()
    if not token_str:
        raise HTTPException(status_code=401, detail="Refresh token required")

    try:
        payload = decode_token(token_str)
        if payload.get("type") != "refresh" or payload.get("sub") != current_user.id:
            raise ValueError("Invalid refresh token owner")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    session = await db.scalar(
        select(Session).where(Session.user_id == current_user.id, Session.refresh_token == token_str)
    )
    if not session:
        raise HTTPException(status_code=401, detail="Session not found or expired")

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    is_admin = (getattr(current_user, "role", None) or "").lower() == "admin"
    if not is_admin and session.expires_at and session.expires_at < now_naive:
        raise HTTPException(status_code=401, detail="Session has expired. Please log in again.")

    max_age = (
        _ADMIN_COOKIE_MAX_AGE
        if is_admin or not session.expires_at
        else max(1, int((session.expires_at - now_naive).total_seconds()))
    )
    set_refresh_cookie(response, session.refresh_token, max_age)
    return {"cookie_synced": True}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    data: Optional[LogoutRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Logout and invalidate the user's sessions (current device or all devices)."""
    # Delete HttpOnly cookie
    clear_refresh_cookie(response)

    # Blacklist the current access token's JTI in Redis so it can't be reused
    await _blacklist_current_access_token(request)

    target_token = (data.refresh_token if data and data.refresh_token else None) or request.cookies.get("refresh_token")

    if target_token and not (data and data.all_devices):
        # Invalidate specific session (this device)
        await db.execute(
            delete(Session).where(
                Session.user_id == current_user.id,
                Session.refresh_token == target_token,
            )
        )
        await db.commit()
        log_event("user.logged_out", user_id=current_user.id, all_devices=False)
        return {"message": "Logged out from this device successfully", "all_devices": False}

    # Invalidate all sessions for user
    await db.execute(delete(Session).where(Session.user_id == current_user.id))
    await db.commit()
    log_event("user.logged_out", user_id=current_user.id, all_devices=True)
    return {"message": "Logged out from all devices successfully", "all_devices": True}


@router.get("/me", response_model=UserResponse)
async def get_me(
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Get the currently authenticated user's profile and active session expiry policy."""
    user_resp = UserResponse.model_validate(current_user)
    if not user_resp.session_unlimited:
        try:
            auth_header = request.headers.get("Authorization", "")
            raw_tok = auth_header[7:].strip() if auth_header.startswith("Bearer ") else None
            if raw_tok:
                payload = decode_token(raw_tok)
                session_exp = payload.get("session_exp")
                if isinstance(session_exp, (int, float)):
                    user_resp.session_expires_at = datetime.fromtimestamp(session_exp, tz=timezone.utc).isoformat()
        except Exception:
            pass
    return user_resp


@router.patch("/profile", response_model=UserResponse)
async def update_profile(
    data: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user profile (full name, username, avatar)."""
    fields_set = data.model_fields_set

    if "username" in fields_set and data.username is not None:
        clean_username = data.username.strip()
        current_uname = current_user.username or ""
        if clean_username.lower() != current_uname.lower():
            existing = await db.scalar(
                select(User).where(
                    func.lower(User.username) == clean_username.lower(),
                    User.id != current_user.id,
                )
            )
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username is already taken. Please choose another one.",
                )
        elif clean_username != current_uname:
            existing_exact = await db.scalar(
                select(User).where(
                    User.username == clean_username,
                    User.id != current_user.id,
                )
            )
            if existing_exact:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username is already taken. Please choose another one.",
                )
        current_user.username = clean_username

    if "full_name" in fields_set:
        cleaned_name = (data.full_name or "").strip()
        current_user.full_name = cleaned_name or None

    if "avatar_url" in fields_set:
        current_user.avatar_url = data.avatar_url

    await db.flush()
    await db.commit()
    await db.refresh(current_user)

    from app.services.notification_service import create_and_push_notification

    await create_and_push_notification(
        user_id=current_user.id,
        title="Profile Updated",
        message="Your account profile changes have been saved.",
        severity="success",
        event_type="auth.profile.updated",
        action_url="/dashboard/settings",
    )

    return UserResponse.model_validate(current_user)


_MAX_AVATAR_BYTES = 2 * 1024 * 1024  # 2 MB
_AVATAR_FILENAME_RE = re.compile(r"^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$")


def _detect_image_type(content: bytes) -> Optional[tuple[str, str]]:
    """Validate uploaded avatar magic bytes and return (extension, mime_type)."""
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return ("png", "image/png")
    if content.startswith(b"\xff\xd8\xff"):
        return ("jpg", "image/jpeg")
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return ("webp", "image/webp")
    return None


def _get_avatars_dir() -> Path:
    base = Path(settings.storage_local_path or "./uploads").resolve()
    avatars_dir = base / "avatars"
    avatars_dir.mkdir(parents=True, exist_ok=True)
    return avatars_dir


@router.post("/profile/avatar", response_model=UserResponse)
async def upload_profile_avatar(
    file: UploadFile = FastAPIFile(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload a custom PNG/JPEG/WEBP profile avatar image (max 2 MB)."""
    content = await file.read(_MAX_AVATAR_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(content) > _MAX_AVATAR_BYTES:
        raise HTTPException(status_code=400, detail="Avatar image must be 2 MB or smaller.")

    detected = _detect_image_type(content)
    if not detected:
        raise HTTPException(
            status_code=400,
            detail="Unsupported image format. Please upload a PNG, JPG, or WEBP image.",
        )

    ext, _ = detected
    avatars_dir = _get_avatars_dir()

    # Clean up previous locally stored avatar for this user
    old_url = current_user.avatar_url or ""
    if old_url.startswith("/api/auth/avatars/"):
        old_name = old_url.removeprefix("/api/auth/avatars/")
        if _AVATAR_FILENAME_RE.fullmatch(old_name) and old_name.startswith(f"{current_user.id}_"):
            old_path = (avatars_dir / old_name).resolve()
            if old_path.parent == avatars_dir and old_path.is_file():
                try:
                    old_path.unlink()
                except OSError:
                    pass

    filename = f"{current_user.id}_{uuid.uuid4().hex[:12]}.{ext}"
    dest_path = (avatars_dir / filename).resolve()
    dest_path.write_bytes(content)

    from app.services.tool_file_mongo import ToolFileRepository

    if old_url.startswith("/api/auth/avatars/"):
        old_avatar_name = old_url.removeprefix("/api/auth/avatars/")
        await ToolFileRepository.delete_by_path(f"avatars/{old_avatar_name}")
    await ToolFileRepository.save_tool_file(
        storage_path=f"avatars/{filename}",
        file_bytes=content,
        user_id=current_user.id,
        original_filename=filename,
        stored_filename=filename,
        mime_type="image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}",
        tool_type="avatar",
        category="auth",
        is_output=False,
        source="avatar",
    )

    current_user.avatar_url = f"/api/auth/avatars/{filename}"
    await db.flush()
    await db.commit()
    await db.refresh(current_user)

    from app.services.notification_service import create_and_push_notification

    await create_and_push_notification(
        user_id=current_user.id,
        title="Avatar Updated",
        message="Your new profile avatar has been uploaded and saved.",
        severity="success",
        event_type="auth.avatar.updated",
        action_url="/dashboard/settings",
    )

    return UserResponse.model_validate(current_user)


@router.get("/avatars/{filename}")
async def get_uploaded_avatar(filename: str):
    """Serve user-uploaded profile avatar images safely."""
    if not _AVATAR_FILENAME_RE.fullmatch(filename):
        raise HTTPException(status_code=404, detail="Avatar not found")
    avatars_dir = _get_avatars_dir()
    file_path = (avatars_dir / filename).resolve()
    ext = file_path.suffix.lower().lstrip(".")
    media_type = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
    if file_path.parent != avatars_dir or not file_path.is_file():
        from app.services.tool_file_mongo import ToolFileRepository

        mongo_bytes = await ToolFileRepository.get_file_bytes_by_path(f"avatars/{filename}")
        if mongo_bytes is not None:
            return Response(
                content=mongo_bytes,
                media_type=media_type,
                headers={"Cache-Control": "public, max-age=86400"},
            )
        raise HTTPException(status_code=404, detail="Avatar not found")
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    request: Request = None,
):
    """Change current user password."""
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password does not match",
        )
    if data.current_password == data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from current password",
        )

    current_user.hashed_password = hash_password(data.new_password)
    await db.execute(delete(Session).where(Session.user_id == current_user.id))
    if request is not None:
        await _blacklist_current_access_token(request)
    await db.flush()
    await db.commit()
    return {"message": "Password updated successfully"}


from app.security.plan_limits import get_plan_rules


@router.get("/usage", response_model=UserUsageResponse)
async def get_user_usage(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user usage metrics, breakdown by file category, and plan quota limits."""
    rules = get_plan_rules(current_user.plan)

    # Query file statistics for current user
    file_stats = await db.execute(
        select(File.category, func.count(File.id), func.coalesce(func.sum(File.file_size), 0))
        .where(File.user_id == current_user.id, File.status != FileStatus.DELETED.value)
        .group_by(File.category)
    )
    rows = file_stats.all()

    files_by_type: dict[str, int] = {}
    files_by_type_bytes: dict[str, int] = {}
    actual_storage_bytes = 0
    total_files = 0
    for cat, count, size_bytes in rows:
        category_name = str(cat or "other").lower()
        files_by_type[category_name] = files_by_type.get(category_name, 0) + int(count or 0)
        files_by_type_bytes[category_name] = files_by_type_bytes.get(category_name, 0) + int(size_bytes or 0)
        total_files += int(count or 0)
        actual_storage_bytes += int(size_bytes or 0)

    # Effective storage is maximum of tracked user storage and calculated sum
    effective_storage = max(current_user.storage_used_bytes or 0, actual_storage_bytes)
    ai_used = current_user.ai_requests_used or 0
    ai_limit = -1 if current_user.role == "admin" else int(rules["ai_requests_per_month"])
    ai_unlimited = ai_limit == -1
    ai_remaining = -1 if ai_unlimited else max(0, ai_limit - ai_used)

    return UserUsageResponse(
        plan=current_user.plan,
        role=current_user.role,
        storage_used_bytes=effective_storage,
        storage_limit_bytes=rules["storage_bytes"],
        ai_requests_used=ai_used,
        ai_requests_limit=ai_limit,
        ai_credits_used=ai_used,
        ai_credits_limit=ai_limit,
        ai_credits_remaining=ai_remaining,
        ai_credits_unlimited=ai_unlimited,
        conversions_used=current_user.conversions_used or 0,
        conversions_limit=rules["monthly_conversions"],
        total_files=total_files,
        files_by_type=files_by_type,
        files_by_type_bytes=files_by_type_bytes,
        max_file_size_bytes=rules["max_file_size_bytes"],
        batch_zip_processing=rules["batch_zip_processing"],
        rest_api_access=rules["rest_api_access"],
    )


@router.get("/verify-email")
async def verify_email(
    token: str = Query(..., description="Email verification JWT token"),
    db: AsyncSession = Depends(get_db),
):
    """Verify a user's email address via signed JWT token."""
    payload = decode_email_verification_token(token)
    if not payload:
        raise HTTPException(status_code=400, detail="Invalid or expired verification link")

    user_id = payload.get("sub")
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.is_email_verified:
        return {"message": "Email already verified", "email": user.email}

    user.is_email_verified = True
    await db.flush()
    await db.commit()
    return {"message": "Email verified successfully", "email": user.email}


@router.post("/resend-verification", dependencies=[Depends(auth_rate_limiter)])
async def resend_verification(
    data: ResendVerificationRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Resend email verification link."""
    user = await db.scalar(select(User).where(User.email == data.email.lower()))
    if not user:
        # Fail quietly to prevent email enumeration
        return {"message": "If that email is registered, a verification link has been sent"}

    if user.is_email_verified:
        return {"message": "Email is already verified"}

    token = create_email_verification_token(user.id, user.email)
    verify_url = f"{settings.frontend_url}/verify-email?token={token}"
    display_name = user.full_name or user.username

    async def _dispatch_verification():
        try:
            from app.services.email.email_service import email_service

            await email_service.send_verification_email(
                to_email=user.email,
                verify_url=verify_url,
                name=display_name,
            )
        except Exception as exc:
            logger.warning("Verification email dispatch notice: %s", exc)

    background_tasks.add_task(_dispatch_verification)
    return {"message": "If that email is registered, a verification link has been sent"}


@router.post("/forgot-password", dependencies=[Depends(auth_rate_limiter), Depends(verify_captcha_dependency)])
async def forgot_password(
    data: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """
    Request a password reset link.
    Dispatches a signed 30-minute JWT token to the user's email in the background.
    Always returns success immediately (<20ms) to prevent user email enumeration.
    """
    user = await db.scalar(select(User).where(User.email == data.email.lower()))
    if user:
        token = create_password_reset_token(user.id, user.email)
        reset_url = f"{settings.frontend_url}/reset-password?token={token}"
        display_name = user.full_name or user.username

        async def _dispatch_reset():
            try:
                from app.services.email.email_service import email_service

                await email_service.send_password_reset_email(
                    to_email=user.email,
                    reset_url=reset_url,
                    name=display_name,
                )
            except Exception as exc:
                logger.warning("Password reset email dispatch notice: %s", exc)

        background_tasks.add_task(_dispatch_reset)

    return {"message": "If that email is registered in our system, a password reset link has been dispatched."}


@router.get("/verify-reset-token")
async def verify_reset_token(
    token: str = Query(..., description="Password reset JWT token"),
):
    """Verify that a password reset token is valid and not expired."""
    payload = decode_password_reset_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The password reset link is invalid or has expired. Please request a new one.",
        )
    return {"valid": True, "email": payload.get("email")}


@router.post("/reset-password", dependencies=[Depends(auth_rate_limiter), Depends(verify_captcha_dependency)])
async def reset_password(
    response: Response,
    data: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Reset user password using a verified single-use token.
    - Token is validated cryptographically (JWT signature + expiry)
    - A Redis nonce ensures each token can only be used ONCE (replay protection)
    - All existing sessions are invalidated after reset
    """
    payload = decode_password_reset_token(data.token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The password reset link is invalid or has expired. Please request a new one.",
        )

    # Single-use enforcement: claim the token nonce in Redis
    # jti (JWT ID) or fall back to sub+exp as a unique nonce
    jti = payload.get("jti") or f"{payload.get('sub')}:{payload.get('exp')}"
    token_claimed = await _mark_reset_token_used(jti)
    if not token_claimed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This password reset link has already been used. Please request a new one.",
        )

    user_id = payload.get("sub")
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found")

    user.hashed_password = hash_password(data.new_password)
    # Revoke all existing sessions for security — force re-login everywhere
    await db.execute(delete(Session).where(Session.user_id == user.id))
    # Clear any login lockout from account
    await _clear_login_failures(user.id)
    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=user.id,
            aggregate_id=user.id,
            event_type="PasswordResetCompleted",
            payload={"user_id": user.id, "email": user.email},
        ),
        db,
    )
    await db.flush()
    await db.commit()
    clear_refresh_cookie(response)

    logger.info("Password reset completed", extra={"user_id": user_id})
    return {"message": "Your password has been successfully reset. You may now log in with your new password."}
