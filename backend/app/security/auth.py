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


# ── JWT Revocation Blacklist ──────────────────────────────────────────────────

_in_memory_blacklist: dict[str, float] = {}
_last_blacklist_purge: float = 0.0


def _purge_expired_blacklist_entries() -> None:
    """Evict expired entries from the in-memory blacklist to prevent unbounded growth."""
    global _last_blacklist_purge
    import time
    now = time.time()
    # Only purge at most once per 60 seconds
    if now - _last_blacklist_purge < 60:
        return
    _last_blacklist_purge = now
    expired_keys = [k for k, exp in _in_memory_blacklist.items() if now >= exp]
    for k in expired_keys:
        _in_memory_blacklist.pop(k, None)


async def blacklist_token(jti: str, remaining_seconds: int) -> None:
    """
    Blacklist a JWT token nonce (JTI) until its natural expiration.
    Uses Redis with an in-memory fallback.
    """
    if not jti or remaining_seconds <= 0:
        return
    import time
    _in_memory_blacklist[jti] = time.time() + remaining_seconds
    _purge_expired_blacklist_entries()
    try:
        from app.security.rate_limiter import _get_redis_client
        client = await _get_redis_client()
        if client:
            await client.setex(f"jwt:blacklist:{jti}", remaining_seconds, "1")
    except Exception:
        pass


async def is_token_blacklisted(jti: str) -> bool:
    """
    Check if a JWT token nonce (JTI) is currently revoked/blacklisted.
    """
    if not jti:
        return False
    import time
    exp = _in_memory_blacklist.get(jti)
    if exp is not None:
        if time.time() < exp:
            return True
        else:
            _in_memory_blacklist.pop(jti, None)

    try:
        from app.security.rate_limiter import _get_redis_client
        client = await _get_redis_client()
        if client:
            return bool(await client.exists(f"jwt:blacklist:{jti}"))
    except Exception:
        pass
    return False

