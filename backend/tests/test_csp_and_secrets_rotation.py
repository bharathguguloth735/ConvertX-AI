"""
ConvertXAI — Tests for CSP Violation Reporting & Automated Secrets Rotation
Verifies:
1. CSP Reporting endpoint (/api/security/csp-report) handling W3C and Reporting API payloads.
2. Security headers middleware injecting report-uri and Reporting-Endpoints directives.
3. Envelope encryption graceful key rotation and zero-downtime re-wrapping.
"""

import pytest
from app.config import settings
from app.main import app
from app.security.envelope_crypto import (
    VERSION_BYTE,
    decrypt_envelope,
    encrypt_envelope,
    reencrypt_envelope,
)
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


# ── 1. CSP Violation Reporting Tests ─────────────────────────────────────────


class TestCSPReporting:
    """Verify CSP violation reporting endpoint and headers."""

    async def test_csp_reporting_legacy_w3c_payload(self, client):
        """Endpoint accepts legacy W3C format and returns 204 No Content."""
        payload = {
            "csp-report": {
                "document-uri": "https://convertxai.com/tools/pdf-to-word",
                "referrer": "",
                "blocked-uri": "https://malicious-cdn.com/evil.js",
                "violated-directive": "script-src",
                "effective-directive": "script-src",
                "original-policy": "default-src 'self'",
                "disposition": "enforce",
                "status-code": 200,
            }
        }
        response = await client.post(
            "/api/security/csp-report",
            json=payload,
            headers={"Content-Type": "application/csp-report"},
        )
        assert response.status_code == 204

    async def test_csp_reporting_modern_reporting_api_payload(self, client):
        """Endpoint accepts modern Reporting API array format and returns 204."""
        payload = [
            {
                "type": "csp-violation",
                "age": 10,
                "url": "https://convertxai.com/dashboard",
                "body": {
                    "documentURL": "https://convertxai.com/dashboard",
                    "blockedURL": "inline",
                    "effectiveDirective": "script-src-elem",
                    "originalPolicy": "default-src 'self'",
                    "sample": "alert(1)",
                    "disposition": "enforce",
                },
            }
        ]
        response = await client.post(
            "/api/security/csp-report",
            json=payload,
            headers={"Content-Type": "application/reports+json"},
        )
        assert response.status_code == 204

    async def test_csp_reporting_empty_body_handled_gracefully(self, client):
        """Empty report payload returns 204 without exception."""
        response = await client.post(
            "/api/security/csp-report",
            content=b"",
            headers={"Content-Type": "application/csp-report"},
        )
        assert response.status_code == 204

    async def test_csp_headers_contain_reporting_directives(self, client):
        """API responses include report-uri and Reporting-Endpoints directives."""
        response = await client.get("/health/live")
        assert response.status_code == 200
        csp = response.headers.get("content-security-policy", "")
        assert "report-uri /api/security/csp-report" in csp
        assert "report-to csp-endpoint" in csp
        assert "Reporting-Endpoints" in response.headers
        assert 'csp-endpoint="/api/security/csp-report"' in response.headers.get("Reporting-Endpoints", "")


# ── 2. Secrets Rotation & Envelope Re-Wrapping Tests ─────────────────────────


class TestSecretsRotation:
    """Verify envelope crypto key rotation and re-wrapping."""

    def test_decrypt_with_previous_key_fallback(self, monkeypatch):
        """Document encrypted under old key decrypts successfully using previous_secret_keys fallback."""
        old_master_key = "old-master-secret-key-phase-1-test"
        new_master_key = "new-master-secret-key-phase-2-test"
        plaintext = b"Sensitive Invoice Data 2026 - Tax ID 12345"

        # 1. Encrypt with old master key
        monkeypatch.setattr(settings, "app_secret_key", old_master_key)
        monkeypatch.setattr(settings, "previous_secret_keys", "")
        envelope = encrypt_envelope(plaintext)

        # 2. Simulate master key rotation: app_secret_key becomes new key, previous_secret_keys contains old key
        monkeypatch.setattr(settings, "app_secret_key", new_master_key)
        monkeypatch.setattr(settings, "previous_secret_keys", f"{old_master_key}, legacy-backup-key")

        # 3. Decrypt should transparently fallback to old_master_key
        decrypted = decrypt_envelope(envelope)
        assert decrypted == plaintext

    def test_reencrypt_envelope_rewraps_dek_to_new_key(self, monkeypatch):
        """reencrypt_envelope unwraps DEK with old key and re-wraps with new key without modifying ciphertext."""
        old_key = "secret-key-generation-alpha-12345"
        new_key = "secret-key-generation-beta-67890"
        plaintext = b"Highly confidential customer document contents"

        # Encrypt with old key
        monkeypatch.setattr(settings, "app_secret_key", old_key)
        monkeypatch.setattr(settings, "previous_secret_keys", "")
        envelope = encrypt_envelope(plaintext)

        # Re-wrap envelope to new key
        re_wrapped_envelope = reencrypt_envelope(envelope, new_master_secret=new_key)
        assert re_wrapped_envelope[:1] == VERSION_BYTE
        assert re_wrapped_envelope != envelope  # Wrapped DEK has changed

        # Verify old key can NO LONGER unwrap the re-wrapped envelope on its own
        monkeypatch.setattr(settings, "app_secret_key", old_key)
        monkeypatch.setattr(settings, "previous_secret_keys", "")
        with pytest.raises(ValueError):
            decrypt_envelope(re_wrapped_envelope)

        # Verify new key decrypts it cleanly
        monkeypatch.setattr(settings, "app_secret_key", new_key)
        monkeypatch.setattr(settings, "previous_secret_keys", "")
        decrypted = decrypt_envelope(re_wrapped_envelope)
        assert decrypted == plaintext
