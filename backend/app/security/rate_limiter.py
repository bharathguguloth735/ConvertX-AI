"""
ConvertXAI — Distributed API Rate Limiter
Supports Redis sliding-window with automatic in-memory fallback.
"""

import ipaddress
import logging
import time
from collections import defaultdict
from typing import List

from fastapi import HTTPException, Request, WebSocketException, status
from fastapi.responses import JSONResponse
from starlette.requests import HTTPConnection

from app.config import settings

try:
    from slowapi import Limiter
    from slowapi.errors import RateLimitExceeded
    from slowapi.middleware import SlowAPIMiddleware

    SLOWAPI_AVAILABLE = True
except ImportError:
    SLOWAPI_AVAILABLE = False
    Limiter = None
    RateLimitExceeded = HTTPException  # type: ignore[misc, assignment]
    SlowAPIMiddleware = None  # type: ignore[assignment, misc]


def custom_rate_limit_exceeded_handler(request: Request, exc: Exception):
    """Safe exception handler for RateLimitExceeded that protects against non-standard exceptions."""
    detail = getattr(exc, "detail", str(exc) if str(exc) else "Too many requests. Please try again shortly.")
    return JSONResponse(
        status_code=429,
        content={"detail": f"Rate limit exceeded: {detail}"},
        headers={"Retry-After": "60"},
    )


logger = logging.getLogger("convertxai.ratelimit")

# Private and local subnet ranges for trusted reverse proxies (Docker / Nginx / Load Balancer)
TRUSTED_PROXY_NETWORKS: List[ipaddress.IPv4Network | ipaddress.IPv6Network] = [
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("fc00::/7"),
]


def is_trusted_proxy(ip_str: str) -> bool:
    """Verify if direct incoming connection is from a trusted reverse proxy."""
    try:
        ip = ipaddress.ip_address(ip_str)
        return any(ip in net for net in TRUSTED_PROXY_NETWORKS)
    except ValueError:
        return False


def _parse_valid_ip(candidate: str | None) -> str | None:
    """Validate and normalize an IPv4/IPv6 literal, returning None for malformed values."""
    if not candidate:
        return None
    cleaned = candidate.strip()
    if not cleaned:
        return None
    try:
        return str(ipaddress.ip_address(cleaned))
    except ValueError:
        return None


def extract_client_ip(request: HTTPConnection) -> str:
    """
    Safely extract client IP address.
    Only trusts forwarding headers if the direct client is a trusted proxy, and
    walks X-Forwarded-For from right to left to prevent leftmost header spoofing.
    Supports both HTTP Request and WebSocket HTTPConnection objects.
    """
    direct_host = request.client.host if request.client else "unknown"

    if is_trusted_proxy(direct_host):
        cf_ip = _parse_valid_ip(request.headers.get("CF-Connecting-IP"))
        if cf_ip:
            return cf_ip
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            valid_ips = [parsed for part in forwarded.split(",") if (parsed := _parse_valid_ip(part))]
            if valid_ips:
                for ip_str in reversed(valid_ips):
                    if not is_trusted_proxy(ip_str):
                        return ip_str
                return valid_ips[0]
        real_ip = _parse_valid_ip(request.headers.get("X-Real-IP"))
        if real_ip:
            return real_ip

    return direct_host


_redis_client = None
_last_redis_check = 0.0
_redis_available = False


async def _get_redis_client():
    global _redis_client, _last_redis_check, _redis_available
    now = time.time()
    # Circuit breaker: if Redis was recently unreachable, fast-fail to in-memory for 30s
    if not _redis_available and (now - _last_redis_check < 30.0):
        return None

    if _redis_available and _redis_client:
        return _redis_client

    _last_redis_check = now
    try:
        import redis.asyncio as aioredis

        client = aioredis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_timeout=0.3,
            socket_connect_timeout=0.3,
        )
        await client.ping()
        _redis_client = client
        _redis_available = True
        return _redis_client
    except Exception as e:
        logger.debug(f"Redis rate limiter unavailable ({e}), using in-memory fallback.")
        _redis_client = None
        _redis_available = False
        return None


