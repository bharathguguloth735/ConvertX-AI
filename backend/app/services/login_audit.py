"""
ConvertXAI — Login Attempt & Authentication Audit Helper
Persists successful, failed, and locked login attempts independently of request
transaction rollbacks (so HTTP 401/400/429 rejections are still recorded).
"""

import logging
import uuid
from typing import Optional

from fastapi import Request

from app.database import AsyncSessionLocal
from app.models.core import LoginAttempt

logger = logging.getLogger("convertxai.login_audit")


def extract_client_ip(request: Optional[Request]) -> Optional[str]:
    """Extract the client's IP address, respecting X-Forwarded-For when present."""
    if not request:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop[:50]
    if request.client and request.client.host:
        return str(request.client.host)[:50]
    return None


def extract_user_agent(request: Optional[Request]) -> Optional[str]:
    """Extract and bound the User-Agent string from the incoming request."""
    if not request:
        return None
    ua = request.headers.get("user-agent")
    return str(ua)[:500] if ua else None


async def record_login_attempt(
    *,
    identifier: str,
    status: str,
    auth_method: str = "password",
    user_id: Optional[str] = None,
    failure_reason: Optional[str] = None,
    request: Optional[Request] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> None:
    """Persist a login event (never store raw passwords or tokens)."""
    safe_identifier = (identifier or "unknown").strip()[:255] or "unknown"
    resolved_ip = (ip_address[:50] if ip_address else None) or extract_client_ip(request)
    resolved_ua = (user_agent[:500] if user_agent else None) or extract_user_agent(request)

    try:
        async with AsyncSessionLocal() as log_db:
            log_db.add(
                LoginAttempt(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    identifier=safe_identifier,
                    auth_method=(auth_method or "password")[:30],
                    status=status[:20],
                    failure_reason=failure_reason[:120] if failure_reason else None,
                    ip_address=resolved_ip,
                    user_agent=resolved_ua,
                )
            )
            await log_db.commit()
    except Exception as exc:
        logger.warning("Failed to persist login attempt for %s: %s", safe_identifier, exc)
