"""
Regression tests for ConvertXAI security hardening:
1. JWT algorithm confusion prevention (reject 'none', HS256 rejected when RS256 enforced, etc.)
2. Untrusted X-Forwarded-For IP spoofing blocked in abuse detection middleware
3. Direct upload endpoint rejects dangerous file magic bytes & empty files
4. Static/raw file serving includes sandboxing CSP and nosniff headers
"""

import pytest
from app.config import settings
from app.main import app
from app.security.auth import (
    create_email_verification_token,
    create_password_reset_token,
    decode_email_verification_token,
    decode_password_reset_token,
    decode_token,
)
from app.security.rate_limiter import extract_client_ip
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from httpx import ASGITransport, AsyncClient
from jose import JWTError, jwt
from starlette.requests import Request


def _make_rsa_pair() -> tuple[str, str]:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    priv = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    pub = (
        key.public_key()
        .public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode()
    )
    return priv, pub


def test_decode_token_rejects_alg_none():
    """JWT with alg=none must always be rejected."""
    import base64
    import json

    header = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    payload = base64.urlsafe_b64encode(json.dumps({"sub": "admin", "type": "access"}).encode()).rstrip(b"=").decode()
    forged = f"{header}.{payload}."

    with pytest.raises(JWTError):
        decode_token(forged)


def test_decode_token_prevents_hs256_confusion_when_rs256_enforced(monkeypatch):
    """When RS256 is active with public key, HS256-signed tokens (even using public key or secret) must fail."""
    import base64
    import hashlib
    import hmac
    import json

    priv, pub = _make_rsa_pair()
    monkeypatch.setattr(settings, "jwt_algorithm", "RS256")
    monkeypatch.setattr(settings, "jwt_private_key", priv)
    monkeypatch.setattr(settings, "jwt_public_key", pub)

    def _b64url(data: bytes) -> str:
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

    header_b64 = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url(json.dumps({"sub": "attacker", "type": "access"}, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    pub_bytes = pub.encode("utf-8") if isinstance(pub, str) else pub
    sig_b64 = _b64url(hmac.new(pub_bytes, signing_input, hashlib.sha256).digest())
    confused_token = f"{header_b64}.{payload_b64}.{sig_b64}"

    with pytest.raises(JWTError):
        decode_token(confused_token)

    secret_token = jwt.encode({"sub": "attacker", "type": "access"}, settings.jwt_secret, algorithm="HS256")
    with pytest.raises(JWTError):
        decode_token(secret_token)


def test_verification_and_reset_tokens_support_rs256(monkeypatch):
    """Email verification and password reset tokens must honor RS256 signing configuration."""
    priv, pub = _make_rsa_pair()
    monkeypatch.setattr(settings, "jwt_algorithm", "RS256")
    monkeypatch.setattr(settings, "jwt_private_key", priv)
    monkeypatch.setattr(settings, "jwt_public_key", pub)

    ev_token = create_email_verification_token("u1", "u1@example.com")
    pr_token = create_password_reset_token("u1", "u1@example.com")

    assert decode_email_verification_token(ev_token)["sub"] == "u1"
    assert decode_password_reset_token(pr_token)["sub"] == "u1"


def test_untrusted_client_cannot_spoof_loopback_via_xff():
    """
    A direct client on a public IP (not in TRUSTED_PROXY_NETWORKS) must NOT be able
    to spoof X-Forwarded-For: 127.0.0.1 to evade IP bans or quarantine.
    """
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/.env",
        "headers": [(b"x-forwarded-for", b"127.0.0.1")],
        "client": ("203.0.113.50", 54321),
    }
    req = Request(scope)
    assert extract_client_ip(req) == "203.0.113.50"


@pytest.mark.asyncio
async def test_upload_direct_blocks_dangerous_executable(tmp_path, monkeypatch):
    """Direct upload endpoint must block PE/MZ executables and empty files."""
    from app.services.storage.storage_service import generate_signed_download_token

    monkeypatch.setattr(settings, "storage_local_path", str(tmp_path))
    rel_path = "user_1/test_payload.pdf"
    sig = generate_signed_download_token(rel_path)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Empty file
        res_empty = await client.post(
            f"/api/files/upload/direct?path={rel_path}&token={sig}",
            files={"file": ("empty.pdf", b"", "application/pdf")},
        )
        assert res_empty.status_code == 400

        # Disguised Windows executable (MZ header)
        res_exe = await client.post(
            f"/api/files/upload/direct?path={rel_path}&token={sig}",
            files={"file": ("evil.pdf", b"MZ\x90\x00\x03\x00\x00\x00" + b"A" * 64, "application/pdf")},
        )
        assert res_exe.status_code == 415


@pytest.mark.asyncio
async def test_serve_local_file_sets_sandbox_csp_header(tmp_path, monkeypatch):
    """Static/local file endpoint must include sandbox CSP and nosniff headers."""
    monkeypatch.setattr(settings, "storage_local_path", str(tmp_path))
    pub_dir = tmp_path / "public"
    pub_dir.mkdir(parents=True, exist_ok=True)
    sample = pub_dir / "note.txt"
    sample.write_text("hello convertx", encoding="utf-8")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/files/static/public/note.txt")
        assert res.status_code == 200
        assert res.headers.get("X-Content-Type-Options") == "nosniff"
        assert "sandbox" in (res.headers.get("Content-Security-Policy") or "")


def test_prod_and_staging_reject_placeholder_and_short_secrets(monkeypatch):
    """Staging and production must fail fast on template placeholders or short keys/passwords."""
    from app.config import Settings

    monkeypatch.setattr("app.config.load_non_placeholder_env_overrides", dict)

    base_kwargs = {
        "_env_file": None,
        "app_secret_key": "a" * 32,
        "jwt_secret": "b" * 32,
        "first_admin_password": "StrongAdminPass!2026",
        "ai_api_key": "sk-configured-test-key",
        "groq_api_key": "",
        "mongodb_url": "mongodb://configured.example.com/db",
        "database_url": "sqlite+aiosqlite:///./test.db",
        "sync_database_url": "sqlite:///./test.db",
    }

    for env_name in ("staging", "production"):
        with pytest.raises(ValueError, match="APP_SECRET_KEY"):
            Settings(**{**base_kwargs, "app_env": env_name, "app_secret_key": "CHANGE_ME_APP_SECRET_KEY_64_HEX"})

        with pytest.raises(ValueError, match="APP_SECRET_KEY"):
            Settings(**{**base_kwargs, "app_env": env_name, "app_secret_key": "too-short-secret"})

        with pytest.raises(ValueError, match="JWT_SECRET"):
            Settings(**{**base_kwargs, "app_env": env_name, "jwt_secret": "REPLACE_WITH_JWT_SECRET_64_HEX"})

        with pytest.raises(ValueError, match="FIRST_ADMIN_PASSWORD"):
            Settings(**{**base_kwargs, "app_env": env_name, "first_admin_password": "Short1!"})

        with pytest.raises(ValueError, match="FIRST_ADMIN_PASSWORD"):
            Settings(**{**base_kwargs, "app_env": env_name, "first_admin_password": "CHANGE_ME_ADMIN_PASSWORD"})

        with pytest.raises(ValueError, match="AI_API_KEY"):
            Settings(**{**base_kwargs, "app_env": env_name, "ai_api_key": "REPLACE_WITH_NEW_GROQ_API_KEY"})

        with pytest.raises(ValueError, match="MONGODB_URL"):
            Settings(**{**base_kwargs, "app_env": env_name, "mongodb_url": "REPLACE_WITH_ROTATED_MONGODB_ATLAS_URI"})