class RateLimiter:
    """
    Sliding-window rate limiter.
    Primary: Atomic Redis sorted sets.
    Fallback: Thread-safe in-memory sliding log.
    """

    # Maximum number of unique IPs kept in the in-memory fallback dict.
    # Prevents unbounded memory growth during DDoS with many unique source IPs.
    _MAX_IN_MEMORY_KEYS = 10_000

    def __init__(self, requests_per_minute: int = 15, prefix: str = "default", window_seconds: int = 60):
        self.requests_per_minute = requests_per_minute
        self.prefix = prefix
        self.window_seconds = window_seconds
        self.in_memory_requests = defaultdict(list)

    async def __call__(self, request: HTTPConnection):
        # Safely extract client IP with proxy verification
        client_ip = extract_client_ip(request)

        now = time.time()
        window_start = now - self.window_seconds

        # Attempt Redis sliding window with circuit breaker
        client = await _get_redis_client()
        if client:
            try:
                key = f"rl:{self.prefix}:{client_ip}"
                async with client.pipeline(transaction=True) as pipe:
                    pipe.zremrangebyscore(key, 0, window_start)
                    pipe.zcard(key)
                    pipe.zadd(key, {f"{now}:{time.time_ns()}": now})
                    pipe.expire(key, self.window_seconds + 5)
                    results = await pipe.execute()

                current_count = results[1]
                if current_count >= self.requests_per_minute:
                    if hasattr(request, "client_state"):  # WebSocket connection indicator
                        raise WebSocketException(
                            code=status.WS_1008_POLICY_VIOLATION,
                            reason=f"Too many requests ({self.prefix}). Please try again in {self.window_seconds}s.",
                        )
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail=f"Too many requests ({self.prefix}). Please try again in {self.window_seconds}s.",
                        headers={"Retry-After": str(self.window_seconds)},
                    )
                return
            except (HTTPException, WebSocketException):
                raise
            except Exception as e:
                global _redis_available
                _redis_available = False
                logger.debug(f"Redis rate limiter failed ({e}), falling back to in-memory.")

        # In-memory sliding window fallback
        self.in_memory_requests[client_ip] = [t for t in self.in_memory_requests[client_ip] if t > window_start]

        if len(self.in_memory_requests[client_ip]) >= self.requests_per_minute:
            if hasattr(request, "client_state"):  # WebSocket connection indicator
                raise WebSocketException(
                    code=status.WS_1008_POLICY_VIOLATION,
                    reason=f"Too many requests ({self.prefix}). Please try again shortly.",
                )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many requests ({self.prefix}). Please try again shortly.",
                headers={"Retry-After": str(self.window_seconds)},
            )

        self.in_memory_requests[client_ip].append(now)

        # Evict oldest keys when the dict grows beyond the safety cap to prevent OOM.
        # This can happen during a DDoS flood with many unique source IPs.
        if len(self.in_memory_requests) > self._MAX_IN_MEMORY_KEYS:
            # Evict enough oldest keys to bring the dict back within the safety cap
            cutoff_count = max(self._MAX_IN_MEMORY_KEYS // 10, len(self.in_memory_requests) - self._MAX_IN_MEMORY_KEYS)
            oldest_keys = sorted(
                self.in_memory_requests,
                key=lambda k: self.in_memory_requests[k][-1] if self.in_memory_requests[k] else 0,
            )[:cutoff_count]
            for k in oldest_keys:
                del self.in_memory_requests[k]


# ── IMPORTANT: Multi-Worker Caveat ────────────────────────────────────────────
# The in-memory fallback (defaultdict) is NOT shared across processes.
# When running with multiple Uvicorn workers (e.g. `uvicorn --workers 4`),
# each worker maintains its own counter, allowing up to (limit × workers) RPM.
# This is safe ONLY in development or when Redis is always available.
# In production: ensure Redis is reachable so the distributed limiter is used.
# ──────────────────────────────────────────────────────────────────────────────

# Standard rate limiters
standard_rate_limiter = RateLimiter(requests_per_minute=60, prefix="std")
auth_rate_limiter = RateLimiter(requests_per_minute=12, prefix="auth")
upload_rate_limiter = RateLimiter(requests_per_minute=25, prefix="upload")
social_rate_limiter = RateLimiter(requests_per_minute=15, prefix="social")
ai_rate_limiter = RateLimiter(requests_per_minute=30, prefix="ai")
jobs_rate_limiter = RateLimiter(requests_per_minute=60, prefix="jobs")


def _get_limiter_storage_uri() -> str:
    """Return storage URI for SlowAPI Limiter (Redis in prod/staging, memory fallback in test or when offline)."""
    if getattr(settings, "testing", False) or getattr(settings, "app_env", "") == "testing":
        return "memory://"
    redis_url = getattr(settings, "redis_url", "")
    if redis_url and "redis://" in redis_url:
        try:
            import redis

            r = redis.from_url(redis_url, socket_connect_timeout=0.2, socket_timeout=0.2)
            r.ping()
            return redis_url
        except Exception:
            logger.info("Redis unreachable for SlowAPI; falling back to memory:// storage.")
            return "memory://"
    return "memory://"


if SLOWAPI_AVAILABLE and Limiter is not None:
    limiter = Limiter(
        key_func=extract_client_ip,
        default_limits=["120/minute"],
        storage_uri=_get_limiter_storage_uri(),
        strategy="moving-window",
        headers_enabled=True,
    )
else:
    limiter = None
