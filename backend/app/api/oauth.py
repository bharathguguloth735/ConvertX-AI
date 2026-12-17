import logging
import urllib.parse
import uuid
from datetime import datetime, timezone
from typing import Dict, Optional, Tuple, TypedDict

from authlib.integrations.starlette_client import OAuth
from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from starlette.config import Config

from app.config import is_placeholder_value, settings
from app.database import get_db
from app.models.core import SubscriptionPlan, User, UserRole
from app.security.auth import hash_password, is_configured_admin_email, sync_configured_admin_user
from app.security.rate_limiter import auth_rate_limiter, is_trusted_proxy
from app.services.login_audit import record_login_attempt
from app.utils.observability import log_event

logger = logging.getLogger("convertxai.oauth")
router = APIRouter(prefix="/api/auth/oauth", tags=["OAuth"])


def is_oauth_configured(client_id: str, client_secret: str) -> bool:
    """Return True only if credentials are set and are not placeholder template values."""
    if is_placeholder_value(client_id) or is_placeholder_value(client_secret):
        return False
    return len(client_id.strip()) > 5 and len(client_secret.strip()) > 5


# Authlib OAuth setup
config_data: Dict[str, str] = {}
starlette_config = Config(environ=config_data)
oauth = OAuth(starlette_config)
_registered_credentials: Dict[str, Tuple[str, str]] = {}


class _OAuthRegisterKwargs(TypedDict, total=False):
    server_metadata_url: str
    api_base_url: str
    access_token_url: str
    authorize_url: str
    client_kwargs: Dict[str, str]


class _OAuthProviderSpec(TypedDict):
    env_prefix: str
    register_kwargs: _OAuthRegisterKwargs


_OAUTH_PROVIDER_SPECS: Dict[str, _OAuthProviderSpec] = {
    "google": {
        "env_prefix": "GOOGLE",
        "register_kwargs": {
            "server_metadata_url": "https://accounts.google.com/.well-known/openid-configuration",
            "client_kwargs": {"scope": "openid email profile"},
        },
    },
    "facebook": {
        "env_prefix": "FACEBOOK",
        "register_kwargs": {
            "api_base_url": "https://graph.facebook.com/v19.0/",
            "access_token_url": "https://graph.facebook.com/v19.0/oauth/access_token",
            "authorize_url": "https://www.facebook.com/v19.0/dialog/oauth",
            "client_kwargs": {"scope": "public_profile email"},
        },
    },
}


def _get_provider_credentials(provider: str) -> Tuple[str, str]:
    """Return stripped (client_id, client_secret) for the requested OAuth provider."""
    if provider == "google":
        return (
            (settings.google_client_id or "").strip(),
            (settings.google_client_secret or "").strip(),
        )
    if provider == "facebook":
        return (
            (settings.facebook_client_id or "").strip(),
            (settings.facebook_client_secret or "").strip(),
        )
    raise ValueError(f"Unsupported OAuth provider: {provider}")


def _ensure_oauth_client(provider: str):
    """
    Ensure the Authlib client for `provider` is registered with the current settings.
    Preserves explicitly mocked/injected clients while supporting dynamic settings changes.
    """
    creds = _get_provider_credentials(provider)
    if not is_oauth_configured(*creds):
        return None

    spec = _OAUTH_PROVIDER_SPECS[provider]
    prefix = spec["env_prefix"]

    # Preserve explicitly injected mocks (via attribute or `_clients`) in tests.
    if provider in oauth.__dict__:
        return oauth.__dict__[provider]
    existing = getattr(oauth, "_clients", {}).get(provider)
    if existing is not None and (
        _registered_credentials.get(provider) == creds
        or type(existing).__name__ not in ("StarletteOAuth2App", "StarletteRemoteApp")
    ):
        return existing

    # Update backing Config dictionary and (re-)register the client cleanly.
    config_data[f"{prefix}_CLIENT_ID"] = creds[0]
    config_data[f"{prefix}_CLIENT_SECRET"] = creds[1]
    if hasattr(oauth, "_clients"):
        oauth._clients.pop(provider, None)
    if hasattr(oauth, "_registry"):
        oauth._registry.pop(provider, None)

    register_kwargs = spec["register_kwargs"]
    oauth.register(name=provider, overwrite=False, **register_kwargs)
    _registered_credentials[provider] = creds
    return getattr(oauth, provider)


# Pre-register any configured providers on startup so callers inspecting `oauth.google` see them immediately.
_ensure_oauth_client("google")
_ensure_oauth_client("facebook")


def _frontend_login_error_url(error_code: str) -> str:
    base = (settings.frontend_url or "http://localhost:5175").strip().rstrip("/")
    return f"{base}/login?error={urllib.parse.quote(error_code)}"


