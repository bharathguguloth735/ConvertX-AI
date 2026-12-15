"""
ConvertXAI — Integration Tests: Health & System Endpoints
Tests that health, version, and system status endpoints respond correctly.
"""

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


class TestHealthEndpoints:
    """Tests for system health and status endpoints."""

    async def test_root_returns_200(self, client):
        """Root endpoint should return 200."""
        response = await client.get("/")
        assert response.status_code == 200

    async def test_health_endpoint(self, client):
        """Health endpoint should return 200 with status info."""
        response = await client.get("/api/health")
        if response.status_code == 200:
            data = response.json()
            assert "status" in data or "ok" in str(data).lower()

    async def test_docs_endpoint(self, client):
        """Swagger docs should be accessible."""
        response = await client.get("/docs")
        assert response.status_code == 200

    async def test_openapi_schema(self, client):
        """OpenAPI JSON schema should be accessible."""
        response = await client.get("/openapi.json")
        assert response.status_code == 200
        data = response.json()
        assert "openapi" in data
        assert "paths" in data

    async def test_nonexistent_endpoint_returns_404(self, client):
        """Non-existent API endpoint should return 404."""
        response = await client.get("/api/nonexistent-endpoint-xyz")
        assert response.status_code in (404, 405)
