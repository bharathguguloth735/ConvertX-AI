import pytest
import asyncio
import time
from app.utils.cache import cache_get, cache_set, cache_delete, cache_delete_pattern, _memory_cache


@pytest.mark.asyncio
async def test_cache_set_and_get():
    test_key = "test:user:123"
    test_data = {"id": 123, "name": "Alice", "active": True}

    await cache_set(test_key, test_data, ttl_seconds=10)
    retrieved = await cache_get(test_key)

    assert retrieved == test_data


@pytest.mark.asyncio
async def test_cache_delete():
    test_key = "test:delete:key"
    await cache_set(test_key, {"status": "ok"}, ttl_seconds=10)
    assert await cache_get(test_key) == {"status": "ok"}

    await cache_delete(test_key)
    assert await cache_get(test_key) is None


@pytest.mark.asyncio
async def test_cache_ttl_expiration():
    test_key = "test:expiring:key"
    # Set with 1-second TTL
    await cache_set(test_key, {"temp": True}, ttl_seconds=1)
    assert await cache_get(test_key) == {"temp": True}

    # Artificially fast-forward timestamp in memory cache
    if test_key in _memory_cache:
        val_json, _ = _memory_cache[test_key]
        _memory_cache[test_key] = (val_json, time.time() - 1.0)

    # Now retrieval should return None due to TTL expiration
    assert await cache_get(test_key) is None


@pytest.mark.asyncio
async def test_cache_delete_pattern():
    await cache_set("pattern:item:1", 1, ttl_seconds=10)
    await cache_set("pattern:item:2", 2, ttl_seconds=10)
    await cache_set("other:item:3", 3, ttl_seconds=10)

    await cache_delete_pattern("pattern:*")

    assert await cache_get("pattern:item:1") is None
    assert await cache_get("pattern:item:2") is None
    assert await cache_get("other:item:3") == 3
