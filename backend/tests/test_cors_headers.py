"""Regression tests for CORS preflight and exposed headers used by the frontend client."""

import pytest
from app.config import settings
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_cors_preflight_allows_guest_session_and_api_key_headers():
    """Preflight must accept X-Guest-AI-Session and X-API-Key sent by browser clients."""
    origin = settings.cors_origins_list[0]
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        for method, path, req_headers in [
            ("GET", "/api/system/maintenance-status", "x-guest-ai-session"),
            ("POST", "/api/ai/extract-invoice", "x-guest-ai-session,authorization,content-type"),
            ("GET", "/api/health", "x-api-key"),
        ]:
            resp = await client.options(
                path,
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": method,
                    "Access-Control-Request-Headers": req_headers,
                },
            )
            assert resp.status_code == 200, f"{method} {path} preflight failed: {resp.text}"
            assert resp.headers.get("access-control-allow-origin") == origin


@pytest.mark.asyncio
async def test_cors_exposes_guest_session_and_ai_credit_headers():
    """Cross-origin responses must expose guest trial and AI credit telemetry headers."""
    origin = settings.cors_origins_list[0]
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.get("/api/ai/credits", headers={"Origin": origin})

    assert resp.status_code == 200
    exposed = {h.strip().lower() for h in resp.headers.get("access-control-expose-headers", "").split(",") if h.strip()}
    for required in (
        "x-guest-ai-session",
        "x-ai-credits-used",
        "x-ai-credits-limit",
        "x-ai-credits-remaining",
        "x-request-id",
    ):
        assert required in exposed
