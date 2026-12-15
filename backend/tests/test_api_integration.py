"""
ConvertXAI — API Integration Tests
Full request lifecycle: HTTP → FastAPI → Database → Response validation.
"""

import pytest
from app.config import settings
from app.main import app
from httpx import ASGITransport, AsyncClient

settings.testing = True


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


class TestHealthEndpoints:
    @pytest.mark.asyncio
    async def test_liveness_probe(self, client):
        resp = await client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["app"] == "ConvertXAI"

    @pytest.mark.asyncio
    async def test_liveness_probe_live(self, client):
        resp = await client.get("/health/live")
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"

    @pytest.mark.asyncio
    async def test_readiness_probe(self, client):
        resp = await client.get("/health/ready")
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_root_endpoint(self, client):
        resp = await client.get("/")
        assert resp.status_code == 200
        data = resp.json()
        assert "app" in data
        assert "version" in data

    @pytest.mark.asyncio
    async def test_metrics_endpoint(self, client):
        resp = await client.get("/metrics")
        assert resp.status_code == 200
        assert "text/plain" in resp.headers.get("content-type", "")


class TestAuthIntegration:
    @pytest.mark.asyncio
    async def test_register_login_flow(self, client):
        import uuid

        email = f"inttest_{uuid.uuid4().hex[:8]}@test.com"
        # Register
        reg_resp = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "username": f"inttest_{uuid.uuid4().hex[:6]}",
                "password": "SecurePass123!",
                "full_name": "Integration Test User",
            },
        )
        assert reg_resp.status_code in (200, 201)

        # Login
        login_resp = await client.post(
            "/api/auth/login",
            json={
                "email": email,
                "password": "SecurePass123!",
            },
        )
        assert login_resp.status_code == 200
        tokens = login_resp.json()
        assert "access_token" in tokens
        assert "refresh_token" in tokens

        # Get profile
        me_resp = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
        assert me_resp.status_code == 200
        assert me_resp.json()["email"] == email

    @pytest.mark.asyncio
    async def test_login_wrong_password(self, client):
        resp = await client.post(
            "/api/auth/login",
            json={
                "email": "nonexistent@test.com",
                "password": "wrong",
            },
        )
        assert resp.status_code in (401, 404)

    @pytest.mark.asyncio
    async def test_protected_endpoint_without_token(self, client):
        resp = await client.get("/api/auth/me")
        assert resp.status_code in (401, 403)


class TestSecurityHeaders:
    @pytest.mark.asyncio
    async def test_security_headers_present(self, client):
        resp = await client.get("/health")
        headers = resp.headers
        assert headers.get("x-content-type-options") == "nosniff"
        assert headers.get("x-frame-options") == "SAMEORIGIN"
        assert "x-request-id" in headers
        assert "content-security-policy" in headers

    @pytest.mark.asyncio
    async def test_request_id_propagation(self, client):
        custom_id = "test-request-id-12345"
        resp = await client.get("/health", headers={"X-Request-ID": custom_id})
        assert resp.headers.get("x-request-id") == custom_id


class TestErrorHandling:
    @pytest.mark.asyncio
    async def test_404_returns_structured_error(self, client):
        resp = await client.get("/api/nonexistent-route-xyz")
        assert resp.status_code == 404
        data = resp.json()
        assert "error_code" in data or "detail" in data

    @pytest.mark.asyncio
    async def test_validation_error_format(self, client):
        resp = await client.post("/api/auth/register", json={})
        assert resp.status_code == 422
        data = resp.json()
        assert "error_code" in data or "detail" in data


class TestAPIVersioning:
    @pytest.mark.asyncio
    async def test_v1_route_mapping(self, client):
        resp = await client.get("/api/v1/auth/me")
        # Should route to /api/auth/me (requires auth, so 401/403)
        assert resp.status_code in (401, 403)