def _build_oauth_redirect_uri(request: Request, callback_route_name: str) -> str:
    """Build the canonical external OAuth callback URL matching developer console registration."""
    redirect_uri = str(request.url_for(callback_route_name))
    parsed = urllib.parse.urlsplit(redirect_uri)

    scheme = parsed.scheme
    netloc = parsed.netloc
    direct_host = request.client.host if request.client else ""

    if is_trusted_proxy(direct_host):
        fwd_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
        if fwd_proto in ("http", "https"):
            scheme = fwd_proto
        fwd_host = (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
        if fwd_host and "/" not in fwd_host and " " not in fwd_host:
            netloc = fwd_host

    # Normalize 127.0.0.1 -> localhost so session cookies and OAuth Console redirect URIs stay aligned
    if netloc == "127.0.0.1":
        netloc = "localhost"
    elif netloc.startswith("127.0.0.1:"):
        netloc = "localhost:" + netloc.split(":", 1)[1]

    if settings.is_production and scheme == "http":
        scheme = "https"

    return urllib.parse.urlunsplit((scheme, netloc, parsed.path, parsed.query, parsed.fragment))


async def _complete_oauth_login(
    *,
    request: Request,
    db: AsyncSession,
    provider: str,
    email: str,
    full_name: Optional[str],
    avatar_url: Optional[str],
    email_verified: bool = True,
) -> RedirectResponse:
    """Provision or update the OAuth user, create a persistent session, and issue tokens."""
    normalized_email = email.strip().lower()
    grant_configured_admin = bool(
        provider == "google" and email_verified and is_configured_admin_email(normalized_email)
    )
    stmt = select(User).where(func.lower(User.email) == normalized_email)
    user = (await db.execute(stmt)).scalars().first()

    if not user:
        raw_name = full_name or normalized_email.split("@")[0]
        base_username = "".join(c for c in raw_name.replace(" ", "_") if c.isalnum() or c in "_-")[:40] or "user"
        stmt_u = select(User).where(func.lower(User.username) == base_username.lower())
        if (await db.execute(stmt_u)).scalars().first():
            base_username = f"{base_username[:30]}_{uuid.uuid4().hex[:6]}"

        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
        user = User(
            id=str(uuid.uuid4()),
            username=base_username,
            email=normalized_email,
            hashed_password=hash_password(str(uuid.uuid4())),
            full_name=full_name or base_username,
            avatar_url=avatar_url,
            role=UserRole.ADMIN.value if grant_configured_admin else UserRole.USER.value,
            plan=SubscriptionPlan.ENTERPRISE.value if grant_configured_admin else SubscriptionPlan.FREE.value,
            is_email_verified=True,
            is_active=True,
            dpdp_consent_given=True,
            dpdp_consent_version="2026-DPA-v1",
            dpdp_consent_at=now_utc,
            analytics_consent=False,
            marketing_consent=False,
            ai_processing_consent=True,
            age_confirmed_18_plus=True,
            is_minor_account=False,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        log_event("user.registered_oauth", user_id=user.id, provider=provider)
    else:
        if not user.is_active:
            await record_login_attempt(
                identifier=user.email or user.username,
                status="failed",
                auth_method=provider,
                user_id=user.id,
                failure_reason="account_disabled",
                request=request,
            )
            return RedirectResponse(url=_frontend_login_error_url("account_disabled"))

        updated = False
        if not user.is_email_verified:
            user.is_email_verified = True
            updated = True
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
            updated = True
        if full_name and not user.full_name:
            user.full_name = full_name
            updated = True
        if grant_configured_admin and sync_configured_admin_user(user):
            updated = True
        if updated:
            await db.commit()

    from app.api.auth import issue_user_session

    access_token, refresh_token, _expires_at, _policy, cookie_max_age = await issue_user_session(
        user=user,
        request=request,
        db=db,
        response=None,
    )
    user.last_login_at = datetime.now(timezone.utc).replace(tzinfo=None)
    await db.commit()

    await record_login_attempt(
        identifier=user.email or user.username,
        status="success",
        auth_method=provider,
        user_id=user.id,
        request=request,
    )
    log_event(
        "user.logged_in_oauth", user_id=user.id, provider=provider, session_unlimited=_policy["session_unlimited"]
    )

    frontend_url = (settings.frontend_url or "http://localhost:5175").strip().rstrip("/")
    redirect_url = f"{frontend_url}/auth/callback#access_token={access_token}&refresh_token={refresh_token}"
    response = RedirectResponse(url=redirect_url)
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=bool(settings.is_production or settings.app_env == "staging" or settings.enforce_https),
        samesite="lax",
        max_age=cookie_max_age,
        path="/api/auth",
    )
    return response


@router.get("/status")
async def oauth_provider_status():
    """Return availability status of configured OAuth providers without exposing secrets."""
    return {
        "google": {"configured": is_oauth_configured(settings.google_client_id, settings.google_client_secret)},
        "facebook": {"configured": is_oauth_configured(settings.facebook_client_id, settings.facebook_client_secret)},
    }


@router.get("/google/login", dependencies=[Depends(auth_rate_limiter)])
async def google_login(request: Request):
    client = _ensure_oauth_client("google")
    if client is None:
        logger.warning("Google OAuth initiated but credentials are not configured or are placeholders.")
        return RedirectResponse(url=_frontend_login_error_url("google_oauth_not_configured"))

    redirect_uri = _build_oauth_redirect_uri(request, "google_callback")
    return await client.authorize_redirect(request, redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    client = _ensure_oauth_client("google")
    if client is None:
        return RedirectResponse(url=_frontend_login_error_url("google_oauth_not_configured"))

    if request.query_params.get("error") == "access_denied":
        await record_login_attempt(
            identifier="google_oauth",
            status="failed",
            auth_method="google",
            failure_reason="user_cancelled",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("google_auth_failed"))

    try:
        token = await client.authorize_access_token(request)
        user_info = token.get("userinfo")
        if not user_info and token.get("id_token"):
            try:
                user_info = await client.parse_id_token(request, token)
            except Exception:
                user_info = None
        if not user_info and "access_token" in token:
            try:
                resp = await client.get("https://openidconnect.googleapis.com/v1/userinfo", token=token)
                user_info = resp.json()
            except Exception as fe:
                logger.debug(f"Direct Google userinfo lookup failed: {fe}")
    except Exception as e:
        logger.error(f"Google OAuth failed: {e}")
        await record_login_attempt(
            identifier="google_oauth",
            status="failed",
            auth_method="google",
            failure_reason="oauth_exchange_failed",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("google_auth_failed"))

    if not user_info or not user_info.get("email") or user_info.get("email_verified") is False:
        await record_login_attempt(
            identifier="google_oauth",
            status="failed",
            auth_method="google",
            failure_reason="invalid_user_info",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("invalid_google_user_info"))

    return await _complete_oauth_login(
        request=request,
        db=db,
        provider="google",
        email=user_info["email"],
        full_name=user_info.get("name"),
        avatar_url=user_info.get("picture"),
        email_verified=user_info.get("email_verified") is not False,
    )


@router.get("/facebook/login", dependencies=[Depends(auth_rate_limiter)])
async def facebook_login(request: Request):
    client = _ensure_oauth_client("facebook")
    if client is None:
        logger.warning("Facebook OAuth initiated but credentials are not configured or are placeholders.")
        return RedirectResponse(url=_frontend_login_error_url("facebook_oauth_not_configured"))

    redirect_uri = _build_oauth_redirect_uri(request, "facebook_callback")
    return await client.authorize_redirect(request, redirect_uri)


@router.get("/facebook/callback")
async def facebook_callback(request: Request, db: AsyncSession = Depends(get_db)):
    client = _ensure_oauth_client("facebook")
    if client is None:
        return RedirectResponse(url=_frontend_login_error_url("facebook_oauth_not_configured"))

    if request.query_params.get("error") == "access_denied":
        await record_login_attempt(
            identifier="facebook_oauth",
            status="failed",
            auth_method="facebook",
            failure_reason="user_cancelled",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("facebook_auth_failed"))

    try:
        token = await client.authorize_access_token(request)
        resp = await client.get("me?fields=id,name,email,picture.width(200)", token=token)
        user_info = resp.json()
    except Exception as e:
        logger.error(f"Facebook OAuth failed: {e}")
        await record_login_attempt(
            identifier="facebook_oauth",
            status="failed",
            auth_method="facebook",
            failure_reason="oauth_exchange_failed",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("facebook_auth_failed"))

    if not user_info:
        await record_login_attempt(
            identifier="facebook_oauth",
            status="failed",
            auth_method="facebook",
            failure_reason="invalid_user_info",
            request=request,
        )
        return RedirectResponse(url=_frontend_login_error_url("invalid_facebook_user_info"))

    email = user_info.get("email")
    if email:
        email = email.strip().lower()
    else:
        facebook_id = user_info.get("id", str(uuid.uuid4()))
        email = f"{facebook_id}@facebook-user.convertxai.local"

    avatar_url = None
    if isinstance(user_info.get("picture"), dict):
        avatar_url = user_info["picture"].get("data", {}).get("url")

    return await _complete_oauth_login(
        request=request,
        db=db,
        provider="facebook",
        email=email,
        full_name=user_info.get("name"),
        avatar_url=avatar_url,
        email_verified=False,
    )
