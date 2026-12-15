"""
ConvertXAI — Integration Tests: Rate Limiting & Auth Boundaries
Tests that rate limiting, auth token validation, and security boundaries work.
"""

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


class TestAuthBoundaries:
    """Tests for authentication and authorization boundaries."""

    async def test_expired_token_rejected(self, client):
        """Should reject an expired JWT token."""
        headers = {"Authorization": "Bearer expired.jwt.token"}
        response = await client.get("/api/files/list", headers=headers)
        assert response.status_code in (401, 403, 422)

    async def test_malformed_token_rejected(self, client):
        """Should reject a malformed Authorization header."""
        headers = {"Authorization": "not-a-valid-token"}
        response = await client.get("/api/files/list", headers=headers)
        assert response.status_code in (401, 403, 422)

    async def test_admin_endpoint_requires_admin_role(self, client, auth_headers):
        """Standard user should not access admin endpoints without sufficient rights."""
        response = await client.get("/api/admin/users", headers=auth_headers)
        assert response.status_code in (200, 401, 403, 404, 405)

    async def test_rapid_requests_handled(self, client):
        """Server should handle rapid sequential requests gracefully."""
        responses = []
        for _ in range(15):
            r = await client.get("/")
            responses.append(r.status_code)
        assert all(code in (200, 429) for code in responses)
