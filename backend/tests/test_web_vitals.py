"""
Unit & Integration Tests for Web Vitals Telemetry Ingestion (POST /api/telemetry/vitals)
"""

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_ingest_web_vitals_valid_payload():
    """Verify valid Web Vitals metric payload is accepted with 204 No Content."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        payload = {
            "name": "LCP",
            "value": 1820.5,
            "rating": "good",
            "id": "lcp-test-12345",
            "path": "/tools/pdf/merge",
            "timestamp": 1774358400000,
        }
        res = await ac.post("/api/telemetry/vitals", json=payload)
        assert res.status_code == 204


@pytest.mark.asyncio
async def test_ingest_web_vitals_cls_decimal():
    """Verify CLS fractional decimal metric is accepted."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        payload = {
            "name": "CLS",
            "value": 0.045,
            "rating": "good",
            "path": "/",
        }
        res = await ac.post("/api/telemetry/vitals", json=payload)
        assert res.status_code == 204


@pytest.mark.asyncio
async def test_ingest_web_vitals_missing_fields_rejected():
    """Verify missing required fields (name, value, rating) return 422."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post("/api/telemetry/vitals", json={"path": "/tools"})
        assert res.status_code == 422
        data = res.json()
        assert "detail" in data
