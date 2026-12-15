"""
Unit & Integration Tests for:
1. Dynamic secure default for first_admin_password
2. JWT Blacklist multi-worker Redis synchronization and caching
3. AuditTrailMiddleware with payload sanitization & sensitive key redaction
4. IPAbuseAndGeoGuardMiddleware with honeypot exploit detection, IP bans, and geo-blocking
"""

import pytest
from app.config import Settings, settings
from app.main import app
from app.security.abuse_detection import (
    add_banned_ip_to_cache,
    is_ip_quarantined,
    quarantine_ip,
    remove_banned_ip_from_cache,
    reset_abuse_detection_state,
)
from app.security.audit_trail import redact_sensitive_data
from app.security.auth import _in_memory_blacklist, blacklist_token, is_token_blacklisted
from httpx import ASGITransport, AsyncClient


@pytest.fixture(autouse=True)
def cleanup_abuse_state():
    reset_abuse_detection_state()
    yield
    reset_abuse_detection_state()


# ── 1. First Admin Password Tests ─────────────────────────────────────────────


def test_first_admin_password_dynamic(monkeypatch):
    """Verify default first_admin_password is randomly generated when unconfigured."""
    monkeypatch.delenv("FIRST_ADMIN_PASSWORD", raising=False)
    s1 = Settings(_env_file=None, app_env="development")
    s2 = Settings(_env_file=None, app_env="development")

    # Passwords should be non-empty, strong, and unique per instantiation
    assert len(s1.first_admin_password) >= 16
    assert s1.first_admin_password != "Admin@123456"
    assert s1.first_admin_password != "admin"
    assert s1.first_admin_password != s2.first_admin_password


def test_production_rejects_weak_admin_password():
    """Verify that common weak passwords fail validation in production."""
    with pytest.raises(ValueError, match="FIRST_ADMIN_PASSWORD"):
        Settings(
            app_env="production",
            app_secret_key="a" * 32,
            jwt_secret="b" * 32,
            ai_api_key="sk-test",
            first_admin_password="Admin@123456",
        )


# ── 2. Sensitive Data Redaction Tests ─────────────────────────────────────────


def test_redact_sensitive_data():
    """Verify recursive redaction masks sensitive credentials."""
    payload = {
        "username": "alice",
        "email": "alice@example.com",
        "password": "SuperSecretPassword123!",
        "current_password": "OldPassword!",
        "api_key": "sec_live_abcdef123456",
        "nested": {
            "token": "jwt.header.payload",
            "stripe_secret_key": "sk_live_999",
            "card_number": "4111222233334444",
            "safe_field": "keep_this_unredacted",
            "tags": ["alpha", "secret_pass_123"],
        },
    }

    sanitized = redact_sensitive_data(payload)

    assert sanitized["username"] == "alice"
    assert sanitized["email"] == "alice@example.com"
    assert sanitized["password"] == "[REDACTED]"
    assert sanitized["current_password"] == "[REDACTED]"
    assert sanitized["api_key"] == "[REDACTED]"
    assert sanitized["nested"]["token"] == "[REDACTED]"
    assert sanitized["nested"]["stripe_secret_key"] == "[REDACTED]"
    assert sanitized["nested"]["card_number"] == "[REDACTED]"
    assert sanitized["nested"]["safe_field"] == "keep_this_unredacted"


# ── 3. JWT Multi-worker Blacklist Tests ───────────────────────────────────────


@pytest.mark.asyncio
async def test_jwt_blacklist_lifecycle():
    """Verify token blacklisting correctly registers and verifies in-memory & distributed store."""
    test_jti = "test-nonce-jwt-audit-12345"
    assert not await is_token_blacklisted(test_jti)

    # Blacklist for 10 seconds
    await blacklist_token(test_jti, 10)
    assert await is_token_blacklisted(test_jti)

    # Cleanup
    _in_memory_blacklist.pop(test_jti, None)


# ── 4. Exploit Honeypot Path Probing Tests ───────────────────────────────────


@pytest.mark.asyncio
async def test_honeypot_exploit_probe_blocked():
    """Verify exploit probes like /.env, /.git, /wp-admin are instantly blocked with 403."""
    headers = {"X-Forwarded-For": "192.0.2.77"}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Probe /.env
        res_env = await client.get("/.env", headers=headers)
        assert res_env.status_code == 403
        data_env = res_env.json()
        assert data_env.get("code") == "EXPLOIT_PROBE_BLOCKED"

        # Probe /wp-admin
        res_wp = await client.get("/wp-admin", headers=headers)
        assert res_wp.status_code == 403
        assert res_wp.json().get("code") == "EXPLOIT_PROBE_BLOCKED"

        # Probe /.git/config
        res_git = await client.get("/.git/config", headers=headers)
        assert res_git.status_code == 403


# ── 5. IP Ban & Quarantine Tests ──────────────────────────────────────────────


@pytest.mark.asyncio
async def test_banned_ip_rejected():
    """Verify an IP in the ban cache is immediately denied."""
    banned_ip = "198.51.100.99"
    add_banned_ip_to_cache(banned_ip)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/health", headers={"X-Forwarded-For": banned_ip})
        assert res.status_code == 403
        assert res.json().get("code") == "IP_BANNED"

    # Remove and verify access restored
    remove_banned_ip_from_cache(banned_ip)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/health", headers={"X-Forwarded-For": banned_ip})
        assert res.status_code == 200


@pytest.mark.asyncio
async def test_ip_quarantine_functions():
    """Test programmatic quarantine logic."""
    test_ip = "203.0.113.42"
    assert not is_ip_quarantined(test_ip)

    quarantine_ip(test_ip, 60, "Testing automated quarantine")
    assert is_ip_quarantined(test_ip)

    remove_banned_ip_from_cache(test_ip)
    assert not is_ip_quarantined(test_ip)


# ── 6. Geo-blocking Tests ─────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_geo_blocking_enforcement(monkeypatch):
    """Verify geo-blocking denies blocked countries and allows approved countries."""
    monkeypatch.setattr(settings, "geo_blocking_enabled", True)
    monkeypatch.setattr(settings, "blocked_countries", ["XX", "YY"])
    monkeypatch.setattr(settings, "allowed_countries", [])

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Request from blocked country "XX"
        res_blocked = await client.get("/health", headers={"CF-IPCountry": "XX", "X-Forwarded-For": "198.51.100.201"})
        assert res_blocked.status_code == 403
        assert res_blocked.json().get("code") == "GEO_BLOCKED"

        # Request from unblocked country "US"
        res_allowed = await client.get("/health", headers={"CF-IPCountry": "US", "X-Forwarded-For": "198.51.100.202"})
        assert res_allowed.status_code == 200
