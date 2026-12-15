"""
Tests for ConvertXAI CAPTCHA Verification Module (Security Essential #19).
Verifies Cloudflare Turnstile token validation, fail-open resilience,
header/body/form token extraction, and production enforcement.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.config import settings
from app.security.captcha import verify_captcha_dependency, verify_turnstile_token
from fastapi import HTTPException, Request


@pytest.mark.asyncio
async def test_turnstile_verify_skipped_without_secret_key():
    with patch.object(settings, "turnstile_secret_key", ""):
        result = await verify_turnstile_token("any-token")
        assert result is True


@pytest.mark.asyncio
async def test_turnstile_verify_success():
    with patch.object(settings, "turnstile_secret_key", "mock-secret-key"):
        mock_response = MagicMock()
        mock_response.json.return_value = {"success": True}

        with patch("httpx.AsyncClient.post", new_callable=AsyncMock, return_value=mock_response):
            result = await verify_turnstile_token("valid-turnstile-token", remote_ip="1.2.3.4")
            assert result is True


@pytest.mark.asyncio
async def test_turnstile_verify_failure():
    with patch.object(settings, "turnstile_secret_key", "mock-secret-key"):
        mock_response = MagicMock()
        mock_response.json.return_value = {"success": False, "error-codes": ["invalid-input-response"]}

        with patch("httpx.AsyncClient.post", new_callable=AsyncMock, return_value=mock_response):
            result = await verify_turnstile_token("invalid-token")
            assert result is False


@pytest.mark.asyncio
async def test_turnstile_verify_timeout_fail_open():
    import httpx

    with patch.object(settings, "turnstile_secret_key", "mock-secret-key"):
        with patch("httpx.AsyncClient.post", side_effect=httpx.TimeoutException("Connection timed out")):
            # Must fail open so legitimate users are not locked out during Cloudflare outages
            result = await verify_turnstile_token("any-token")
            assert result is True


@pytest.mark.asyncio
async def test_verify_captcha_dependency_dev_mode():
    request = MagicMock(spec=Request)
    with patch.object(settings, "app_env", "development"):
        # Should return None without raising any exception
        await verify_captcha_dependency(request)


@pytest.mark.asyncio
async def test_verify_captcha_dependency_disabled():
    request = MagicMock(spec=Request)
    with patch.object(settings, "turnstile_enabled", False):
        await verify_captcha_dependency(request)


@pytest.mark.asyncio
async def test_verify_captcha_dependency_prod_missing_token():
    request = AsyncMock(spec=Request)
    request.headers = {}
    request.json.side_effect = Exception("No JSON")
    request.form.side_effect = Exception("No Form")

    with (
        patch.object(settings, "app_env", "production"),
        patch.object(settings, "testing", False),
        patch.object(settings, "turnstile_enabled", True),
        patch.object(settings, "turnstile_secret_key", "secret-key"),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await verify_captcha_dependency(request)
        assert exc_info.value.status_code == 400
        assert "CAPTCHA verification required" in exc_info.value.detail


@pytest.mark.asyncio
async def test_verify_captcha_dependency_prod_valid_token():
    request = AsyncMock(spec=Request)
    request.headers = {"X-Captcha-Token": "valid-token"}
    request.client = MagicMock()
    request.client.host = "1.2.3.4"

    with (
        patch.object(settings, "app_env", "production"),
        patch.object(settings, "testing", False),
        patch.object(settings, "turnstile_enabled", True),
        patch.object(settings, "turnstile_secret_key", "secret-key"),
        patch("app.security.captcha.verify_turnstile_token", new_callable=AsyncMock, return_value=True),
    ):
        # Should not raise
        await verify_captcha_dependency(request)
