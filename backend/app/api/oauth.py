import uuid
import logging
import urllib.parse
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from authlib.integrations.starlette_client import OAuth
from starlette.config import Config

from app.database import get_db
from app.models.core import User, Session
from app.security.auth import create_access_token, create_refresh_token, hash_password
from app.config import settings
from app.security.rate_limiter import auth_rate_limiter
from app.utils.observability import log_event

logger = logging.getLogger("docuflow.oauth")
router = APIRouter(prefix="/api/auth/oauth", tags=["OAuth"])

# Authlib OAuth setup
config_data = {}
if settings.google_client_id and settings.google_client_secret:
    config_data['GOOGLE_CLIENT_ID'] = settings.google_client_id
    config_data['GOOGLE_CLIENT_SECRET'] = settings.google_client_secret

if settings.facebook_client_id and settings.facebook_client_secret:
    config_data['FACEBOOK_CLIENT_ID'] = settings.facebook_client_id
    config_data['FACEBOOK_CLIENT_SECRET'] = settings.facebook_client_secret

starlette_config = Config(environ=config_data)
oauth = OAuth(starlette_config)

if settings.google_client_id:
    oauth.register(
        name='google',
        server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
        client_kwargs={
            'scope': 'openid email profile'
        }
    )

if settings.facebook_client_id:
    oauth.register(
        name='facebook',
        api_base_url='https://graph.facebook.com/v19.0/',
        access_token_url='https://graph.facebook.com/v19.0/oauth/access_token',
        authorize_url='https://www.facebook.com/v19.0/dialog/oauth',
        client_kwargs={
            'scope': 'public_profile email'
        }
    )


@router.get("/google/login", dependencies=[Depends(auth_rate_limiter)])
async def google_login(request: Request):
    if not settings.google_client_id or not settings.google_client_secret:
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=google_oauth_not_configured"
        )
    redirect_uri = str(request.url_for('google_callback'))
    # Normalize 127.0.0.1 to localhost to match Google Developer Console callback
    if "127.0.0.1:8000" in redirect_uri:
        redirect_uri = redirect_uri.replace("127.0.0.1:8000", "localhost:8000")
    if settings.is_production and redirect_uri.startswith("http://"):
        redirect_uri = redirect_uri.replace("http://", "https://")
    return await oauth.google.authorize_redirect(request, redirect_uri)


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    if not settings.google_client_id or not settings.google_client_secret:
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=google_oauth_not_configured"
        )
    try:
        token = await oauth.google.authorize_access_token(request)
        user_info = token.get('userinfo')
    except Exception as e:
        logger.error(f"Google OAuth failed: {e}")
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=google_auth_failed"
        )

    if not user_info or not user_info.get("email"):
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=invalid_google_user_info"
        )

    email = user_info["email"].strip().lower()
    full_name = user_info.get("name")
    avatar_url = user_info.get("picture")

    # Check if user exists
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        # Create new unique username
        raw_name = full_name or email.split("@")[0]
        base_username = "".join(c for c in raw_name.replace(" ", "_") if c.isalnum() or c in "_-")[:40] or "user"
        stmt_u = select(User).where(User.username == base_username)
        if (await db.execute(stmt_u)).scalars().first():
            base_username = f"{base_username[:30]}_{uuid.uuid4().hex[:6]}"

        user = User(
            id=str(uuid.uuid4()),
            username=base_username,
            email=email,
            hashed_password=hash_password(str(uuid.uuid4())),
            full_name=full_name or base_username,
            avatar_url=avatar_url,
            role="user",
            is_email_verified=True,
            is_active=True,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        log_event("user.registered_oauth", user_id=user.id, provider="google")
    else:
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
        if updated:
            await db.commit()

    # Generate tokens
    access_token = create_access_token(data={"sub": user.id})
    refresh_token = create_refresh_token(data={"sub": user.id})

    # Store user session in DB so /auth/refresh operates seamlessly
    session = Session(
        id=str(uuid.uuid4()),
        user_id=user.id,
        refresh_token=refresh_token,
        ip_address=request.client.host if request and request.client else None,
        user_agent=request.headers.get("user-agent") if request else None,
        expires_at=(
            datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_token_expire_days)
        ).replace(tzinfo=None),
    )
    db.add(session)
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    log_event("user.logged_in_oauth", user_id=user.id, provider="google")

    # Redirect to frontend callback with tokens in URL hash parameters
    frontend_url = settings.frontend_url
    redirect_url = f"{frontend_url}/auth/callback#access_token={access_token}&refresh_token={refresh_token}"
    return RedirectResponse(url=redirect_url)


