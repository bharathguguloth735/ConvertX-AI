"""
ConvertX AI — Comprehensive API Versioning Test Suite
Validates:
1. /api/v1/* transparent proxy routing to /api/* handlers
2. /api/v2/* native versioned endpoints ({data, meta, links} envelopes + keyset/cursor pagination)
3. RFC 8594 Lifecycle Headers (Deprecation, Sunset, Link, X-API-Version, X-API-Supported-Versions)
4. V2 RBAC enforcement on /api/v2/jobs and /api/v2/audit/*
5. Content negotiation and structured RFC 7807 / RFC 9457 error response consistency
"""

import pytest
import pytest_asyncio
from app.database import create_tables
from app.main import app
from app.middleware.version_routing import SUNSET_HTTP_DATE_V1
from httpx import ASGITransport, AsyncClient


@pytest_asyncio.fixture(autouse=True)
async def ensure_db():
    await create_tables()


@pytest.fixture
def transport():
    return ASGITransport(app=app)


# ---------------------------------------------------------------------------
# 1. V1 Routing Compatibility (all major route groups)
# ---------------------------------------------------------------------------
class TestAPIV1Routing:
    """Verify /api/v1/* transparently routes to /api/* handlers."""

    @pytest.mark.asyncio
    async def test_v1_health_endpoint(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/health")
            assert resp.status_code == 200
            data = resp.json()
            assert data["status"] == "ok"

    @pytest.mark.asyncio
    async def test_v1_auth_routes_accessible(self, transport):
        """Auth routes respond via /api/v1/ prefix (not 404)."""
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/auth/verify-reset-token?token=invalid")
            assert resp.status_code == 400

            resp = await client.post("/api/v1/auth/login")
            assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_v1_ratings_summary(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/ratings/summary")
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_v1_contact_validation(self, transport):
        """Contact POST without body -> 422 validation error (not 404)."""
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.post("/api/v1/contact")
            assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_v1_gateway_status(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/gateway/status")
            assert resp.status_code == 200
            data = resp.json()
            assert "gateway" in data
            assert "event_bus" in data

    @pytest.mark.asyncio
    async def test_v1_ocr_languages(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/ocr/languages")
            assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_v1_stats_viewers(self, transport):
        """Live viewer telemetry stats respond via /api/v1/ transparent routing."""
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/stats/viewers")
            assert resp.status_code == 200
            data = resp.json()
            assert "live_viewers" in data
            assert "total_views" in data

    @pytest.mark.asyncio
    async def test_v1_nonexistent_route_returns_404(self, transport):
        """Completely unknown route still returns 404."""
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/this-does-not-exist-xyz")
            assert resp.status_code in (404, 405)


# ---------------------------------------------------------------------------
# 2. V2 Endpoints & Cursor Pagination Contract
# ---------------------------------------------------------------------------
class TestAPIV2Endpoints:
    """Verify /api/v2/* native endpoints and {data, meta, links} envelopes."""

    @pytest.mark.asyncio
    async def test_v2_meta_endpoint(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v2/meta")
            assert resp.status_code == 200
            body = resp.json()
            assert set(["data", "meta", "links"]).issubset(body.keys())
            assert body["meta"]["api_version"] == "2.0"
            assert body["data"]["current_version"] == "2.0"
            assert body["data"]["supported_versions"] == ["1.0", "2.0"]
            assert body["links"]["self"] == "/api/v2/meta"
            assert body["links"]["migration_guide"] == "/api/v2/migration-guide"

    @pytest.mark.asyncio
    async def test_v2_migration_guide_endpoint(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v2/migration-guide")
            assert resp.status_code == 200
            body = resp.json()
            assert body["data"]["from_version"] == "1.0"
            assert body["data"]["to_version"] == "2.0"
            assert body["data"]["sunset_date"] == SUNSET_HTTP_DATE_V1
            assert len(body["data"]["breaking_changes"]) >= 3
            assert len(body["data"]["endpoint_mappings"]) >= 3

    @pytest.mark.asyncio
    async def test_v2_tools_cursor_pagination_and_filtering(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # First page with small limit to exercise cursor generation
            page1 = await client.get("/api/v2/tools?limit=5")
            assert page1.status_code == 200
            b1 = page1.json()
            assert b1["meta"]["pagination"]["strategy"] == "cursor"
            assert b1["meta"]["pagination"]["limit"] == 5
            assert len(b1["data"]) <= 5

            next_cursor = b1["meta"]["pagination"]["next_cursor"]
            if b1["meta"]["pagination"]["has_more"]:
                assert next_cursor is not None
                assert b1["links"]["next"] is not None
                page2 = await client.get(f"/api/v2/tools?cursor={next_cursor}&limit=5")
                assert page2.status_code == 200
                b2 = page2.json()
                ids_1 = {item["id"] for item in b1["data"]}
                ids_2 = {item["id"] for item in b2["data"]}
                assert ids_1.isdisjoint(ids_2), "Cursor pagination must not overlap pages"

            # Category filter
            pdf_page = await client.get("/api/v2/tools?category=pdf&limit=50")
            assert pdf_page.status_code == 200
            for item in pdf_page.json()["data"]:
                assert item["category"].lower() == "pdf"

    @pytest.mark.asyncio
    async def test_v2_jobs_auth_and_invalid_cursor_handling(self, transport, auth_headers):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Unauthenticated -> 401/403
            unauth = await client.get("/api/v2/jobs")
            assert unauth.status_code in (401, 403)

            # Authenticated -> 200 with envelope
            authed = await client.get("/api/v2/jobs?limit=10", headers=auth_headers)
            assert authed.status_code == 200
            body = authed.json()
            assert body["meta"]["api_version"] == "2.0"
            assert body["meta"]["pagination"]["strategy"] == "keyset_cursor"

            # Invalid cursor -> 400
            bad_cursor = await client.get("/api/v2/jobs?cursor=not-valid-base64", headers=auth_headers)
            assert bad_cursor.status_code == 400

    @pytest.mark.asyncio
    async def test_v2_audit_endpoints_rbac(self, transport, auth_headers, admin_auth_headers):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Standard user denied
            user_resp = await client.get("/api/v2/audit/stats", headers=auth_headers)
            assert user_resp.status_code == 403

            # Admin user permitted
            admin_resp = await client.get("/api/v2/audit/stats", headers=admin_auth_headers)
            assert admin_resp.status_code == 200
            assert admin_resp.json()["meta"]["api_version"] == "2.0"

            integrity_resp = await client.get("/api/v2/audit/integrity", headers=admin_auth_headers)
            assert integrity_resp.status_code == 200


# ---------------------------------------------------------------------------
# 3. RFC 8594 Lifecycle, Deprecation & Version Headers
# ---------------------------------------------------------------------------
class TestAPIVersionLifecycleHeaders:
    """Verify ApiVersionRoutingMiddleware emits accurate headers per API version."""

    @pytest.mark.asyncio
    async def test_v1_emits_rfc8594_deprecation_and_sunset_headers(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v1/gateway/status")
            assert resp.status_code == 200
            assert resp.headers.get("x-api-version") == "1.0"
            assert resp.headers.get("x-api-supported-versions") == "1.0, 2.0"
            assert resp.headers.get("deprecation") == "true"
            assert resp.headers.get("sunset") == SUNSET_HTTP_DATE_V1
            assert 'rel="successor-version"' in (resp.headers.get("link") or "")
            assert resp.headers.get("x-api-migration-guide") == "/api/v2/migration-guide"

    @pytest.mark.asyncio
    async def test_v2_emits_v2_header_without_deprecation(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v2/meta")
            assert resp.status_code == 200
            assert resp.headers.get("x-api-version") == "2.0"
            assert resp.headers.get("x-api-supported-versions") == "1.0, 2.0"
            assert "deprecation" not in resp.headers
            assert "sunset" not in resp.headers

    @pytest.mark.asyncio
    async def test_unversioned_api_emits_v1_header_without_deprecation(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/gateway/status")
            assert resp.status_code == 200
            assert resp.headers.get("x-api-version") == "1.0"
            assert resp.headers.get("x-api-supported-versions") == "1.0, 2.0"
            assert "deprecation" not in resp.headers

    @pytest.mark.asyncio
    async def test_non_api_routes_omit_api_version_headers(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/health")
            assert resp.status_code == 200
            assert "x-api-version" not in resp.headers


# ---------------------------------------------------------------------------
# 4. Gateway API Version Support
# ---------------------------------------------------------------------------
class TestGatewayVersionSupport:
    """Verify gateway status reports supported API versions."""

    @pytest.mark.asyncio
    async def test_gateway_reports_supported_versions(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/gateway/status")
            assert resp.status_code == 200
            data = resp.json()
            versions = data.get("gateway", {}).get("api_versions_supported", [])
            assert "/api" in versions
            assert "/api/v1" in versions


# ---------------------------------------------------------------------------
# 5. Content Negotiation & Response Format
# ---------------------------------------------------------------------------
class TestContentNegotiation:
    """Verify API responds with correct content types."""

    @pytest.mark.asyncio
    async def test_json_content_type_on_api_responses(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/v2/meta")
            assert "application/json" in resp.headers.get("content-type", "")

    @pytest.mark.asyncio
    async def test_metrics_endpoint_returns_prometheus_format(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/metrics")
            assert resp.status_code == 200
            content_type = resp.headers.get("content-type", "")
            assert "text/plain" in content_type


# ---------------------------------------------------------------------------
# 6. API Error Response Format Consistency
# ---------------------------------------------------------------------------
class TestAPIErrorFormat:
    """Verify error responses follow consistent JSON structure across v1 and v2."""

    @pytest.mark.asyncio
    async def test_422_validation_error_format(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.post("/api/v1/auth/register", json={})
            assert resp.status_code == 422
            data = resp.json()
            assert "detail" in data

    @pytest.mark.asyncio
    async def test_401_unauthorized_format(self, transport):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/auth/me")
            assert resp.status_code in (401, 403)
            data = resp.json()
            assert "detail" in data

    @pytest.mark.asyncio
    async def test_404_not_found_format_v1_and_v2(self, transport, auth_headers):
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            r1 = await client.get("/api/v1/this-route-does-not-exist-xyz123")
            assert r1.status_code in (404, 405)

            r2 = await client.get("/api/v2/jobs/nonexistent-job-id", headers=auth_headers)
            assert r2.status_code == 404
            assert "detail" in r2.json()
