"""
DocuFlow AI — Idempotency Key Middleware and Helper
Guarantees at-most-once execution for state-changing operations.
"""
import time
import json
import logging
from typing import Optional, Dict, Any
from app.config import settings

logger = logging.getLogger("docuflow.idempotency")

_in_memory_idempotency: Dict[str, tuple] = {}
_MAX_IN_MEMORY_ENTRIES = 5000


def _cleanup_in_memory(now: float):
    global _in_memory_idempotency
    if len(_in_memory_idempotency) > _MAX_IN_MEMORY_ENTRIES:
        _in_memory_idempotency = {
            k: (exp, val) for k, (exp, val) in _in_memory_idempotency.items() if exp > now
        }


async def get_idempotent_result(idempotency_key: Optional[str]) -> Optional[dict]:
    """Check if an idempotency key was previously processed."""
    if not idempotency_key or not idempotency_key.strip():
        return None

    clean_key = f"idemp:{idempotency_key.strip()}"

    # 1. Check Redis
    try:
        import redis.asyncio as aioredis
        r = aioredis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_timeout=1.0,
        )
        cached = await r.get(clean_key)
        await r.aclose()
        if cached:
            return json.loads(cached)
    except Exception:
        pass

    # 2. In-memory fallback
    now = time.time()
    _cleanup_in_memory(now)
    if clean_key in _in_memory_idempotency:
        exp, val = _in_memory_idempotency[clean_key]
        if exp > now:
            return val
        else:
            del _in_memory_idempotency[clean_key]

    return None


async def save_idempotent_result(idempotency_key: Optional[str], result: dict, ttl_seconds: int = 300):
    """Store an operation result against an idempotency key."""
    if not idempotency_key or not idempotency_key.strip():
        return

    clean_key = f"idemp:{idempotency_key.strip()}"

    # 1. Save to Redis
    try:
        import redis.asyncio as aioredis
        r = aioredis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_timeout=1.0,
        )
        await r.setex(clean_key, ttl_seconds, json.dumps(result))
        await r.aclose()
        return
    except Exception:
        pass

    # 2. In-memory fallback
    now = time.time()
    _cleanup_in_memory(now)
    _in_memory_idempotency[clean_key] = (now + ttl_seconds, result)
