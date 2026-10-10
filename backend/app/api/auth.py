"""
DocuFlow AI — Authentication API Router
"""
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query, BackgroundTasks
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
import uuid
import time
import logging

from app.database import get_db
from app.config import settings
from app.models import User, Session, UserRole, SubscriptionPlan, File, FileStatus
from app.security.auth import (
    hash_password, verify_password,
    create_access_token, create_refresh_token, decode_token,
    create_email_verification_token, decode_email_verification_token,
    create_password_reset_token, decode_password_reset_token,
)
from app.security.dependencies import get_current_user
from app.security.rate_limiter import auth_rate_limiter, _get_redis_client
from app.schemas.auth import (
    RegisterRequest, LoginResponse, UserResponse,
    RefreshRequest, TokenResponse, LogoutRequest,
    UpdateProfileRequest, ChangePasswordRequest, UserUsageResponse,
    ResendVerificationRequest, ForgotPasswordRequest, ResetPasswordRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
logger = logging.getLogger("docuflow.auth")

# ── Brute-force login lockout constants ───────────────────────────────────────
_MAX_FAILED_ATTEMPTS = 5        # max consecutive failures before lockout
_LOCKOUT_SECONDS     = 900      # 15-minute lockout window
_ATTEMPT_WINDOW      = 300      # 5-minute sliding window for failed attempts


async def _check_and_record_login_failure(user_id: str) -> None:
    """
    Increment the failed-login counter for a user_id in Redis.
    Raises HTTP 429 with lockout time if the threshold is exceeded.
    Falls back silently if Redis is unavailable (fail-open on lockout only).
    """
    try:
        client = await _get_redis_client()
        if not client:
            return  # Redis unavailable — skip lockout (rate_limiter still active)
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
        logger.debug(f"Login lockout counter error (non-fatal): {e}")


async def _check_account_locked(user_id: str) -> None:
    """Raise HTTP 429 if the account is currently locked out."""
    try:
        client = await _get_redis_client()
        if not client:
            return
        key = f"auth:fail:{user_id}"
        val = await client.get(key)
        if val and int(val) >= _MAX_FAILED_ATTEMPTS:
            ttl = await client.ttl(key)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Account is temporarily locked. "
                    f"Try again in {max(ttl, 1)} seconds or reset your password."
                ),
                headers={"Retry-After": str(max(ttl, 1))},
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.debug(f"Account lock check error (non-fatal): {e}")


async def _clear_login_failures(user_id: str) -> None:
    """Clear failed-login counter on successful login."""
    try:
        client = await _get_redis_client()
        if client:
            await client.delete(f"auth:fail:{user_id}")
    except Exception:
        pass


