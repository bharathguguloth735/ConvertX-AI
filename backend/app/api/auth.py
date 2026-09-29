"""
DocuFlow AI — Authentication API Router
"""
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query, BackgroundTasks
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
import uuid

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
from app.security.rate_limiter import auth_rate_limiter
from app.schemas.auth import (
    RegisterRequest, LoginResponse, UserResponse,
    RefreshRequest, TokenResponse, LogoutRequest,
    UpdateProfileRequest, ChangePasswordRequest, UserUsageResponse,
    ResendVerificationRequest, ForgotPasswordRequest, ResetPasswordRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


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

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Account is deactivated")

    access_token = create_access_token({"sub": user.id})
    refresh_token = create_refresh_token({"sub": user.id})

    # Store session — expires_at is set to JWT refresh token lifetime from settings
    from datetime import timedelta
    session = Session(
        id=str(uuid.uuid4()),
        user_id=user.id,
        refresh_token=refresh_token,
        ip_address=request.client.host if request and request.client else None,
        user_agent=request.headers.get("user-agent") if request else None,
        expires_at=(
            datetime.now(timezone.utc) + timedelta(days=30)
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


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(data: RefreshRequest, db: AsyncSession = Depends(get_db)):
    """Exchange a refresh token for a new access token."""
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
        raise HTTPException(status_code=401, detail="Session not found or expired")

    # Enforce expiry check
    if session.expires_at and session.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        await db.delete(session)
        await db.flush()
        raise HTTPException(status_code=401, detail="Refresh token has expired. Please log in again.")

    access_token = create_access_token({"sub": user_id})
    return TokenResponse(access_token=access_token, token_type="bearer")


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
    Reset user password using a verified token.
    Updates the hashed password and invalidates active sessions.
    """
    payload = decode_password_reset_token(data.token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The password reset link is invalid or has expired. Please request a new one.",
        )

    user_id = payload.get("sub")
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found")

    user.hashed_password = hash_password(data.new_password)
    # Revoke all existing sessions for security
    await db.execute(delete(Session).where(Session.user_id == user.id))
    await db.flush()

    return {
        "message": "Your password has been successfully reset. You may now log in with your new password."
    }
