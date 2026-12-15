"""
ConvertX AI — OpenAPI Contract & API Schema Snapshot Test
Guarantees route integrity, documentation completeness, and detects breaking API drift.
"""

import pytest
from app.main import app


def test_openapi_schema_generation():
    """Verify OpenAPI 3.x schema generates cleanly and includes metadata."""
    schema = app.openapi()
    assert schema is not None
    assert "openapi" in schema
    assert schema["openapi"].startswith("3.")
    assert "info" in schema
    assert "title" in schema["info"]
    assert "paths" in schema
    assert len(schema["paths"]) > 10, "OpenAPI schema must declare routes"


def test_openapi_route_paths_exist():
    """Verify key route prefixes and operations are registered in OpenAPI schema."""
    schema = app.openapi()
    paths = schema["paths"]

    # Critical API routes that must be present
    critical_paths = [
        "/api/auth/login",
        "/api/auth/register",
        "/api/files/upload",
        "/api/admin/analytics",
        "/api/admin/users",
        "/api/payments/create-order",
    ]

    for cp in critical_paths:
        assert cp in paths, f"Expected critical path '{cp}' to exist in OpenAPI schema"


def test_openapi_security_schemes():
    """Verify security schemes are registered in components."""
    schema = app.openapi()
    components = schema.get("components", {})
    security_schemes = components.get("securitySchemes", {})

    # Ensure security schemes exist
    assert len(security_schemes) > 0, "OpenAPI components must define at least one security scheme"


def test_no_duplicate_operation_ids():
    """Verify that every endpoint operation ID in OpenAPI is unique."""
    schema = app.openapi()
    operation_ids = []

    for path, methods in schema.get("paths", {}).items():
        for method, details in methods.items():
            if isinstance(details, dict) and "operationId" in details:
                op_id = details["operationId"]
                assert op_id not in operation_ids, f"Duplicate operationId found: '{op_id}' in {method.upper()} {path}"
                operation_ids.append(op_id)


@pytest.mark.asyncio
async def test_file_serving_etag_and_caching():
    """Verify ETag and Cache-Control header support with HTTP 304 on unmodified content."""
    import os

    from app.config import settings
    from httpx import ASGITransport, AsyncClient

    test_file_dir = os.path.join(settings.storage_local_path, "public")
    os.makedirs(test_file_dir, exist_ok=True)
    test_file_path = os.path.join(test_file_dir, "test_cache_sample.txt")
    with open(test_file_path, "w", encoding="utf-8") as f:
        f.write("Cache test content for ETag validation")

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.get("/api/files/static/public/test_cache_sample.txt")
            assert resp.status_code == 200
            assert "etag" in resp.headers
            assert "cache-control" in resp.headers
            etag = resp.headers["etag"]

            # Subsequent request with If-None-Match should return 304 Not Modified
            cached_resp = await client.get(
                "/api/files/static/public/test_cache_sample.txt",
                headers={"If-None-Match": etag},
            )
            assert cached_resp.status_code == 304
    finally:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)
