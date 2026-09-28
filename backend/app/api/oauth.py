import uuid
import logging
from fastapi import APIRouter, Depends, Request, HTTPException, status
from fastapi.responses import RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from authlib.integrations.starlette_client import OAuth
from starlette.config import Config

from app.database import get_db
from app.models import User
from app.security.auth import create_access_token, create_refresh_token, hash_password
from app.config import settings
from app.security.rate_limiter import auth_rate_limiter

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
    if not settings.google_client_id:
        raise HTTPException(status_code=500, detail="Google OAuth is not configured")
    redirect_uri = request.url_for('google_callback')
    redirect_uri = str(redirect_uri)
    if settings.is_production and redirect_uri.startswith("http://"):
        redirect_uri = redirect_uri.replace("http://", "https://")
    return await oauth.google.authorize_redirect(request, redirect_uri)

@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(status_code=500, detail="Google OAuth is not configured")
    try:
        token = await oauth.google.authorize_access_token(request)
        user_info = token.get('userinfo')
    except Exception as e:
        logger.error(f"Google OAuth failed: {e}")
        raise HTTPException(status_code=400, detail="Authentication failed")

    if not user_info or not user_info.get("email"):
        raise HTTPException(status_code=400, detail="Invalid user info from Google")

    email = user_info["email"]
    # Check if user exists
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        # Create new user
        user = User(
            id=str(uuid.uuid4()),
            username=user_info.get("name", email.split("@")[0]),
            email=email,
            password_hash=hash_password(str(uuid.uuid4())), # random password
            role="user",
            is_email_verified=True, # OAuth emails are verified
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    else:
        if not user.is_email_verified:
            user.is_email_verified = True
            await db.commit()

    # Generate tokens
    access_token = create_access_token(data={"sub": user.id})
    refresh_token = create_refresh_token(data={"sub": user.id})

    # Return redirect to frontend with tokens in URL hash parameters
    frontend_url = settings.frontend_url
    redirect_url = f"{frontend_url}/auth/callback#access_token={access_token}&refresh_token={refresh_token}"
    return RedirectResponse(url=redirect_url)


@router.get("/facebook/login", dependencies=[Depends(auth_rate_limiter)])
async def facebook_login(request: Request):
    if not settings.facebook_client_id:
        raise HTTPException(status_code=500, detail="Facebook OAuth is not configured")
    redirect_uri = request.url_for('facebook_callback')
    redirect_uri = str(redirect_uri)
    if settings.is_production and redirect_uri.startswith("http://"):
        redirect_uri = redirect_uri.replace("http://", "https://")
    return await oauth.facebook.authorize_redirect(request, redirect_uri)

@router.get("/facebook/callback")
async def facebook_callback(request: Request, db: AsyncSession = Depends(get_db)):
    if not settings.facebook_client_id:
        raise HTTPException(status_code=500, detail="Facebook OAuth is not configured")
    try:
        token = await oauth.facebook.authorize_access_token(request)
        resp = await oauth.facebook.get('me?fields=id,name', token=token)
        user_info = resp.json()
    except Exception as e:
        logger.error(f"Facebook OAuth failed: {e}")
        raise HTTPException(status_code=400, detail="Authentication failed")

    if not user_info:
        raise HTTPException(status_code=400, detail="Invalid user info from Facebook")

    # Fallback if email is missing
    email = user_info.get("email")
    if not email:
        facebook_id = user_info.get("id", str(uuid.uuid4()))
        email = f"{facebook_id}@facebook-user.docuflow.local"

    # Check if user exists
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        # Create new user
        user = User(
            id=str(uuid.uuid4()),
            username=user_info.get("name", email.split("@")[0]),
            email=email,
            password_hash=hash_password(str(uuid.uuid4())), # random password
            role="user",
            is_email_verified=True, # OAuth emails are verified
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    else:
        if not user.is_email_verified:
            user.is_email_verified = True
            await db.commit()

    # Generate tokens
    access_token = create_access_token(data={"sub": user.id})
    refresh_token = create_refresh_token(data={"sub": user.id})

    # Return redirect to frontend with tokens in URL hash parameters
    frontend_url = settings.frontend_url
    redirect_url = f"{frontend_url}/auth/callback#access_token={access_token}&refresh_token={refresh_token}"
    return RedirectResponse(url=redirect_url)
