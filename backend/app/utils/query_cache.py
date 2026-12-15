"""
ConvertXAI — Lightweight Query Result Cache
Uses Redis with an in-memory fallback for caching frequently-read data.
"""

import json
import logging
import time
from typing import Any, Optional

logger = logging.getLogger("convertxai.cache")

# In-memory fallback cache: key -> (value, expires_at)
_memory_cache: dict[str, tuple[Any, float]] = {}


async def cache_get(key: str) -> Optional[Any]:
    """Retrieve a cached value from Redis, falling back to in-memory."""
    try:
        from app.security.rate_limiter import _get_redis_client

        client = await _get_redis_client()
        if client:
            val = await client.get(f"cache:{key}")
            if val:
                return json.loads(val)
    except Exception as e:
        logger.debug(f"Redis cache_get failed ({e}), falling back to in-memory.")

    # In-memory fallback
    entry = _memory_cache.get(key)
    if entry:
        value, expires_at = entry
        if time.time() < expires_at:
            return value
        _memory_cache.pop(key, None)
    return None


async def cache_set(key: str, value: Any, ttl_seconds: int = 300) -> None:
    """Store a value in cache with TTL."""
    try:
        from app.security.rate_limiter import _get_redis_client

        client = await _get_redis_client()
        if client:
            await client.setex(f"cache:{key}", ttl_seconds, json.dumps(value, default=str))
            return
    except Exception as e:
        logger.debug(f"Redis cache_set failed ({e}), falling back to in-memory.")

    # In-memory fallback
    _memory_cache[key] = (value, time.time() + ttl_seconds)


async def cache_delete(key: str) -> None:
    """Invalidate a cached key."""
    _memory_cache.pop(key, None)
    try:
        from app.security.rate_limiter import _get_redis_client

        client = await _get_redis_client()
        if client:
            await client.delete(f"cache:{key}")
    except Exception as e:
        logger.debug(f"Redis cache_delete failed ({e}).")


def purge_expired_memory_cache() -> int:
    """Remove expired entries from the in-memory cache. Returns count purged."""
    now = time.time()
    expired = [k for k, (_, exp) in _memory_cache.items() if now >= exp]
    for k in expired:
        _memory_cache.pop(k, None)
    return len(expired)
