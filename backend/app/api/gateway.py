"""
ConvertXAI — API Gateway Integration & Architecture Diagnostics Endpoints
Provides:
1. GET /api/gateway/verify — Lightweight ForwardAuth target for Traefik / Kong
   to enforce centralized JWT + blacklist verification and coarse-grained admin RBAC.
2. GET /api/gateway/status — Non-sensitive status snapshot covering the gateway
   and CloudEvents Redis Pub/Sub event bus topology.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.event_bus import EventBus
from app.database import get_db
from app.models import User, UserRole
from app.security.auth import decode_token, is_token_blacklisted
from app.services.dependencies import get_event_bus
from app.services.event_subscribers import register_default_event_subscribers

router = APIRouter(prefix="/api/gateway", tags=["API Gateway"])


def _extract_gateway_token(request: Request) -> Optional[str]:
    """Extract JWT from Authorization Bearer header, access_token cookie, or query."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token

    cookie_token = request.cookies.get("access_token")
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()

    query_token = request.query_params.get("token")
    if query_token and query_token.strip():
        return query_token.strip()

    return None


@router.get("/verify")
async def gateway_forward_auth(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Centralized ForwardAuth endpoint invoked by Traefik/Kong before forwarding
    protected requests downstream. Returns 200 with verified identity headers,
    401 if unauthenticated/revoked, or 403 if an admin-prefixed route lacks admin role.
    """
    token = _extract_gateway_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Gateway authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        token_type = payload.get("type")
        jti = payload.get("jti")
        if not user_id or token_type != "access":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid gateway token",
            )
        if jti and await is_token_blacklisted(jti):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Gateway token has been revoked",
            )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired gateway token",
        )

    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account inactive or missing",
        )

    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    plan_val = user.plan.value if hasattr(user.plan, "value") else str(user.plan)

    forwarded_uri = request.headers.get("X-Forwarded-Uri") or request.headers.get("X-Original-URI") or ""
    if forwarded_uri.startswith(("/api/admin", "/api/v1/admin")):
        if role_val.lower() != UserRole.ADMIN.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Administrator privileges required",
            )

    request_id = getattr(request.state, "request_id", None) or request.headers.get("X-Request-ID", "")
    return Response(
        status_code=status.HTTP_200_OK,
        headers={
            "X-Gateway-Auth-Verified": "true",
            "X-Gateway-User-Id": str(user.id),
            "X-Gateway-User-Role": role_val,
            "X-Gateway-User-Plan": plan_val,
            "X-Gateway-Request-Id": str(request_id),
        },
    )


@router.get("/status")
async def gateway_and_eventbus_status(
    request: Request,
    bus: EventBus = Depends(get_event_bus),
):
    """Return non-sensitive API Gateway + CloudEvents EventBus diagnostic metadata."""
    register_default_event_subscribers(bus)
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "gateway": {
            "provider": "traefik",
            "forward_auth_endpoint": "/api/gateway/verify",
            "forwarded_via_gateway": bool(getattr(request.state, "gateway_forwarded_by", None)),
            "api_versions_supported": ["/api", "/api/v1"],
        },
        "event_bus": bus.get_stats(),
    }
