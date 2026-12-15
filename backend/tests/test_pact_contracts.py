"""
ConvertX AI — Pact Consumer-Driven Contract Verification Suite
Verifies backend provider endpoints satisfy consumer contracts defined in pacts/
to prevent frontend-backend API schema drift.
"""

import json
from pathlib import Path

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient

PACT_FILE = Path(__file__).resolve().parent.parent.parent / "pacts" / "convertxai_frontend-convertxai_backend.json"


@pytest.fixture
def pact_contract():
    assert PACT_FILE.exists(), f"Pact contract file not found at {PACT_FILE}"
    with open(PACT_FILE, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


class TestPactProviderVerification:
    """Verifies each interaction in the Pact contract against the live FastAPI app."""

    def test_pact_metadata_and_structure(self, pact_contract):
        assert pact_contract.get("consumer", {}).get("name") == "ConvertXAI-Frontend"
        assert pact_contract.get("provider", {}).get("name") == "ConvertXAI-Backend"
        interactions = pact_contract.get("interactions", [])
        assert len(interactions) >= 4, "Contract must specify core interactions"

    @pytest.mark.asyncio
    async def test_verify_health_liveness_contract(self, client, pact_contract):
        interaction = next(i for i in pact_contract["interactions"] if i["request"]["path"] == "/health")
        req = interaction["request"]
        res_expected = interaction["response"]

        response = await client.request(
            method=req["method"],
            url=req["path"],
            headers=req.get("headers", {}),
        )

        assert response.status_code == res_expected["status"]
        data = response.json()
        assert data["status"] == res_expected["body"]["status"]
        assert "app" in data
        assert "version" in data
        assert "x-request-id" in response.headers

    @pytest.mark.asyncio
    async def test_verify_health_readiness_contract(self, client, pact_contract):
        interaction = next(i for i in pact_contract["interactions"] if i["request"]["path"] == "/health/ready")
        req = interaction["request"]
        res_expected = interaction["response"]

        response = await client.request(
            method=req["method"],
            url=req["path"],
            headers=req.get("headers", {}),
        )

        assert response.status_code == res_expected["status"]
        data = response.json()
        assert "status" in data
        assert data["status"] in ("ok", "ready", "degraded")
        assert "services" in data

    @pytest.mark.asyncio
    async def test_verify_auth_me_contract_with_valid_token(self, client, pact_contract, auth_headers):
        interaction = next(i for i in pact_contract["interactions"] if i["request"]["path"] == "/api/auth/me")
        req = interaction["request"]
        res_expected = interaction["response"]

        response = await client.request(
            method=req["method"],
            url=req["path"],
            headers=auth_headers,
        )

        assert response.status_code == res_expected["status"]
        data = response.json()
        assert "email" in data or "username" in data or "id" in data

    @pytest.mark.asyncio
    async def test_verify_csp_reporting_contract(self, client, pact_contract):
        interaction = next(
            i for i in pact_contract["interactions"] if i["request"]["path"] == "/api/security/csp-report"
        )
        req = interaction["request"]
        res_expected = interaction["response"]

        response = await client.request(
            method=req["method"],
            url=req["path"],
            headers=req.get("headers", {}),
            json=req.get("body"),
        )

        assert response.status_code == res_expected["status"]

    @pytest.mark.asyncio
    async def test_verify_metrics_contract(self, client, pact_contract):
        interaction = next(i for i in pact_contract["interactions"] if i["request"]["path"] == "/metrics")
        req = interaction["request"]
        res_expected = interaction["response"]

        response = await client.request(
            method=req["method"],
            url=req["path"],
        )

        assert response.status_code == res_expected["status"]
        assert "text/plain" in response.headers.get("content-type", "")
        assert len(response.text) > 0
