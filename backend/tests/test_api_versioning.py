"""
ConvertX AI — API Versioning (/api/v1/) Verification Tests
Verifies that all API routes are accessible via /api/v1/ transparent prefix.
"""

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_api_v1_routing_compatibility():
    """Verify that requests made to /api/v1/* are successfully handled by /api/* routes."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Test /api/v1/auth/verify-reset-token with invalid token (should return 400 from auth router, not 404)
        resp = await client.get("/api/v1/auth/verify-reset-token?token=dummy")
        assert resp.status_code == 400

        # 2. Test /api/v1/ratings/summary (GET ratings summary returns 200)
        resp = await client.get("/api/v1/ratings/summary")
        assert resp.status_code == 200

        # 3. Test /api/v1/contact (post without body should fail validation 422, not 404)
        resp = await client.post("/api/v1/contact")
        assert resp.status_code == 422
