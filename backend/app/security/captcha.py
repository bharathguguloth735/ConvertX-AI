"""
ConvertXAI — CAPTCHA Verification Module (Security Essential #19)
Server-side Cloudflare Turnstile token verification for public-facing forms.

Cloudflare Turnstile is a free, privacy-friendly CAPTCHA alternative that
protects registration, password reset, and contact forms from automated bots.

Usage:
    from app.security.captcha import verify_captcha_dependency

    @router.post("/register", dependencies=[Depends(verify_captcha_dependency)])
    async def register(...):
        ...

Environment Variables:
    TURNSTILE_SECRET_KEY  — Server-side secret from Cloudflare Dashboard
    TURNSTILE_ENABLED     — Set to "false" to disable in development (default: true in prod)
"""

import logging
from typing import Optional

import httpx
from fastapi import HTTPException, Request, status

from app.config import settings

logger = logging.getLogger("convertxai.security.captcha")

# Cloudflare Turnstile verification endpoint
_TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


async def verify_turnstile_token(
    token: str,
    remote_ip: Optional[str] = None,
) -> bool:
    """
    Verify a Cloudflare Turnstile token server-side.

    Args:
        token: The cf-turnstile-response token from the frontend widget
        remote_ip: Optional client IP for additional verification

    Returns:
        True if the token is valid, False otherwise
    """
    secret_key = getattr(settings, "turnstile_secret_key", "")
    if not secret_key:
        logger.debug("[CAPTCHA] No Turnstile secret key configured — skipping verification")
        return True

    payload = {
        "secret": secret_key,
        "response": token,
    }
    if remote_ip:
        payload["remoteip"] = remote_ip

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(_TURNSTILE_VERIFY_URL, data=payload)
            result = resp.json()

        if result.get("success"):
            return True

        error_codes = result.get("error-codes", [])
        logger.warning(f"[CAPTCHA] Turnstile verification failed: {error_codes}")
        return False

    except httpx.TimeoutException:
        logger.error("[CAPTCHA] Turnstile verification timed out — allowing request (fail-open)")
        return True
    except Exception as e:
        logger.error(f"[CAPTCHA] Turnstile verification error: {e} — allowing request (fail-open)")
        return True


async def verify_captcha_dependency(request: Request) -> None:
    """
    FastAPI dependency: Extracts and verifies the Turnstile token from the request.

    The token is expected in:
      1. JSON body field: "captcha_token" or "cf_turnstile_response"
      2. Form field: "cf-turnstile-response"
      3. Header: "X-Captcha-Token"

    In development mode or when TURNSTILE_ENABLED=false, verification is skipped.
    """
    # Skip CAPTCHA in development or when explicitly disabled
    captcha_enabled = getattr(settings, "turnstile_enabled", True)
    if not captcha_enabled:
        return
    if getattr(settings, "app_env", "development") == "development":
        return
    if getattr(settings, "testing", False):
        return

    secret_key = getattr(settings, "turnstile_secret_key", "")
    if not secret_key:
        # No secret key configured — skip silently
        return

    token: Optional[str] = None

    # 1. Check header first (preferred for API clients)
    token = request.headers.get("X-Captcha-Token")

    # 2. Try JSON body
    if not token:
        try:
            body = await request.json()
            token = body.get("captcha_token") or body.get("cf_turnstile_response") or body.get("turnstile_token")
        except Exception:
            pass

    # 3. Try form data
    if not token:
        try:
            form = await request.form()
            token = form.get("cf-turnstile-response")
        except Exception:
            pass

    if not token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "CAPTCHA verification required. Please complete the security check. "
                "Include 'captcha_token' in the request body or 'X-Captcha-Token' header."
            ),
        )

    # Extract client IP for additional verification
    from app.security.rate_limiter import extract_client_ip

    client_ip = extract_client_ip(request)

    is_valid = await verify_turnstile_token(token, remote_ip=client_ip)
    if not is_valid:
        logger.warning(f"[CAPTCHA] Failed Turnstile verification from IP {client_ip}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CAPTCHA verification failed. Please try again.",
        )
