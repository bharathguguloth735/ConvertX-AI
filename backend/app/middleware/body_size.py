"""ConvertXAI — Request Body Size Limiting Middleware."""

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class MaxBodySizeMiddleware(BaseHTTPMiddleware):
    """Reject requests whose body exceeds the configured maximum ceiling."""

    MAX_BYTES = 600 * 1024 * 1024  # 600 MB absolute ceiling

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > self.MAX_BYTES:
                    return JSONResponse(
                        {"detail": "Request too large. Maximum upload size is 600 MB."},
                        status_code=413,
                    )
            except ValueError:
                pass

        # Protect against chunked transfer encoding bypassing content-length
        received = 0
        original_receive = request.receive

        async def _bounded_receive():
            nonlocal received
            message = await original_receive()
            if message.get("type") == "http.request":
                body = message.get("body", b"")
                received += len(body)
                if received > self.MAX_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Request payload exceeded maximum allowed limit of 600 MB.",
                    )
            return message

        setattr(request, "_receive", _bounded_receive)  # noqa: B010
        return await call_next(request)
