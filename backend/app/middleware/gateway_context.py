"""
ConvertXAI — API Gateway Context & Anti-Spoofing Middleware
Purges client-forged X-Gateway-* headers from untrusted connections and exposes
verified Traefik/Kong ForwardAuth identity attributes on request state.
"""

from app.security.rate_limiter import is_trusted_proxy

_GATEWAY_HEADER_NAMES = frozenset(
    {
        b"x-gateway-auth-verified",
        b"x-gateway-user-id",
        b"x-gateway-user-role",
        b"x-gateway-user-plan",
        b"x-gateway-forwarded-by",
        b"x-gateway-request-id",
    }
)


class GatewayContextMiddleware:
    """
    Pure ASGI middleware that enforces gateway header provenance.
    - Untrusted direct clients cannot forge X-Gateway-* identity headers.
    - Trusted gateway/proxy hops expose verified identity metadata in scope['state'].
    """

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope.get("type") not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        direct_host = client[0] if client else "unknown"
        trusted = is_trusted_proxy(direct_host)

        raw_headers = list(scope.get("headers") or [])
        if not trusted:
            sanitized_headers = [
                (name, value) for name, value in raw_headers if name.lower() not in _GATEWAY_HEADER_NAMES
            ]
            if len(sanitized_headers) != len(raw_headers):
                scope = dict(scope)
                scope["headers"] = sanitized_headers
        else:
            header_map = {name.lower(): value.decode("latin-1") for name, value in raw_headers}
            state = dict(scope.get("state") or {})
            state["gateway_forwarded_by"] = header_map.get("x-gateway-forwarded-by")
            state["gateway_auth_verified"] = header_map.get("x-gateway-auth-verified") == "true"
            state["gateway_user_id"] = header_map.get("x-gateway-user-id")
            state["gateway_user_role"] = header_map.get("x-gateway-user-role")
            scope = dict(scope)
            scope["state"] = state

        await self.app(scope, receive, send)
