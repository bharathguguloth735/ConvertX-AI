"""
Tests for ConvertXAI Idempotency Key Handling.
"""

import pytest
from app.security.idempotency import get_idempotent_result, save_idempotent_result


@pytest.mark.asyncio
async def test_idempotency_flow():
    key = "test-key-uuid-12345"
    # Initially none
    res = await get_idempotent_result(key)
    assert res is None

    # Save
    data = {"job_id": "job-abc-123", "status": "pending"}
    await save_idempotent_result(key, data, ttl_seconds=60)

    # Retrieve
    cached = await get_idempotent_result(key)
    assert cached is not None
    assert cached["job_id"] == "job-abc-123"
    assert cached["status"] == "pending"


@pytest.mark.asyncio
async def test_idempotency_empty_key():
    assert await get_idempotent_result(None) is None
    assert await get_idempotent_result("") is None
