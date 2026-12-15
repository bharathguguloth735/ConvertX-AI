"""
ConvertXAI — OpenAPI Contract & Schema Conformance Testing (Schemathesis & RFC 7807)
Validates:
1. OpenAPI 3.1.0 specification integrity, operationIds, and path definitions.
2. Zero contract drift between registered FastAPI router endpoints and OpenAPI document.
3. RFC 7807 error envelope compliance across endpoints for 4xx errors.
4. Negative schema fuzzing: malformed inputs, bad types, and missing fields return 422, never 500.
5. Standardized response schema shapes for public health and metadata endpoints.
"""

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
def openapi_schema():
    """Extract full OpenAPI schema from the running FastAPI application."""
    schema = app.openapi()
    assert isinstance(schema, dict)
    return schema


# ── 1. OpenAPI Specification Structural Integrity ─────────────────────────────


def test_openapi_spec_metadata_and_version(openapi_schema):
    """Verify OpenAPI document metadata, specification version, and title."""
    assert "openapi" in openapi_schema
    assert openapi_schema["openapi"].startswith("3.")
    assert "info" in openapi_schema
    assert openapi_schema["info"]["title"]
    assert "paths" in openapi_schema
    assert len(openapi_schema["paths"]) > 20


def test_openapi_all_paths_and_operations_defined(openapi_schema):
    """Verify every path has valid HTTP methods and documented status codes."""
    paths = openapi_schema["paths"]
    for path, path_item in paths.items():
        assert path.startswith("/"), f"Path {path} does not start with /"
        for method, operation in path_item.items():
            if method.lower() in ("get", "post", "put", "delete", "patch"):
                assert "responses" in operation, f"Operation {method.upper()} {path} lacks responses"
                assert len(operation["responses"]) > 0, f"Operation {method.upper()} {path} has empty responses"


def test_zero_contract_drift_with_app_routes(openapi_schema):
    """Ensure all declared FastAPI routes are present in the OpenAPI schema (zero drift)."""
    import re

    schema_paths = set(openapi_schema["paths"].keys())

    # Collect FastAPI routes that should be documented in OpenAPI
    app_routes = set()
    for route in app.routes:
        contexts = route.effective_route_contexts() if hasattr(route, "effective_route_contexts") else [route]
        for ctx in contexts:
            path = getattr(ctx, "path", "")
            methods = getattr(ctx, "methods", None)
            if path and methods:
                # Exclude internal mounts, docs routes, and routes explicitly excluded from schema
                if not path.startswith(("/static", "/docs", "/redoc", "/openapi.json")):
                    include_ctx = getattr(ctx, "include_in_schema", True)
                    orig_route = getattr(ctx, "original_route", None)
                    include_orig = getattr(orig_route, "include_in_schema", True) if orig_route else True
                    if include_ctx and include_orig:
                        # Normalize Starlette {param:path} converter to OpenAPI {param} format
                        normalized_path = re.sub(r"\{(\w+):path\}", r"{\1}", path)
                        app_routes.add(normalized_path)

    # All app routes should either match directly or have path parameter templates
    for route_path in app_routes:
        assert route_path in schema_paths, f"Route {route_path} not found in OpenAPI schema (contract drift)"


# ── 2. RFC 7807 & Error Envelope Schema Conformance ───────────────────────────


def test_openapi_declares_validation_error_schemas(openapi_schema):
    """Verify that schemas declare 422 HTTPValidationError for schema contract failures."""
    components = openapi_schema.get("components", {})
    schemas = components.get("schemas", {})
    assert "HTTPValidationError" in schemas or "ValidationError" in schemas


@pytest.mark.asyncio
async def test_contract_rfc7807_error_envelope_on_invalid_payload():
    """Verify that submitting malformed payload produces structured RFC 7807 envelope with status 422."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # Submit invalid JSON schema to auth login (empty body where required)
        res = await ac.post("/api/auth/login", json={"invalid_field": 123})
        assert res.status_code == 422
        data = res.json()
        assert "detail" in data
        assert "error_code" in data
        assert data["error_code"] == "UNPROCESSABLE_ENTITY"
        assert "status" in data
        assert data["status"] == 422


@pytest.mark.asyncio
async def test_contract_unauthorized_endpoints_envelope():
    """Verify that protected endpoints reject missing authentication with 401 envelope."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/auth/me")
        assert res.status_code in (401, 403)
        data = res.json()
        assert "detail" in data or "message" in data


# ── 3. Negative Schema Fuzzing (Contract Robustness) ───────────────────────────


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "endpoint,method,payload",
    [
        ("/api/auth/register", "post", {"email": "not-an-email", "password": "123"}),
        ("/api/auth/login", "post", {"email": 12345, "password": None}),
        ("/api/auth/forgot-password", "post", {"not_email": "test"}),
        ("/api/tools/batch/create", "post", {"tool_id": 99999, "items": "not-a-list"}),
    ],
)
async def test_negative_schema_fuzzing_no_unhandled_500(endpoint, method, payload):
    """Contract fuzzing: Ensure malformed types are safely rejected with 422 and never cause unhandled 500."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        if method == "post":
            res = await ac.post(endpoint, json=payload)
        else:
            res = await ac.get(endpoint, params=payload)

        # Must never return an unhandled 500 error
        assert res.status_code in (400, 401, 403, 404, 422, 429), (
            f"Endpoint {endpoint} returned unexpected {res.status_code}: {res.text}"
        )
        assert res.status_code != 500


# ── 4. Public Endpoint Contract Adherence ─────────────────────────────────────


@pytest.mark.asyncio
async def test_public_health_contract():
    """Verify health endpoints adhere to standard contract shape."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/health")
        assert res.status_code == 200
        data = res.json()
        assert "status" in data
        assert data["status"] in ("ok", "healthy", "up")


@pytest.mark.asyncio
async def test_openapi_json_endpoint_contract():
    """Verify that /openapi.json returns HTTP 200 with application/json and valid spec."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/openapi.json")
        assert res.status_code == 200
        assert "application/json" in res.headers["content-type"]
        data = res.json()
        assert data["info"]["title"]


def test_schemathesis_property_fuzzing_safe_routes():
    """Run property-based OpenAPI fuzz cases via Schemathesis ASGI when installed."""
    schemathesis = pytest.importorskip("schemathesis")
    schema = schemathesis.from_asgi("/openapi.json", app)
    target_paths = ("/health", "/health/live", "/api/ocr/languages", "/api/gateway/status")
    for path in target_paths:
        if path in schema and "GET" in schema[path]:
            case = schema[path]["GET"].make_case()
            response = case.call_asgi()
            assert response.status_code < 500, f"5xx during Schemathesis fuzz on GET {path}"
