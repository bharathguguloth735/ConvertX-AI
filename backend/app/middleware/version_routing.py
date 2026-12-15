"""
ConvertXAI — API Version Routing & Lifecycle Headers Middleware.
Supports transparent `/api/v1/*` -> `/api/*` routing for HTTP and WebSockets,
first-class `/api/v2/*` routing, and RFC 8594 deprecation/sunset headers.
"""

from typing import List, Tuple

SUNSET_HTTP_DATE_V1 = "Wed, 30 Jun 2027 23:59:59 GMT"


class ApiVersionRoutingMiddleware:
    """
    ASGI middleware managing API version routing and lifecycle metadata:
    - `/api/v2/*`: served natively by the v2 router with `X-API-Version: 2.0`.
    - `/api/v1/*`: transparently routed to `/api/*` (unless listed in `EXPLICIT_V1_ROUTES`),
      emitting RFC 8594 `Deprecation`, `Sunset`, and `Link: rel="successor-version"` headers.
    - `/api/*`: unversioned default (v1 compatibility) with `X-API-Version: 1.0`.
    """

    EXPLICIT_V1_ROUTES = {"/api/v1/convert"}

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        scope_type = scope.get("type")
        if scope_type not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        original_path: str = scope.get("path", "")
        is_v2 = original_path == "/api/v2" or original_path.startswith("/api/v2/")
        is_v1 = original_path == "/api/v1" or original_path.startswith("/api/v1/")
        is_api = original_path.startswith("/api/")

        if is_v1 and original_path not in self.EXPLICIT_V1_ROUTES:
            scope = dict(scope)
            scope["path"] = "/api" + original_path[len("/api/v1") :]

        if scope_type != "http" or not is_api:
            await self.app(scope, receive, send)
            return

        api_version = "2.0" if is_v2 else "1.0"

        async def send_with_version_headers(message) -> None:
            if message.get("type") == "http.response.start":
                headers: List[Tuple[bytes, bytes]] = list(message.get("headers", []))
                existing_names = {k.lower() for k, _ in headers}

                def _add(name: str, value: str) -> None:
                    bname = name.lower().encode("latin-1")
                    if bname not in existing_names:
                        headers.append((bname, value.encode("latin-1")))
                        existing_names.add(bname)

                _add("x-api-version", api_version)
                _add("x-api-supported-versions", "1.0, 2.0")
                if is_v1:
                    _add("deprecation", "true")
                    _add("sunset", SUNSET_HTTP_DATE_V1)
                    _add("link", '</api/v2/meta>; rel="successor-version"')
                    _add("x-api-migration-guide", "/api/v2/migration-guide")

                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_with_version_headers)
