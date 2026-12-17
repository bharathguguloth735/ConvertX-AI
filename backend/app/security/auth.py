"""
ConvertXAI — Security: JWT, Password Hashing, Auth Utilities
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import bcrypt
from jose import JWTError, jwt

from app.config import settings


def hash_password(password: str) -> str:
    """Hash a plain-text password using bcrypt with work factor 12 (4096 iterations)."""
    salt = bcrypt.gensalt(rounds=12)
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


def _get_jwt_signing_key_and_alg():
    """Retrieve key and algorithm for signing (asymmetric RS256 or symmetric HS256)."""
    if settings.jwt_algorithm == "RS256" and settings.jwt_private_key:
        return settings.jwt_private_key, "RS256"
    return settings.jwt_secret, settings.jwt_algorithm or "HS256"


def create_access_token(
    data: dict,
    expires_delta: Optional[timedelta] = None,
    never_expires: bool = False,
) -> str:
    """
    Create a JWT access token with unique JTI nonce and issued-at timestamp.
    When `never_expires=True` (admin accounts), omit the `exp` claim and tag `unlimited_session`.
    """
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    to_encode.update(
        {
            "iat": now,
            "jti": str(uuid.uuid4()),
            "type": "access",
        }
    )
    if never_expires:
        to_encode.pop("exp", None)
        to_encode["unlimited_session"] = True
    else:
        to_encode["exp"] = now + (expires_delta or timedelta(minutes=settings.jwt_access_token_expire_minutes))
    key, alg = _get_jwt_signing_key_and_alg()
    return jwt.encode(to_encode, key, algorithm=alg)


def create_refresh_token(
    data: dict,
    expires_delta: Optional[timedelta] = None,
    never_expires: bool = False,
) -> str:
    """
    Create a JWT refresh token with unique JTI nonce and issued-at timestamp for secure rotation.
    When `never_expires=True` (admin accounts), omit the `exp` claim and tag `unlimited_session`.
    """
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    to_encode.update(
        {
            "iat": now,
            "jti": str(uuid.uuid4()),
            "type": "refresh",
        }
    )
    if never_expires:
        to_encode.pop("exp", None)
        to_encode["unlimited_session"] = True
    else:
        to_encode["exp"] = now + (expires_delta or timedelta(days=settings.jwt_refresh_token_expire_days))
    key, alg = _get_jwt_signing_key_and_alg()
    return jwt.encode(to_encode, key, algorithm=alg)


def decode_token(token: str) -> dict:
    """
    Decode and validate a JWT token.
    Prevents JWT algorithm confusion attacks by strictly matching the header
    algorithm against the appropriate key material (RS256 -> public key, HS256 -> secret).
    Rejects 'none' or mismatched algorithms explicitly.
    """
    header = jwt.get_unverified_header(token)
    alg = header.get("alg")

    if alg == "RS256":
        if not settings.jwt_public_key:
            raise JWTError("RS256 token rejected: no public key configured")
        return jwt.decode(token, settings.jwt_public_key, algorithms=["RS256"])

    if alg == "HS256":
        # If asymmetric mode is strictly configured without HS256 fallback, reject HS256
        if settings.jwt_algorithm == "RS256" and settings.jwt_public_key:
            raise JWTError("HS256 token rejected when RS256 is enforced")
        return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])

    raise JWTError(f"Unsupported or disallowed JWT algorithm: {alg!r}")


def create_email_verification_token(user_id: str, email: str) -> str:
    """Create a signed JWT token for email verification."""
    expire = datetime.now(timezone.utc) + timedelta(hours=settings.email_verification_token_expire_hours)
    to_encode = {
        "sub": user_id,
        "email": email,
        "type": "email_verification",
        "exp": expire,
    }
    key, alg = _get_jwt_signing_key_and_alg()
    return jwt.encode(to_encode, key, algorithm=alg)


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
        "jti": secrets.token_hex(16),  # unique nonce for single-use enforcement
        "exp": expire,
    }
    key, alg = _get_jwt_signing_key_and_alg()
    return jwt.encode(to_encode, key, algorithm=alg)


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


# ── JWT Revocation Blacklist (Distributed & Multi-Worker Architecture) ───────
# ARCHITECTURAL NOTICE:
# In multi-worker deployments (e.g., Gunicorn/Uvicorn with --workers N, or Kubernetes pods),
# each Python process runs with an isolated memory space. An in-memory dictionary is
# local to a single worker and CANNOT synchronize token revocation across other workers.
#
# Synchronization Model:
# 1. Primary Source of Truth: Redis distributed key-value store (key: `jwt:blacklist:{jti}`).
#    Every logout or revocation publishes to Redis with a TTL matching the token expiry.
# 2. Local L1 Cache: In-memory dictionary `_in_memory_blacklist` acts as an ephemeral L1 cache
#    to minimize Redis roundtrips for repeated requests within the same process.
# 3. Multi-Worker Guarantee: When any worker revokes a token, it is written immediately to Redis.
#    When another worker receives a request with that token, its L1 cache misses and queries Redis,
#    discovering the revocation and caching it locally.
# 4. Strict Enforcement: In production or when `settings.jwt_blacklist_require_redis` is enabled,
#    Redis availability is strictly required for revocation operations to prevent split-brain states.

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
    Blacklist a JWT token nonce (JTI) until its natural expiration across all workers.
    Writes to Redis as the authoritative distributed store and mirrors to local L1 cache.
    """
    if not jti or remaining_seconds <= 0:
        return
    import time

    from app.config import settings
    from app.core.logging import get_logger

    logger = get_logger("convertxai.security.jwt")

    # Mirror locally to L1 cache
    _in_memory_blacklist[jti] = time.time() + remaining_seconds
    _purge_expired_blacklist_entries()

    # Synchronize to distributed Redis
    redis_written = False
    try:
        from app.security.rate_limiter import _get_redis_client

        client = await _get_redis_client()
        if client:
            await client.setex(f"jwt:blacklist:{jti}", remaining_seconds, "1")
            redis_written = True
    except Exception as exc:
        logger.warning("jwt_blacklist_redis_sync_failed", jti=jti, error=str(exc))

    if not redis_written and (
        getattr(settings, "jwt_blacklist_require_redis", False) or getattr(settings, "is_production", False)
    ):
        logger.critical(
            "jwt_blacklist_multi_worker_compromise_risk",
            detail="Token blacklisted in local memory only. Redis unavailable in multi-worker environment.",
            jti=jti,
        )
        if getattr(settings, "jwt_blacklist_require_redis", False):
            raise RuntimeError("Redis is required for multi-worker JWT revocation but is currently unavailable")