_used_reset_tokens_cache: dict[str, float] = {}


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
        logger.warning(f"Reset token Redis check error (relying on memory cache): {e}")

    # 4. Mark token consumed in memory cache (31 min TTL)
    _used_reset_tokens_cache[jti] = now + 1900
    return True


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(auth_rate_limiter)])
async def register(data: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new user account."""
    # Check email uniqueness
    result = await db.execute(select(User).where(User.email == data.email.lower()))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Check username uniqueness
    result = await db.execute(select(User).where(User.username == data.username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username already taken")

    user = User(
        id=str(uuid.uuid4()),
        email=data.email.lower(),
        username=data.username,
        hashed_password=hash_password(data.password),
        full_name=data.full_name,
        role=UserRole.USER,
        plan=SubscriptionPlan.FREE,
    )
    db.add(user)
    await db.flush()

    # Enqueue email verification task (fails gracefully if Celery/SMTP offline)
    try:
        token = create_email_verification_token(user.id, user.email)
        verify_url = f"{settings.frontend_url}/verify-email?token={token}"
        from app.workers.email_tasks import send_verification_email_task
        send_verification_email_task.delay(
            to_email=user.email,
            verify_url=verify_url,
            name=user.full_name or user.username,
        )
    except Exception:
        pass

    return UserResponse.model_validate(user)


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(auth_rate_limiter)])
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    request: Request = None,
    db: AsyncSession = Depends(get_db),
):
    """Login with email/username and password."""
    # Support login with email or username
    result = await db.execute(
        select(User).where(
            (User.email == form_data.username.lower()) |
            (User.username == form_data.username)
        )
    )
    user = result.scalar_one_or_none()

    # Check lockout BEFORE verifying password to prevent timing oracle on locked accounts
    if user:
        await _check_account_locked(user.id)

    if not user or not verify_password(form_data.password, user.hashed_password):
        # Record failure against the user_id if we found a matching account
        if user:
            await _check_and_record_login_failure(user.id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Account is deactivated")

    # Successful login — clear failure counter
    await _clear_login_failures(user.id)

    access_token = create_access_token({"sub": user.id})
    refresh_token = create_refresh_token({"sub": user.id})

    # Store session
    session = Session(
        id=str(uuid.uuid4()),
        user_id=user.id,
        refresh_token=refresh_token,
        ip_address=request.client.host if request and request.client else None,
        user_agent=request.headers.get("user-agent") if request else None,
        expires_at=(
            datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_token_expire_days)
        ).replace(tzinfo=None),
    )
    db.add(session)

    user.last_login_at = datetime.now(timezone.utc)
    await db.flush()

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post("/refresh", response_model=LoginResponse)
async def refresh_token(data: RefreshRequest, db: AsyncSession = Depends(get_db)):
    """
    Exchange a refresh token for a new access token + rotated refresh token.

    Token rotation security: on each call the old refresh token is invalidated
    and a brand-new one is issued. A stolen refresh token can only be used once
    before the legitimate client rotates it, making theft detectable.
    """
    try:
        payload = decode_token(data.refresh_token)
        if payload.get("type") != "refresh":
            raise ValueError("Not a refresh token")
        user_id = payload.get("sub")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    result = await db.execute(
        select(Session).where(Session.refresh_token == data.refresh_token)
    )
    session = result.scalar_one_or_none()
    if not session:
        # Token not found — possible replay attack; do not hint which token was invalid
        raise HTTPException(status_code=401, detail="Session not found or expired")

    # Enforce expiry check
    if session.expires_at and session.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        await db.delete(session)
        await db.flush()
        raise HTTPException(status_code=401, detail="Refresh token has expired. Please log in again.")

    # Load user
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user or not user.is_active:
        await db.delete(session)
        await db.flush()
        raise HTTPException(status_code=401, detail="User account not found or deactivated")

    # Rotate: issue new tokens and replace session record
    new_access_token = create_access_token({"sub": user_id})
    new_refresh_token = create_refresh_token({"sub": user_id})

    session.refresh_token = new_refresh_token
    session.expires_at = (
        datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_token_expire_days)
    ).replace(tzinfo=None)
    await db.flush()

    return LoginResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post("/logout")
async def logout(
    data: Optional[LogoutRequest] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Logout and invalidate the user's sessions (current device or all devices)."""
    from sqlalchemy import delete
    if data and data.refresh_token and not data.all_devices:
        # Invalidate specific session (this device)
        await db.execute(
            delete(Session).where(
                Session.user_id == current_user.id,
                Session.refresh_token == data.refresh_token,
            )
        )
        await db.commit()
        return {"message": "Logged out from this device successfully", "all_devices": False}

    # Invalidate all sessions for user
    await db.execute(delete(Session).where(Session.user_id == current_user.id))
    await db.commit()
    return {"message": "Logged out from all devices successfully", "all_devices": True}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get the currently authenticated user's profile."""
    return UserResponse.model_validate(current_user)


@router.patch("/profile", response_model=UserResponse)
async def update_profile(
    data: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user profile (full name, avatar)."""
    if data.full_name is not None:
        current_user.full_name = data.full_name.strip()
    if data.avatar_url is not None:
        current_user.avatar_url = data.avatar_url.strip()

    await db.flush()
    await db.commit()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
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
    await db.flush()
    await db.commit()
    return {"message": "Password updated successfully"}


PLAN_LIMITS = {
    "free": {
        "storage_bytes": 500 * 1024 * 1024,        # 500 MB
        "conversions": 50,
        "ai_requests": 20,
    },
    "student": {
        "storage_bytes": 2 * 1024 * 1024 * 1024,   # 2 GB
        "conversions": 200,
        "ai_requests": 100,
    },
    "pro": {
        "storage_bytes": 10 * 1024 * 1024 * 1024,  # 10 GB
        "conversions": 1000,
        "ai_requests": 500,
    },
    "business": {
        "storage_bytes": 50 * 1024 * 1024 * 1024,  # 50 GB
        "conversions": 5000,
        "ai_requests": 2500,
    },
    "enterprise": {
        "storage_bytes": 200 * 1024 * 1024 * 1024, # 200 GB
        "conversions": 50000,
        "ai_requests": 25000,
    },
}


@router.get("/usage", response_model=UserUsageResponse)
async def get_user_usage(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user usage metrics, breakdown by file category, and plan quota limits."""
    plan_key = (current_user.plan or "free").lower()
    limits = PLAN_LIMITS.get(plan_key, PLAN_LIMITS["free"])

    # Query file statistics for current user
    file_stats = await db.execute(
        select(File.category, func.count(File.id), func.coalesce(func.sum(File.file_size), 0))
        .where(File.user_id == current_user.id, File.status != FileStatus.DELETED.value)
        .group_by(File.category)
    )
    rows = file_stats.all()

    files_by_type = {}
    actual_storage_bytes = 0
    total_files = 0
    for cat, count, size_bytes in rows:
        category_name = cat or "other"
        files_by_type[category_name] = count
        total_files += count
        actual_storage_bytes += size_bytes

    # Effective storage is maximum of tracked user storage and calculated sum
    effective_storage = max(current_user.storage_used_bytes or 0, actual_storage_bytes)

    return UserUsageResponse(
        plan=current_user.plan,
        role=current_user.role,
        storage_used_bytes=effective_storage,
        storage_limit_bytes=limits["storage_bytes"],
        ai_requests_used=current_user.ai_requests_used or 0,
        ai_requests_limit=limits["ai_requests"],
        conversions_used=current_user.conversions_used or 0,
        conversions_limit=limits["conversions"],
        total_files=total_files,
        files_by_type=files_by_type,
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
            import logging
            logging.getLogger("docuflow.auth").warning(f"Verification email dispatch notice: {exc}")

    import asyncio
    asyncio.create_task(_dispatch_verification())
    return {"message": "If that email is registered, a verification link has been sent"}


@router.post("/forgot-password", dependencies=[Depends(auth_rate_limiter)])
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
                import logging
                logging.getLogger("docuflow.auth").warning(f"Password reset email dispatch notice: {exc}")

        import asyncio
        asyncio.create_task(_dispatch_reset())

    return {
        "message": "If that email is registered in our system, a password reset link has been dispatched."
    }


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


@router.post("/reset-password", dependencies=[Depends(auth_rate_limiter)])
async def reset_password(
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
    await db.flush()

    logger.info(f"[AUTH] Password reset completed for user_id={user_id}")
    return {
        "message": "Your password has been successfully reset. You may now log in with your new password."
    }
