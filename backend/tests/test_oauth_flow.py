"""
ConvertXAI — OAuth2 Login & Callback Tests
Verifies placeholder rejection, status inspection, dynamic provider registration,
session persistence, token issuance, and inactive-user protection.
"""

import urllib.parse
import uuid
from unittest.mock import AsyncMock, MagicMock

import app.api.oauth as oauth_module
import pytest
from app.config import settings
from app.database import AsyncSessionLocal, create_tables
from app.models.core import Session, User
from app.security.auth import decode_token
from app.security.rate_limiter import auth_rate_limiter
from sqlalchemy import select


@pytest.fixture
def restore_oauth_state():
    """Preserve original OAuth settings, registered clients, and rate-limiter buckets across tests."""
    orig_g_id = settings.google_client_id
    orig_g_sec = settings.google_client_secret
    orig_f_id = settings.facebook_client_id
    orig_f_sec = settings.facebook_client_secret
    orig_admin_email = settings.first_admin_email
    orig_clients = dict(getattr(oauth_module.oauth, "_clients", {}))
    orig_registry = dict(getattr(oauth_module.oauth, "_registry", {}))
    orig_creds = dict(oauth_module._registered_credentials)
    orig_cfg = dict(oauth_module.config_data)
    auth_rate_limiter.in_memory_requests.clear()

    yield

    settings.google_client_id = orig_g_id
    settings.google_client_secret = orig_g_sec
    settings.facebook_client_id = orig_f_id
    settings.facebook_client_secret = orig_f_sec
    settings.first_admin_email = orig_admin_email
    oauth_module.config_data.clear()
    oauth_module.config_data.update(orig_cfg)
    oauth_module._registered_credentials.clear()
    oauth_module._registered_credentials.update(orig_creds)
    if hasattr(oauth_module.oauth, "_clients"):
        oauth_module.oauth._clients.clear()
        oauth_module.oauth._clients.update(orig_clients)
    if hasattr(oauth_module.oauth, "_registry"):
        oauth_module.oauth._registry.clear()
        oauth_module.oauth._registry.update(orig_registry)
    auth_rate_limiter.in_memory_requests.clear()


def test_is_oauth_configured_rejects_placeholders():
    assert oauth_module.is_oauth_configured("", "real_secret_value") is False
    assert oauth_module.is_oauth_configured("REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID", "real_secret_value") is False
    assert oauth_module.is_oauth_configured("123456-real-id.apps.googleusercontent.com", "CHANGE_ME_SECRET") is False
    assert oauth_module.is_oauth_configured("your_client_id", "your_client_secret") is False
    assert (
        oauth_module.is_oauth_configured("123456-real-id.apps.googleusercontent.com", "GOCSPX-real-secret-value")
        is True
    )


@pytest.mark.asyncio
async def test_oauth_status_and_unconfigured_redirects(async_client, restore_oauth_state):
    settings.google_client_id = "REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID"
    settings.google_client_secret = "REPLACE_WITH_NEW_ROTATED_GOOGLE_SECRET"
    settings.facebook_client_id = ""
    settings.facebook_client_secret = ""

    status_resp = await async_client.get("/api/auth/oauth/status")
    assert status_resp.status_code == 200
    assert status_resp.json() == {
        "google": {"configured": False},
        "facebook": {"configured": False},
    }

    g_resp = await async_client.get("/api/auth/oauth/google/login", follow_redirects=False)
    assert g_resp.status_code in (302, 307)
    assert g_resp.headers["location"].endswith("/login?error=google_oauth_not_configured")

    f_resp = await async_client.get("/api/auth/oauth/facebook/login", follow_redirects=False)
    assert f_resp.status_code in (302, 307)
    assert f_resp.headers["location"].endswith("/login?error=facebook_oauth_not_configured")


@pytest.mark.asyncio
async def test_google_login_normalizes_loopback_redirect_uri(async_client, restore_oauth_state):
    settings.google_client_id = "1234567890-test.apps.googleusercontent.com"
    settings.google_client_secret = "GOCSPX-test-secret-123456"

    captured = {}

    async def fake_authorize_redirect(request, redirect_uri):
        from fastapi.responses import RedirectResponse

        captured["redirect_uri"] = redirect_uri
        assert hasattr(request, "session")
        return RedirectResponse(url="https://accounts.google.com/o/oauth2/v2/auth?state=teststate")

    mock_google = MagicMock()
    mock_google.authorize_redirect = AsyncMock(side_effect=fake_authorize_redirect)
    oauth_module.oauth._clients["google"] = mock_google

    resp = await async_client.get(
        "/api/auth/oauth/google/login",
        headers={"host": "127.0.0.1:8000"},
        follow_redirects=False,
    )
    assert resp.status_code in (302, 307)
    assert captured["redirect_uri"] == "http://localhost:8000/api/auth/oauth/google/callback"


