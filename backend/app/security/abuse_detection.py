"""
ConvertXAI — IP Abuse Detection & Geo-blocking Guard Middleware
Provides real-time protection against:
1. Administratively banned IPs (synchronized from database `ip_bans` table)
2. Malicious exploit/honeypot path probing (e.g., /.env, /.git, /wp-admin)
3. Credential stuffing / rapid 4xx burst automated attacks
4. Geographic territory restrictions via Cloudflare / CDN geo headers
"""

import time
from collections import defaultdict
from typing import Dict, List, Set

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.config import settings
from app.core.logging import get_logger
from app.security.rate_limiter import extract_client_ip

logger = get_logger("convertxai.security.abuse")

# Honeypot / exploit paths that trigger immediate IP quarantine
EXPLOIT_HONEYPOT_PATHS: Set[str] = {
    "/.env",
    "/.git",
    "/.git/config",
    "/wp-admin",
    "/wp-login.php",
    "/phpmyadmin",
    "/xmlrpc.php",
    "/etc/passwd",
    "/.aws",
    "/.ssh",
    "/cgi-bin",
    "/server-status",
    "/.well-known/security.txt.bak",
}

# Whitelist loopback / internal healthcheck hosts from automated quarantine
INTERNAL_LOOPBACK_IPS: Set[str] = {"127.0.0.1", "::1", "localhost", "testclient"}

# Cache for administratively banned IPs
_db_banned_ips: Set[str] = set()
_manual_banned_ips: Set[str] = set()
_banned_ips_last_refresh: float = 0.0

# In-memory quarantine for detected abusive IPs (ip -> unban_timestamp)
_quarantined_ips: Dict[str, float] = {}

# Sliding window of 4xx errors per IP: ip -> list of timestamps
_recent_4xx_errors: Dict[str, List[float]] = defaultdict(list)


def reset_abuse_detection_state() -> None:
    """Reset all in-memory caches, quarantine tables, and error histories (useful for tests)."""
    global _db_banned_ips, _manual_banned_ips, _banned_ips_last_refresh
    _db_banned_ips.clear()
    _manual_banned_ips.clear()
    _quarantined_ips.clear()
    _recent_4xx_errors.clear()
    _banned_ips_last_refresh = 0.0


def invalidate_banned_ips_cache() -> None:
    """Force refresh of banned IP cache on next incoming request."""
    global _banned_ips_last_refresh
    _banned_ips_last_refresh = 0.0


def add_banned_ip_to_cache(ip: str) -> None:
    """Immediately add an IP to the active cache without waiting for DB sync."""
    _manual_banned_ips.add(ip.strip())


def remove_banned_ip_from_cache(ip: str) -> None:
    """Immediately remove an IP from the active cache and quarantine."""
    cleaned = ip.strip()
    _manual_banned_ips.discard(cleaned)
    _db_banned_ips.discard(cleaned)
    _quarantined_ips.pop(cleaned, None)


async def _refresh_banned_ips_if_needed() -> None:
    """Refresh the banned IPs set from the database if cache TTL has expired."""
    global _db_banned_ips, _banned_ips_last_refresh
    now = time.time()
    # Refresh cache every 60 seconds
    if now - _banned_ips_last_refresh < 60:
        return

    _banned_ips_last_refresh = now
    try:
        from sqlalchemy import select

        from app.database import AsyncSessionLocal
        from app.models.core import IPBan

        async with AsyncSessionLocal() as session:
            result = await session.execute(select(IPBan.ip_address))
            _db_banned_ips = {row[0].strip() for row in result.all() if row[0]}
    except Exception as exc:
        logger.warning("ip_ban_cache_refresh_failed", error=str(exc))


def is_ip_banned(ip: str) -> bool:
    """Check if an IP address is banned administratively."""
    return ip in _db_banned_ips or ip in _manual_banned_ips


def is_ip_quarantined(ip: str) -> bool:
    """Check if an IP is currently under temporary abuse quarantine."""
    now = time.time()
    unban_time = _quarantined_ips.get(ip)
    if unban_time is not None:
        if now < unban_time:
            return True
        else:
            _quarantined_ips.pop(ip, None)
    return False


