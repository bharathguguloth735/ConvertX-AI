"""
DocuFlow AI — Hybrid Redis & In-Memory Async Cache Utility
Provides sub-millisecond query result caching with automatic TTL eviction,
transparent Redis-to-memory circuit breaking, and pattern-based cache invalidation.
"""
import time
import json
import logging
from typing import Any, Optional, Dict, Tuple

logger = logging.getLogger("docuflow.cache")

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
            val = await redis.get(f"docuflow:cache:{key}")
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

    saved_in_redis = False
    try:
        from app.security.rate_limiter import _get_redis_client
        redis = await _get_redis_client()
        if redis:
            await redis.set(f"docuflow:cache:{key}", val_json, ex=ttl_seconds)
            saved_in_redis = True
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
            await redis.delete(f"docuflow:cache:{key}")
    except Exception:
        pass
    _memory_cache.pop(key, None)


async def cache_delete_pattern(pattern: str) -> None:
    """Evict all items matching a wildcard pattern."""
    try:
        from app.security.rate_limiter import _get_redis_client
        redis = await _get_redis_client()
        if redis:
            keys = await redis.keys(f"docuflow:cache:{pattern}")
            if keys:
                await redis.delete(*keys)
    except Exception:
        pass

    # Pattern check on memory keys
    import fnmatch
    to_delete = [k for k in _memory_cache if fnmatch.fnmatch(k, pattern)]
    for k in to_delete:
        _memory_cache.pop(k, None)
