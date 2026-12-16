"""
ConvertXAI — FastAPI Dependencies for Authentication
"""

import logging
import uuid
from typing import Optional

from fastapi import Depends, Form, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import SubscriptionPlan, User, UserRole
from app.security.auth import decode_token, hash_password, is_token_blacklisted
from app.security.rate_limiter import extract_client_ip

logger = logging.getLogger("convertxai.security")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
optional_oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def _extract_token_str(*candidates) -> Optional[str]:
    """Extract first non-empty string candidate, safely ignoring FastAPI Query objects."""
    for c in candidates:
        if isinstance(c, str) and c.strip():
            return c.strip()
    return None


async def get_current_user(
    token: Optional[str] = Depends(optional_oauth2),
    token_query: Optional[str] = Query(None, alias="token"),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Dependency: returns the current authenticated user."""
    effective_token = _extract_token_str(token, token_query)
    if not effective_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(effective_token)
        user_id: Optional[str] = payload.get("sub")
        token_type: Optional[str] = payload.get("type")
        jti: Optional[str] = payload.get("jti")
        if not user_id or token_type != "access":
            raise credentials_exception
        if jti and await is_token_blacklisted(jti):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has been revoked",
                headers={"WWW-Authenticate": "Bearer"},
            )
    except JWTError:
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise credentials_exception
    return user


async def get_optional_user(
    token: Optional[str] = Depends(optional_oauth2),
    token_query: Optional[str] = Query(None, alias="token"),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """Dependency: returns current user if authenticated, else None."""
    effective_token = _extract_token_str(token, token_query)
    if not effective_token:
        return None
    try:
        return await get_current_user(token=effective_token, db=db)
    except HTTPException:
        return None


async def get_current_user_or_guest(
    token: Optional[str] = Depends(optional_oauth2),
    token_query: Optional[str] = Query(None, alias="token"),
    auth_token_query: Optional[str] = Query(None, alias="auth_token"),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Dependency: returns current authenticated user, or creates an isolated
    per-session guest user if unauthenticated.

    Each unauthenticated request gets a unique guest identity to prevent
    cross-user data leakage that would occur with a shared guest row.
    """
    effective_token = _extract_token_str(token, auth_token_query, token_query)
    if effective_token:
        try:
            return await get_current_user(token=effective_token, db=db)
        except HTTPException:
            pass

    # Create a unique, isolated guest user per session — never share guest identity
    guest_id = f"guest_{uuid.uuid4().hex[:16]}"
    guest = User(
        id=guest_id,
        email=f"{guest_id}@guest.convertxai.ai",
        username=guest_id,
        hashed_password=hash_password(uuid.uuid4().hex),  # random, unusable password
        full_name="Guest User",
        role=UserRole.USER,
        plan=SubscriptionPlan.FREE,
        is_active=True,
        is_email_verified=False,  # guests should NOT have verified status
    )
    db.add(guest)
    await db.flush()
    return guest


def require_admin(request: Request, current_user: User = Depends(get_current_user)) -> User:
    """
    Dependency: ensures the current user is an admin and restricts access by IP if configured.

    Uses the trusted-proxy-aware extract_client_ip() from rate_limiter to prevent
    IP spoofing via forged X-Forwarded-For headers from untrusted clients.
    """
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )

    import os

    admin_ips = os.environ.get("ADMIN_IP_ALLOWLIST", "*")
    if admin_ips != "*":
        allowed_ips = {ip.strip() for ip in admin_ips.split(",") if ip.strip()}
        # Use the same trusted-proxy-aware IP extraction as rate_limiter
        # This only trusts X-Forwarded-For when the direct client is a known proxy
        client_ip = extract_client_ip(request)

        if client_ip not in allowed_ips:
            logger.warning(
                f"[SECURITY] Blocked admin access from unauthorized IP: {client_ip} for user {current_user.id}"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin access from this IP is restricted",
            )

    return current_user


def require_verified_email(current_user: User = Depends(get_current_user)) -> User:
    """
    Dependency: ensures the authenticated user has verified their email.

    Use this on AI, payment, and premium feature endpoints to prevent
    unverified accounts from accessing sensitive capabilities.
    """
    if not current_user.is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Email verification required. "
                "Please verify your email address to access this feature. "
                "Check your inbox or request a new verification link at /api/auth/resend-verification."
            ),
        )
    return current_user


async def enforce_student_dpdp_consent(
    dpdp_consent: Optional[bool] = Form(None),
    is_under_18: Optional[bool] = Form(False),
    guardian_name: Optional[str] = Form(None),
    guardian_email: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Data Protection Act Sec. 6 & Sec. 9 validation for student verification uploads:
    - Rejects explicit non-consent (`dpdp_consent=False`).
    - Requires verifiable parent/guardian details if applicant declares < 18
      and updates minor tracking safeguards when first declared.
    """
    if dpdp_consent is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit affirmative consent under the Data Protection Act is required to process your Student ID.",
        )

    is_minor = bool(is_under_18) or bool(getattr(current_user, "is_minor_account", False))
    if is_minor:
        if not getattr(current_user, "guardian_consent_verified", False):
            g_name = (guardian_name or "").strip()
            g_email = (guardian_email or "").strip().lower()
            if len(g_name) < 2 or "@" not in g_email or "." not in g_email.split("@")[-1]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Under Data Protection Act Section 9, students under 18 years require verifiable parent or legal guardian name and email consent.",
                )
            current_user.guardian_name = g_name
            current_user.guardian_email = g_email
            current_user.guardian_consent_verified = True
        current_user.is_minor_account = True
        current_user.age_confirmed_18_plus = False
        current_user.analytics_consent = False
        current_user.marketing_consent = False
        await db.commit()