@pytest.mark.asyncio
async def test_google_callback_provisions_user_session_and_valid_tokens(async_client, restore_oauth_state):
    await create_tables()
    settings.google_client_id = "1234567890-test.apps.googleusercontent.com"
    settings.google_client_secret = "GOCSPX-test-secret-123456"

    unique_email = f"oauth_user_{uuid.uuid4().hex[:8]}@gmail.com"
    mock_google = MagicMock()
    mock_google.authorize_access_token = AsyncMock(
        return_value={
            "access_token": "google_access_tok",
            "userinfo": {
                "email": unique_email,
                "name": "OAuth Verified User",
                "picture": "https://lh3.googleusercontent.com/avatar.png",
            },
        }
    )
    oauth_module.oauth._clients["google"] = mock_google

    resp = await async_client.get("/api/auth/oauth/google/callback?code=fake&state=s", follow_redirects=False)
    assert resp.status_code in (302, 307)

    location = resp.headers["location"]
    assert "/auth/callback#" in location
    fragment = urllib.parse.urlsplit(location).fragment
    frag_params = urllib.parse.parse_qs(fragment)
    access_token = frag_params["access_token"][0]
    refresh_token = frag_params["refresh_token"][0]

    assert "refresh_token=" in (resp.headers.get("set-cookie") or "")

    payload = decode_token(access_token)
    user_id = payload["sub"]

    async with AsyncSessionLocal() as session:
        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one()
        assert user.email == unique_email
        assert user.is_email_verified is True
        assert user.last_login_at is not None

        db_sess = (
            await session.execute(select(Session).where(Session.refresh_token == refresh_token))
        ).scalar_one_or_none()
        assert db_sess is not None
        assert db_sess.user_id == user_id

    me_resp = await async_client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == unique_email


@pytest.mark.asyncio
async def test_google_callback_blocks_inactive_user(async_client, restore_oauth_state):
    await create_tables()
    settings.google_client_id = "1234567890-test.apps.googleusercontent.com"
    settings.google_client_secret = "GOCSPX-test-secret-123456"

    inactive_email = f"disabled_oauth_{uuid.uuid4().hex[:8]}@gmail.com"
    async with AsyncSessionLocal() as session:
        session.add(
            User(
                id=str(uuid.uuid4()),
                email=inactive_email,
                username=f"disabled_{uuid.uuid4().hex[:6]}",
                hashed_password="x",
                is_active=False,
                is_email_verified=True,
            )
        )
        await session.commit()

    mock_google = MagicMock()
    mock_google.authorize_access_token = AsyncMock(
        return_value={"userinfo": {"email": inactive_email, "name": "Disabled"}}
    )
    oauth_module.oauth._clients["google"] = mock_google

    resp = await async_client.get("/api/auth/oauth/google/callback?code=fake&state=s", follow_redirects=False)
    assert resp.status_code in (302, 307)
    assert resp.headers["location"].endswith("/login?error=account_disabled")


@pytest.mark.asyncio
async def test_facebook_callback_handles_user_without_email(async_client, restore_oauth_state):
    await create_tables()
    settings.facebook_client_id = "987654321098765"
    settings.facebook_client_secret = "fb_app_secret_987654321"

    fb_id = f"fb_{uuid.uuid4().hex[:10]}"
    mock_fb_resp = MagicMock()
    mock_fb_resp.json.return_value = {
        "id": fb_id,
        "name": "Facebook User",
        "picture": {"data": {"url": "https://graph.facebook.com/avatar.jpg"}},
    }
    mock_fb = MagicMock()
    mock_fb.authorize_access_token = AsyncMock(return_value={"access_token": "fb_tok"})
    mock_fb.get = AsyncMock(return_value=mock_fb_resp)
    oauth_module.oauth._clients["facebook"] = mock_fb

    resp = await async_client.get("/api/auth/oauth/facebook/callback?code=fake&state=s", follow_redirects=False)
    assert resp.status_code in (302, 307)
    assert "/auth/callback#access_token=" in resp.headers["location"]

    async with AsyncSessionLocal() as session:
        user = (
            await session.execute(select(User).where(User.email == f"{fb_id}@facebook-user.convertxai.local"))
        ).scalar_one_or_none()
        assert user is not None
        assert user.avatar_url == "https://graph.facebook.com/avatar.jpg"


