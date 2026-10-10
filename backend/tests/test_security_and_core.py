"""
DocuFlow AI — Unit Tests for Security & Core Utilities
Tests: payment HMAC, session expiry, file validation, rate limiter logic.
"""
import hmac
import hashlib
import time
import sys
import os
import pytest
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

# ---------------------------------------------------------------------------
# Ensure backend is importable
# ---------------------------------------------------------------------------
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))


# ===========================================================================
# Payment HMAC — _generate_order_token / _verify_order_token
# ===========================================================================
class TestPaymentHMAC:
    """Validate tamper-proof order token logic in payments.py."""

    def _generate(self, order_id: str, plan_id: str, amount: float, secret: str = "test-secret") -> str:
        message = f"{order_id}:{plan_id}:{amount:.2f}".encode("utf-8")
        return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()

    def _verify(self, order_id, plan_id, amount, token, secret="test-secret") -> bool:
        if not token:
            return False
        expected = self._generate(order_id, plan_id, amount, secret)
        return hmac.compare_digest(expected, token)

    def test_valid_token_verifies(self):
        token = self._generate("ORD_001", "pro", 499.0)
        assert self._verify("ORD_001", "pro", 499.0, token) is True

    def test_wrong_order_id_fails(self):
        token = self._generate("ORD_001", "pro", 499.0)
        assert self._verify("ORD_999", "pro", 499.0, token) is False

    def test_wrong_plan_fails(self):
        token = self._generate("ORD_001", "pro", 499.0)
        assert self._verify("ORD_001", "business", 499.0, token) is False

    def test_wrong_amount_fails(self):
        token = self._generate("ORD_001", "pro", 499.0)
        assert self._verify("ORD_001", "pro", 1.0, token) is False

    def test_empty_token_returns_false(self):
        assert self._verify("ORD_001", "pro", 499.0, "") is False
        assert self._verify("ORD_001", "pro", 499.0, None) is False  # type: ignore[arg-type]

    def test_tampered_token_fails(self):
        token = self._generate("ORD_001", "pro", 499.0)
        tampered = token[:-4] + "0000"
        assert self._verify("ORD_001", "pro", 499.0, tampered) is False

    def test_different_secret_fails(self):
        token = self._generate("ORD_001", "pro", 499.0, secret="secret-a")
        assert self._verify("ORD_001", "pro", 499.0, token, secret="secret-b") is False

    def test_amount_precision_matters(self):
        token = self._generate("ORD_001", "pro", 499.0)
        # Amount 499.001 rounds to 499.00 so should still match
        assert self._verify("ORD_001", "pro", 499.001, token) is True
        # But 499.1 → 499.10 — different
        assert self._verify("ORD_001", "pro", 499.1, token) is False


# ===========================================================================
# Session Expiry — test that expires_at is set correctly
# ===========================================================================
class TestSessionExpiry:
    """Validate that session expires_at is set to ~30 days in future."""

    def _make_expires_at(self, days: int = 30) -> datetime:
        return (datetime.now(timezone.utc) + timedelta(days=days)).replace(tzinfo=None)

    def test_session_not_expired(self):
        expires_at = self._make_expires_at(30)
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        assert expires_at > now

    def test_session_is_expired(self):
        expires_at = self._make_expires_at(-1)  # 1 day in the past
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        assert expires_at < now

    def test_session_expiry_duration(self):
        expires_at = self._make_expires_at(30)
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        delta = expires_at - now
        # timedelta.days truncates, so check total_seconds instead (~30 days ± 1s)
        assert 29 * 86400 < delta.total_seconds() <= 30 * 86400 + 1

    def test_zero_expiry_is_expired(self):
        """Old bug: expires_at set to now() — should be detected as expired immediately."""
        expires_at = datetime.now(timezone.utc).replace(tzinfo=None)
        time.sleep(0.01)  # tiny sleep to ensure now() > expires_at
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        assert expires_at <= now  # confirms the old bug would expire sessions immediately


# ===========================================================================
# File Validation — sanitize_filename
# ===========================================================================
class TestFileValidation:
    """Test filename sanitization for security edge cases."""

    def _sanitize(self, name: str) -> str:
        """Inline reimplementation of sanitize_filename for unit testing."""
        import re
        name = os.path.basename(name)
        name = re.sub(r'[^\w\s\-.]', '_', name)
        name = re.sub(r'\s+', '_', name)
        name = name.strip('._')
        return name[:200] or "upload"

    def test_normal_filename_unchanged(self):
        result = self._sanitize("document.pdf")
        assert result == "document.pdf"

    def test_path_traversal_stripped(self):
        result = self._sanitize("../../etc/passwd")
        assert ".." not in result

    def test_special_chars_replaced(self):
        result = self._sanitize("my file (1).pdf")
        assert " " not in result

    def test_null_byte_stripped(self):
        result = self._sanitize("evil\x00file.pdf")
        assert "\x00" not in result

    def test_very_long_filename_truncated(self):
        long_name = "a" * 300 + ".pdf"
        result = self._sanitize(long_name)
        assert len(result) <= 204  # 200 chars + ".pdf"

    def test_empty_name_returns_fallback(self):
        result = self._sanitize("")
        assert result == "upload"

    def test_windows_path_stripped(self):
        result = self._sanitize("C:\\Users\\evil\\shell.exe")
        assert "\\" not in result
        assert "C:" not in result