def quarantine_ip(ip: str, duration_seconds: int, reason: str) -> None:
    """Quarantine an abusive IP address for a specified duration."""
    if ip in INTERNAL_LOOPBACK_IPS:
        logger.info("loopback_ip_quarantine_skipped", ip=ip, reason=reason)
        return
    now = time.time()
    _quarantined_ips[ip] = now + duration_seconds
    logger.warning("ip_quarantined", ip=ip, duration_seconds=duration_seconds, reason=reason)


def record_client_error(ip: str) -> bool:
    """
    Record a 4xx error for an IP. Returns True if the IP should be quarantined
    for exceeding the abuse threshold.
    """
    if ip in INTERNAL_LOOPBACK_IPS:
        return False
    now = time.time()
    timestamps = _recent_4xx_errors[ip]
    # Prune timestamps older than 60 seconds
    cutoff = now - 60.0
    _recent_4xx_errors[ip] = [ts for ts in timestamps if ts >= cutoff] + [now]

    threshold = getattr(settings, "abuse_threshold_4xx_per_minute", 30)
    if len(_recent_4xx_errors[ip]) >= threshold:
        duration = getattr(settings, "abuse_ban_duration_seconds", 900)
        quarantine_ip(ip, duration, f"Exceeded {threshold} 4xx errors per minute")
        _recent_4xx_errors.pop(ip, None)
        return True
    return False


class IPAbuseAndGeoGuardMiddleware(BaseHTTPMiddleware):
    """
    Defensive security middleware enforcing:
    1. Permanent IP bans
    2. Automated honeypot exploit probe detection
    3. Rolling 4xx error burst quarantine
    4. Geographic location blocking
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path

        # Extract client IP using trusted-proxy-aware extraction (prevents X-Forwarded-For spoofing)
        client_ip = extract_client_ip(request)

        # 1. Check Exploit Honeypot Path Probing
        normalized_path = path.lower()
        for honeypot in EXPLOIT_HONEYPOT_PATHS:
            if normalized_path == honeypot or normalized_path.startswith(f"{honeypot}/"):
                duration = getattr(settings, "abuse_ban_duration_seconds", 900)
                quarantine_ip(client_ip, duration, f"Exploit honeypot probed: {path}")
                logger.critical("exploit_probe_detected", ip=client_ip, path=path)
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Access denied: Malicious path probe detected", "code": "EXPLOIT_PROBE_BLOCKED"},
                )

        # 2. Check Database IP Ban & Active Quarantine
        await _refresh_banned_ips_if_needed()
        if is_ip_banned(client_ip) or is_ip_quarantined(client_ip):
            logger.warning("banned_ip_rejected", ip=client_ip, path=path)
            return JSONResponse(
                status_code=403,
                content={"detail": "Your IP address has been administratively restricted", "code": "IP_BANNED"},
            )

        # 3. Geo-Blocking Protection
        if getattr(settings, "geo_blocking_enabled", False):
            country_code = (
                (
                    request.headers.get("CF-IPCountry")
                    or request.headers.get("X-Geo-Country")
                    or request.headers.get("X-Country-Code")
                    or ""
                )
                .strip()
                .upper()
            )

            blocked = [c.upper() for c in getattr(settings, "blocked_countries", [])]
            allowed = [c.upper() for c in getattr(settings, "allowed_countries", [])]

            if country_code:
                if country_code in blocked:
                    logger.warning("geoblock_rejected", ip=client_ip, country=country_code, rule="blocked_country")
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Access forbidden from this geographic region", "code": "GEO_BLOCKED"},
                    )
                if allowed and country_code not in allowed:
                    logger.warning("geoblock_rejected", ip=client_ip, country=country_code, rule="not_in_allowed")
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Access forbidden from this geographic region", "code": "GEO_BLOCKED"},
                    )

        # Execute downstream handlers
        response = await call_next(request)

        # 4. Track 4xx Error Spikes for Automated Abuse Detection
        if getattr(settings, "abuse_detection_enabled", True) and response.status_code >= 400:
            # Exclude standard 404s for common frontend static assets
            if not (
                response.status_code == 404 and (path.endswith(".png") or path.endswith(".ico") or path.endswith(".js"))
            ):
                record_client_error(client_ip)

        return response