def test_config_non_placeholder_overrides_include_oauth_keys(tmp_path, monkeypatch):
    from app.config import Settings

    root_env = tmp_path / ".env"
    backend_env = tmp_path / "backend" / ".env"
    backend_env.parent.mkdir(parents=True)

    root_env.write_text(
        "GOOGLE_CLIENT_ID=real-root-google-id.apps.googleusercontent.com\n"
        "GOOGLE_CLIENT_SECRET=GOCSPX-real-root-google-secret\n",
        encoding="utf-8",
    )
    backend_env.write_text(
        "GOOGLE_CLIENT_ID=REPLACE_WITH_GOOGLE_CLIENT_ID\nGOOGLE_CLIENT_SECRET=REPLACE_WITH_NEW_GOOGLE_CLIENT_SECRET\n",
        encoding="utf-8",
    )

    fake_file = backend_env.parent / "app" / "config.py"
    fake_file.parent.mkdir(parents=True)
    monkeypatch.setattr("app.config.__file__", str(fake_file))

    s = Settings(_env_file=(str(root_env), str(backend_env)))
    assert s.google_client_id == "real-root-google-id.apps.googleusercontent.com"
    assert s.google_client_secret == "GOCSPX-real-root-google-secret"


@pytest.mark.asyncio
async def test_google_callback_promotes_configured_admin_email_new_and_existing(async_client, restore_oauth_state):
    await create_tables()
    settings.google_client_id = "1234567890-test.apps.googleusercontent.com"
    settings.google_client_secret = "GOCSPX-test-secret-123456"

    # 1. Brand-new Google user matching configured FIRST_ADMIN_EMAIL gets admin + enterprise immediately
    new_admin_email = f"New_Admin_{uuid.uuid4().hex[:8]}@gmail.com"
    settings.first_admin_email = new_admin_email

    mock_google_new = MagicMock()
    mock_google_new.authorize_access_token = AsyncMock(
        return_value={"userinfo": {"email": new_admin_email.lower(), "email_verified": True, "name": "Primary Admin"}}
    )
    oauth_module.oauth._clients["google"] = mock_google_new

    resp_new = await async_client.get("/api/auth/oauth/google/callback?code=fake&state=s", follow_redirects=False)
    assert resp_new.status_code in (302, 307)
    frag = urllib.parse.urlparse(resp_new.headers["location"]).fragment
    access_token_new = urllib.parse.parse_qs(frag)["access_token"][0]
    assert decode_token(access_token_new)["role"] == "admin"

    me_new = await async_client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token_new}"})
    assert me_new.status_code == 200
    assert me_new.json()["role"] == "admin"
    assert me_new.json()["plan"] == "enterprise"

    # 2. Existing standard user matching FIRST_ADMIN_EMAIL is promoted on Google login
    existing_email = f"Existing_User_{uuid.uuid4().hex[:8]}@gmail.com"
    settings.first_admin_email = f"  {existing_email.upper()}  "
    async with AsyncSessionLocal() as session:
        session.add(
            User(
                id=str(uuid.uuid4()),
                email=existing_email.lower(),
                username=f"std_{uuid.uuid4().hex[:6]}",
                hashed_password="x",
                role="user",
                plan="free",
                is_active=True,
                is_email_verified=True,
            )
        )
        await session.commit()

    mock_google_existing = MagicMock()
    mock_google_existing.authorize_access_token = AsyncMock(
        return_value={"userinfo": {"email": existing_email.lower(), "email_verified": True, "name": "Promoted Admin"}}
    )
    oauth_module.oauth._clients["google"] = mock_google_existing

    resp_existing = await async_client.get("/api/auth/oauth/google/callback?code=fake&state=s", follow_redirects=False)
    assert resp_existing.status_code in (302, 307)
    frag_existing = urllib.parse.urlparse(resp_existing.headers["location"]).fragment
    access_token_existing = urllib.parse.parse_qs(frag_existing)["access_token"][0]
    assert decode_token(access_token_existing)["role"] == "admin"

    me_existing = await async_client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token_existing}"})
    assert me_existing.status_code == 200
    assert me_existing.json()["role"] == "admin"
    assert me_existing.json()["plan"] == "enterprise"


@pytest.mark.asyncio
async def test_facebook_callback_never_promotes_to_admin(async_client, restore_oauth_state):
    await create_tables()
    settings.facebook_client_id = "987654321098765"
    settings.facebook_client_secret = "fb_app_secret_987654321"
    fb_email = f"fb_admin_check_{uuid.uuid4().hex[:8]}@gmail.com"
    settings.first_admin_email = fb_email

    mock_fb_resp = MagicMock()
    mock_fb_resp.json.return_value = {"id": uuid.uuid4().hex[:10], "name": "FB User", "email": fb_email}
    mock_fb = MagicMock()
    mock_fb.authorize_access_token = AsyncMock(return_value={"access_token": "fb_tok"})
    mock_fb.get = AsyncMock(return_value=mock_fb_resp)
    oauth_module.oauth._clients["facebook"] = mock_fb

    resp = await async_client.get("/api/auth/oauth/facebook/callback?code=fake&state=s", follow_redirects=False)
    assert resp.status_code in (302, 307)
    frag = urllib.parse.urlparse(resp.headers["location"]).fragment
    access_token = urllib.parse.parse_qs(frag)["access_token"][0]
    assert decode_token(access_token)["role"] == "user"
