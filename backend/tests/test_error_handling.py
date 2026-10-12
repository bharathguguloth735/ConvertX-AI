import pytest
from httpx import AsyncClient, ASGITransport
from fastapi import FastAPI
from sqlalchemy.exc import IntegrityError

from app.main import app
from app.core.exceptions import (
    ResourceNotFoundException,
    AuthorizationException,
    ValidationException,
    ConflictException
)


@pytest.fixture
def test_app():
    # Build a dedicated test router to trigger specific error types
    test_subapp = FastAPI()
    from app.core.error_handlers import register_exception_handlers
    from app.main import RequestIDMiddleware
    test_subapp.add_middleware(RequestIDMiddleware)
    register_exception_handlers(test_subapp)

    @test_subapp.get("/trigger/not-found")
    async def trigger_not_found():
        raise ResourceNotFoundException("Test file not found", details={"file_id": "123"})

    @test_subapp.get("/trigger/forbidden")
    async def trigger_forbidden():
        raise AuthorizationException("Admins only")

    @test_subapp.get("/trigger/conflict")
    async def trigger_conflict():
        raise ConflictException("Email already exists")

    @test_subapp.get("/trigger/integrity-error")
    async def trigger_integrity():
        raise IntegrityError("duplicate key", params=None, orig=Exception("unique constraint"))

    @test_subapp.get("/trigger/unhandled")
    async def trigger_unhandled():
        raise RuntimeError("Something broke unexpectedly")

    return test_subapp


@pytest.mark.asyncio
async def test_resource_not_found_exception(test_app):
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/trigger/not-found")
        assert res.status_code == 404
        data = res.json()
        assert data["status"] == 404
        assert data["error_code"] == "RESOURCE_NOT_FOUND"
        assert data["message"] == "Test file not found"
        assert data["details"] == {"file_id": "123"}
        assert "request_id" in data
        assert "timestamp" in data
        assert res.headers.get("X-Request-ID") == data["request_id"]


@pytest.mark.asyncio
async def test_authorization_exception(test_app):
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/trigger/forbidden")
        assert res.status_code == 403
        data = res.json()
        assert data["error_code"] == "PERMISSION_DENIED"
        assert data["message"] == "Admins only"


@pytest.mark.asyncio
async def test_database_integrity_error_mapped_to_409(test_app):
    transport = ASGITransport(app=test_app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/trigger/integrity-error")
        assert res.status_code == 409
        data = res.json()
        assert data["error_code"] == "RESOURCE_CONFLICT"
        assert "conflict" in data["message"].lower()


@pytest.mark.asyncio
async def test_unhandled_exception_returns_500(test_app):
    transport = ASGITransport(app=test_app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/trigger/unhandled")
        assert res.status_code == 500
        data = res.json()
        assert data["status"] == 500
        assert data["error_code"] == "INTERNAL_SERVER_ERROR"
        assert "request_id" in data


@pytest.mark.asyncio
async def test_validation_error_formatting():
    # Test through actual app validation on an existing route (e.g., bad login payload)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post("/api/auth/login", json={})
        assert res.status_code in (400, 422)
        data = res.json()
        assert "error_code" in data or "detail" in data
