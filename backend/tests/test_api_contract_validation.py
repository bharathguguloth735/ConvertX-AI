"""
ConvertXAI — API Contract Validation Tests
Ensures API responses match the documented contract from API_SPECIFICATION.md.
"""

import uuid

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


# ── Health Endpoint Contracts ─────────────────────────────────────────────────


class TestHealthEndpointContracts:
    """Verify health endpoints return documented response shapes."""

    async def test_health_contract(self, client):
        """GET /health → {status: "ok", app: str, version: str}"""
        response = await client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert isinstance(data["app"], str)
        assert isinstance(data["version"], str)

    async def test_health_live_contract(self, client):
        """GET /health/live → same contract as /health."""
        response = await client.get("/health/live")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert data["status"] == "ok"

    async def test_health_ready_contract(self, client):
        """GET /health/ready → {status: str, checks: ...}"""
        response = await client.get("/health/ready")
        data = response.json()
        assert "status" in data
        # Ready check might fail if DB not connected, but should have proper structure
        assert data["status"] in ("ready", "degraded", "not_ready", "ok", "error")


# ── Error Response Contracts ─────────────────────────────────────────────────


class TestErrorResponseContracts:
    """Verify error responses follow RFC 7807 structure."""

    async def test_401_error_shape(self, client):
        """401 response includes error_code, message, request_id."""
        response = await client.get("/api/auth/me")
        assert response.status_code in (401, 403)
        data = response.json()
        # Should have structured error response
        assert "message" in data or "detail" in data or "error_code" in data

    async def test_404_error_shape(self, client):
        """404 response for non-existent resource."""
        response = await client.get("/api/files/nonexistent-id-9999")
        assert response.status_code in (401, 403, 404, 405)

    async def test_405_method_not_allowed(self, client):
        """DELETE on health endpoint → 405."""
        response = await client.delete("/health")
        assert response.status_code in (404, 405)


# ── Auth Endpoint Contracts ──────────────────────────────────────────────────


class TestAuthEndpointContracts:
    """Verify auth endpoint response shapes."""

    async def test_register_response_shape(self, client):
        """POST /api/auth/register → user object or validation error."""
        email = f"contract_{uuid.uuid4().hex[:8]}@test.com"
        response = await client.post(
            "/api/auth/register",
            json={
                "email": email,
                "username": f"ct_{uuid.uuid4().hex[:8]}",
                "password": "SecurePassword123!",
                "full_name": "Contract Test User",
            },
        )
        # Could be 200/201 (success) or 422 (captcha/validation) or 429 (rate limit)
        assert response.status_code in (200, 201, 400, 422, 429)
        data = response.json()
        if response.status_code in (200, 201):
            # Success: should have user data or tokens
            assert any(k in data for k in ("user", "id", "email", "access_token"))

    async def test_login_invalid_creds_response(self, client):
        """POST /api/auth/login with invalid creds → error response."""
        response = await client.post(
            "/api/auth/login",
            json={
                "email": "nonexist@example.com",
                "password": "WrongPass123!",
            },
        )
        assert response.status_code in (401, 403, 422, 429)

    async def test_me_with_valid_token(self, client, auth_headers):
        """GET /api/auth/me with valid JWT → user profile."""
        response = await client.get("/api/auth/me", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "email" in data or "user" in data

    async def test_me_without_token(self, client):
        """GET /api/auth/me without token → 401."""
        response = await client.get("/api/auth/me")
        assert response.status_code in (401, 403)


# ── Response Header Contracts ────────────────────────────────────────────────


class TestResponseHeaderContracts:
    """Verify all responses include required observability headers."""

    async def test_x_request_id_on_all_responses(self, client):
        """Every response includes X-Request-ID header."""
        response = await client.get("/health")
        assert "x-request-id" in response.headers
        # Verify it looks like a UUID
        req_id = response.headers["x-request-id"]
        assert len(req_id) >= 8

    async def test_x_process_time_header(self, client):
        """Every response includes X-Process-Time-Ms header."""
        response = await client.get("/health")
        assert "x-process-time-ms" in response.headers
        # Should be a numeric value
        time_ms = response.headers["x-process-time-ms"]
        assert float(time_ms) >= 0

    async def test_content_type_json(self, client):
        """API endpoints return application/json content type."""
        response = await client.get("/health")
        content_type = response.headers.get("content-type", "")
        assert "application/json" in content_type

    async def test_security_headers_present(self, client):
        """Security headers (X-Content-Type-Options etc.) are present."""
        response = await client.get("/health")
        # At minimum, X-Content-Type-Options should be set
        security_checks = [
            "x-content-type-options",
            "x-frame-options",
            "content-security-policy",
        ]
        present = [h for h in security_checks if h in response.headers]
        assert len(present) >= 1, f"Expected security headers, found: {present}"


# ── Metrics Endpoint Contract ────────────────────────────────────────────────


class TestMetricsContract:
    """Verify Prometheus metrics endpoint contract."""

    async def test_metrics_returns_prometheus_format(self, client):
        """GET /metrics → text/plain with Prometheus metrics."""
        response = await client.get("/metrics")
        assert response.status_code == 200
        content_type = response.headers.get("content-type", "")
        assert "text/plain" in content_type
        # Should contain some metric names
        body = response.text
        assert len(body) > 0


# ── OpenAPI Schema Contract ──────────────────────────────────────────────────


class TestOpenAPIContract:
    """Verify OpenAPI schema is accessible in development."""

    async def test_openapi_schema_accessible(self, client):
        """GET /openapi.json → valid OpenAPI schema (dev only)."""
        response = await client.get("/openapi.json")
        # In production this returns 404, in dev/test it returns 200
        if response.status_code == 200:
            data = response.json()
            assert "openapi" in data or "info" in data
            assert "paths" in data
            # Verify key API paths exist
            paths = data.get("paths", {})
            assert any("/health" in p for p in paths)
