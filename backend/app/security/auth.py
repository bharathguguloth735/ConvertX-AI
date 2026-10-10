"""
DocuFlow AI — Security: JWT, Password Hashing, Auth Utilities
"""
from datetime import datetime, timedelta, timezone
from typing import Optional
import bcrypt
from jose import JWTError, jwt

from app.config import settings


def hash_password(password: str) -> str:
    """Hash a plain-text password using bcrypt."""
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain-text password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except Exception:
        return False


import uuid


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create a JWT access token with unique JTI nonce and issued-at timestamp."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.jwt_access_token_expire_minutes)
    )
    to_encode.update({
        "exp": expire,
        "iat": now,
        "jti": str(uuid.uuid4()),
        "type": "access",
    })
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_refresh_token(data: dict) -> str:
    """Create a JWT refresh token with unique JTI nonce and issued-at timestamp for secure rotation."""
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=settings.jwt_refresh_token_expire_days)
    to_encode.update({
        "exp": expire,
        "iat": now,
        "jti": str(uuid.uuid4()),
        "type": "refresh",
    })
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    """Decode and validate a JWT token. Raises JWTError on failure."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


def create_email_verification_token(user_id: str, email: str) -> str:
    """Create a signed JWT token for email verification."""
    expire = datetime.now(timezone.utc) + timedelta(hours=settings.email_verification_token_expire_hours)
    to_encode = {
        "sub": user_id,
        "email": email,
        "type": "email_verification",
        "exp": expire,
    }
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_email_verification_token(token: str) -> Optional[dict]:
    """Decode and validate an email verification token."""
    try:
        payload = decode_token(token)
        if payload.get("type") != "email_verification":
            return None
        return payload
    except JWTError:
        return None


# ── Password Reset Tokens ──────────────────────────────────────────────────────

PASSWORD_RESET_EXPIRE_MINUTES = 30


def create_password_reset_token(user_id: str, email: str) -> str:
    """
    Create a short-lived JWT token (30 min) for password reset.
    Includes a random `jti` (JWT ID) for single-use nonce enforcement in Redis.
    """
    import secrets
    expire = datetime.now(timezone.utc) + timedelta(minutes=PASSWORD_RESET_EXPIRE_MINUTES)
    to_encode = {
        "sub": user_id,
        "email": email,
        "type": "password_reset",
        "jti": secrets.token_hex(16),   # unique nonce for single-use enforcement
        "exp": expire,
    }
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_password_reset_token(token: str) -> Optional[dict]:
    """
    Decode and validate a password reset token.
    Returns the payload dict if valid, or None if expired / invalid / wrong type.
    """
    try:
        payload = decode_token(token)
        if payload.get("type") != "password_reset":
            return None
        return payload
    except JWTError:
        return None