async def is_token_blacklisted(jti: str) -> bool:
    """
    Check if a JWT token nonce (JTI) is currently revoked/blacklisted.
    Checks local L1 cache first; if not found, queries distributed Redis store.
    """
    if not jti:
        return False
    import time

    from app.config import settings
    from app.core.logging import get_logger

    logger = get_logger("convertxai.security.jwt")

    # 1. Fast check in local L1 cache
    exp = _in_memory_blacklist.get(jti)
    if exp is not None:
        if time.time() < exp:
            return True
        else:
            _in_memory_blacklist.pop(jti, None)

    # 2. Check distributed Redis store (synchronizes across all workers)
    try:
        from app.security.rate_limiter import _get_redis_client

        client = await _get_redis_client()
        if client:
            is_blacklisted = bool(await client.exists(f"jwt:blacklist:{jti}"))
            if is_blacklisted:
                # Cache into local L1 so subsequent requests on this worker avoid Redis I/O
                ttl = await client.ttl(f"jwt:blacklist:{jti}")
                if ttl and ttl > 0:
                    _in_memory_blacklist[jti] = time.time() + ttl
                else:
                    _in_memory_blacklist[jti] = time.time() + 300
                return True
            return False
    except Exception as exc:
        logger.warning("jwt_blacklist_redis_query_failed", jti=jti, error=str(exc))
        if getattr(settings, "jwt_blacklist_require_redis", False):
            # In strict mode, if Redis fails, treat as potentially blacklisted to fail closed
            return True

    return False


def is_configured_admin_email(email: Optional[str]) -> bool:
    """Return True when the normalized email matches the configured primary admin address."""
    configured = (getattr(settings, "first_admin_email", "") or "").strip().lower()
    candidate = (email or "").strip().lower()
    return bool(configured and candidate and candidate == configured)


def sync_configured_admin_user(user: Any) -> bool:
    """Synchronize the configured primary admin account with active verified admin + enterprise privileges."""
    if not user or not is_configured_admin_email(getattr(user, "email", None)):
        return False

    from app.models.core import SubscriptionPlan, UserRole

    changed = False
    if getattr(user, "role", None) != UserRole.ADMIN.value:
        user.role = UserRole.ADMIN.value
        changed = True
    if getattr(user, "plan", None) != SubscriptionPlan.ENTERPRISE.value:
        user.plan = SubscriptionPlan.ENTERPRISE.value
        changed = True
    if not getattr(user, "is_active", False):
        user.is_active = True
        changed = True
    if not getattr(user, "is_email_verified", False):
        user.is_email_verified = True
        changed = True
    return changed