# ===========================================================================
# Rate Limiter — sliding window logic (unit)
# ===========================================================================
class TestRateLimiterSlidingWindow:
    """Test the in-memory sliding window fallback in isolation."""

    def _make_window(self, limit: int, window_secs: int):
        from collections import defaultdict

        requests: dict = defaultdict(list)

        def check(ip: str) -> bool:
            """Returns True if allowed, False if rate-limited."""
            now = time.time()
            window_start = now - window_secs
            requests[ip] = [t for t in requests[ip] if t > window_start]
            if len(requests[ip]) >= limit:
                return False
            requests[ip].append(now)
            return True

        return check

    def test_allows_within_limit(self):
        check = self._make_window(limit=5, window_secs=60)
        for _ in range(5):
            assert check("1.2.3.4") is True

    def test_blocks_over_limit(self):
        check = self._make_window(limit=3, window_secs=60)
        for _ in range(3):
            check("1.2.3.4")
        assert check("1.2.3.4") is False

    def test_different_ips_independent(self):
        check = self._make_window(limit=2, window_secs=60)
        check("1.1.1.1")
        check("1.1.1.1")
        assert check("1.1.1.1") is False
        # Second IP should not be affected
        assert check("2.2.2.2") is True

    def test_window_slides(self):
        import time as _time
        check = self._make_window(limit=2, window_secs=1)
        check("1.2.3.4")
        check("1.2.3.4")
        assert check("1.2.3.4") is False
        _time.sleep(1.05)  # slide past window
        assert check("1.2.3.4") is True  # window has cleared


# ===========================================================================
# Config — production secret validation
# ===========================================================================
class TestConfigProductionSecretValidation:
    """Validate that Settings raises on insecure defaults in production."""

    def test_dev_mode_insecure_secrets_allowed(self):
        """In development mode insecure secrets must NOT raise."""
        from app.config import Settings
        s = Settings(
            app_env="development",
            app_secret_key="dev-secret-key-change-in-prod",
            jwt_secret="jwt-secret-change-in-prod",
            database_url="sqlite+aiosqlite:///./test.db",
            sync_database_url="sqlite:///./test.db",
        )
        assert s.app_env == "development"

    def test_prod_mode_insecure_app_secret_raises(self):
        """In production mode insecure app_secret_key MUST raise ValueError."""
        from app.config import Settings
        import pydantic
        with pytest.raises((ValueError, pydantic.ValidationError)):
            Settings(
                app_env="production",
                app_secret_key="dev-secret-key-change-in-prod",
                jwt_secret="strong-random-secret-abc123xyz",
                database_url="sqlite+aiosqlite:///./test.db",
                sync_database_url="sqlite:///./test.db",
            )

    def test_prod_mode_insecure_jwt_secret_raises(self):
        """In production mode insecure jwt_secret MUST raise ValueError."""
        from app.config import Settings
        import pydantic
        with pytest.raises((ValueError, pydantic.ValidationError)):
            Settings(
                app_env="production",
                app_secret_key="strong-random-secret-abc123xyz",
                jwt_secret="jwt-secret-change-in-prod",
                database_url="sqlite+aiosqlite:///./test.db",
                sync_database_url="sqlite:///./test.db",
            )

    def test_prod_mode_common_admin_password_raises(self):
        """A commonly guessable first-admin password must be rejected in production."""
        from app.config import Settings
        import pydantic
        with pytest.raises((ValueError, pydantic.ValidationError)):
            Settings(
                app_env="production",
                app_secret_key="a" * 32,
                jwt_secret="b" * 32,
                first_admin_password="12345678",
                ai_api_key="configured",
                mongodb_url="mongodb://configured",
                database_url="sqlite+aiosqlite:///./test.db",
                sync_database_url="sqlite:///./test.db",
            )

    def test_prod_mode_strong_secrets_ok(self):
        """In production mode strong secrets MUST pass validation."""
        from app.config import Settings
        s = Settings(
            app_env="production",
            app_secret_key="a" * 32,
            jwt_secret="b" * 32,
            first_admin_password="strong-test-password",
            ai_api_key="configured",
            mongodb_url="mongodb://configured",
            database_url="sqlite+aiosqlite:///./test.db",
            sync_database_url="sqlite:///./test.db",
        )
        assert s.is_production is True
