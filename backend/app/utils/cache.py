"""
ConvertXAI — Hybrid Redis & In-Memory Async Cache Utility
Provides sub-millisecond query result caching with automatic TTL eviction,
transparent Redis-to-memory circuit breaking, and pattern-based cache invalidation.
"""

import json
import logging
import time
from typing import Any, Dict, Optional, Tuple

logger = logging.getLogger("convertxai.cache")

# In-memory cache fallback: key -> (value_json, expire_timestamp)
_memory_cache: Dict[str, Tuple[str, float]] = {}
_last_purge_time = 0.0


def _purge_expired_memory_entries() -> None:
    """Purge expired entries from in-memory cache to bound memory growth."""
    global _last_purge_time, _memory_cache
    now = time.time()
    if now - _last_purge_time < 60.0:
        return
    _last_purge_time = now
    expired = [k for k, (_, exp) in _memory_cache.items() if exp <= now]
    for k in expired:
        _memory_cache.pop(k, None)


async def cache_get(key: str) -> Optional[Any]:
    """Retrieve item from Redis or in-memory fallback cache."""
    try:
        from app.security.rate_limiter import _get_redis_client

        redis = await _get_redis_client()
        if redis:
            val = await redis.get(f"convertxai:cache:{key}")
            if val is not None:
                return json.loads(val)
    except Exception as e:
        logger.debug(f"Redis cache_get fallback due to: {e}")

    # Fallback to in-memory cache
    _purge_expired_memory_entries()
    entry = _memory_cache.get(key)
    if entry:
        val_json, exp = entry
        if exp > time.time():
            try:
                return json.loads(val_json)
            except Exception:
                return None
        else:
            _memory_cache.pop(key, None)
    return None


async def cache_set(key: str, value: Any, ttl_seconds: int = 60) -> None:
    """Set item in Redis and/or in-memory fallback cache with TTL."""
    try:
        val_json = json.dumps(value)
    except Exception as e:
        logger.warning(f"Failed to JSON serialize cache value for key {key}: {e}")
        return

    try:
        from app.security.rate_limiter import _get_redis_client

        redis = await _get_redis_client()
        if redis:
            await redis.set(f"convertxai:cache:{key}", val_json, ex=ttl_seconds)
    except Exception as e:
        logger.debug(f"Redis cache_set fallback due to: {e}")

    # Always populate in-memory fallback or when Redis is unavailable
    _purge_expired_memory_entries()
    _memory_cache[key] = (val_json, time.time() + ttl_seconds)


async def cache_delete(key: str) -> None:
    """Evict item from both Redis and in-memory fallback cache."""
    try:
        from app.security.rate_limiter import _get_redis_client

        redis = await _get_redis_client()
        if redis:
            await redis.delete(f"convertxai:cache:{key}")
    except Exception:
        pass
    _memory_cache.pop(key, None)


async def cache_delete_pattern(pattern: str) -> None:
    """Evict all items matching a wildcard pattern."""
    try:
        from app.security.rate_limiter import _get_redis_client

        redis = await _get_redis_client()
        if redis:
            keys = await redis.keys(f"convertxai:cache:{pattern}")
            if keys:
                await redis.delete(*keys)
    except Exception:
        pass

    # Pattern check on memory keys
    import fnmatch

    to_delete = [k for k in _memory_cache if fnmatch.fnmatch(k, pattern)]
    for k in to_delete:
        _memory_cache.pop(k, None)


from functools import wraps


def cached(ttl_seconds: int = 60, prefix: str = ""):
    """
    Decorator to declaratively cache async function results in Redis with in-memory fallback.
    Automatically serializes cacheable arguments while skipping DB sessions and request contexts.
    """

    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            key_parts = [prefix or func.__name__]
            for arg in args:
                if (
                    not hasattr(arg, "execute")
                    and not hasattr(arg, "_sa_instance_state")
                    and not hasattr(arg, "client")
                ):
                    key_parts.append(str(arg))
            for k, v in sorted(kwargs.items()):
                if k not in ("db", "session", "request", "_", "current_user") and not hasattr(v, "execute"):
                    key_parts.append(f"{k}={v}")
            cache_key = ":".join(key_parts)

            cached_val = await cache_get(cache_key)
            if cached_val is not None:
                return cached_val

            result = await func(*args, **kwargs)
            if result is not None:
                await cache_set(cache_key, result, ttl_seconds=ttl_seconds)
            return result

        return wrapper

    return decorator