@router.get("/facebook/login", dependencies=[Depends(auth_rate_limiter)])
async def facebook_login(request: Request):
    if not settings.facebook_client_id or not settings.facebook_client_secret:
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=facebook_oauth_not_configured"
        )
    redirect_uri = str(request.url_for('facebook_callback'))
    # Normalize 127.0.0.1 to localhost
    if "127.0.0.1:8000" in redirect_uri:
        redirect_uri = redirect_uri.replace("127.0.0.1:8000", "localhost:8000")
    if settings.is_production and redirect_uri.startswith("http://"):
        redirect_uri = redirect_uri.replace("http://", "https://")
    return await oauth.facebook.authorize_redirect(request, redirect_uri)


@router.get("/facebook/callback")
async def facebook_callback(request: Request, db: AsyncSession = Depends(get_db)):
    if not settings.facebook_client_id or not settings.facebook_client_secret:
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=facebook_oauth_not_configured"
        )
    try:
        token = await oauth.facebook.authorize_access_token(request)
        resp = await oauth.facebook.get('me?fields=id,name,email,picture.width(200)', token=token)
        user_info = resp.json()
    except Exception as e:
        logger.error(f"Facebook OAuth failed: {e}")
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=facebook_auth_failed"
        )

    if not user_info:
        return RedirectResponse(
            url=f"{settings.frontend_url}/login?error=invalid_facebook_user_info"
        )

    email = user_info.get("email")
    if email:
        email = email.strip().lower()
    else:
        facebook_id = user_info.get("id", str(uuid.uuid4()))
        email = f"{facebook_id}@facebook-user.docuflow.local"

    full_name = user_info.get("name")
    avatar_url = None
    if isinstance(user_info.get("picture"), dict):
        avatar_url = user_info["picture"].get("data", {}).get("url")

    # Check if user exists
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raw_name = full_name or email.split("@")[0]
        base_username = "".join(c for c in raw_name.replace(" ", "_") if c.isalnum() or c in "_-")[:40] or "user"
        stmt_u = select(User).where(User.username == base_username)
        if (await db.execute(stmt_u)).scalars().first():
            base_username = f"{base_username[:30]}_{uuid.uuid4().hex[:6]}"

        user = User(
            id=str(uuid.uuid4()),
            username=base_username,
            email=email,
            hashed_password=hash_password(str(uuid.uuid4())),
            full_name=full_name or base_username,
            avatar_url=avatar_url,
            role="user",
            is_email_verified=True,
            is_active=True,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        log_event("user.registered_oauth", user_id=user.id, provider="facebook")
    else:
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
        if updated:
            await db.commit()

    # Generate tokens
    access_token = create_access_token(data={"sub": user.id})
    refresh_token = create_refresh_token(data={"sub": user.id})

    # Store user session in DB
    session = Session(
        id=str(uuid.uuid4()),
        user_id=user.id,
        refresh_token=refresh_token,
        ip_address=request.client.host if request and request.client else None,
        user_agent=request.headers.get("user-agent") if request else None,
        expires_at=(
            datetime.now(timezone.utc) + timedelta(days=settings.jwt_refresh_token_expire_days)
        ).replace(tzinfo=None),
    )
    db.add(session)
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    log_event("user.logged_in_oauth", user_id=user.id, provider="facebook")

    # Return redirect to frontend with tokens in URL hash parameters
    frontend_url = settings.frontend_url
    redirect_url = f"{frontend_url}/auth/callback#access_token={access_token}&refresh_token={refresh_token}"
    return RedirectResponse(url=redirect_url)

