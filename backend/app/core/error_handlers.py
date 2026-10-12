"""
DocuFlow AI — Global Exception Handlers
Transforms all domain, validation, HTTP, database, and unexpected exceptions
into uniform, RFC 7807 compliant error envelopes with forensic request IDs.
"""
import logging
from datetime import datetime, timezone
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.exc import SQLAlchemyError, IntegrityError

from app.config import settings
from app.core.exceptions import AppException

logger = logging.getLogger("docuflow.errors")


def _get_request_metadata(request: Request):
    """Safely extract correlation request ID and URL path."""
    request_id = getattr(request.state, "request_id", None) or request.headers.get("X-Request-ID") or "unknown"
    path = request.url.path
    timestamp = datetime.now(timezone.utc).isoformat()
    return request_id, path, timestamp


async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    """Handle custom application domain exceptions."""
    request_id, path, timestamp = _get_request_metadata(request)
    logger.warning(
        f"[X-Request-ID: {request_id}] {exc.__class__.__name__} ({exc.error_code}): "
        f"{exc.message} on {path}"
    )
    content = {
        "status": exc.status_code,
        "error_code": exc.error_code,
        "message": exc.message,
        "detail": exc.message,
        "details": exc.details,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    return JSONResponse(status_code=exc.status_code, content=content, headers={"X-Request-ID": request_id})


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Transform Pydantic request validation errors into structured field-level details."""
    request_id, path, timestamp = _get_request_metadata(request)
    formatted_errors = []
    for err in exc.errors():
        # Strip out root 'body' locator for clean user-facing field paths
        loc = [str(x) for x in err.get("loc", []) if str(x) != "body"]
        field_name = ".".join(loc) if loc else "payload"
        formatted_errors.append({
            "field": field_name,
            "message": err.get("msg", "Invalid value"),
            "type": err.get("type", "value_error"),
        })

    logger.info(f"[X-Request-ID: {request_id}] Validation failed on {path}: {formatted_errors}")
    content = {
        "status": status.HTTP_422_UNPROCESSABLE_ENTITY,
        "error_code": "VALIDATION_FAILED",
        "message": "Request validation failed for one or more fields.",
        "details": formatted_errors,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content=content,
        headers={"X-Request-ID": request_id}
    )


async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Handle standard Starlette / FastAPI HTTP exceptions."""
    request_id, path, timestamp = _get_request_metadata(request)
    
    # Map status code to standard error code
    status_code_map = {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        405: "METHOD_NOT_ALLOWED",
        409: "CONFLICT",
        413: "PAYLOAD_TOO_LARGE",
        415: "UNSUPPORTED_MEDIA_TYPE",
        422: "UNPROCESSABLE_ENTITY",
        429: "TOO_MANY_REQUESTS",
        500: "INTERNAL_SERVER_ERROR",
        502: "BAD_GATEWAY",
        503: "SERVICE_UNAVAILABLE",
    }
    error_code = status_code_map.get(exc.status_code, f"HTTP_{exc.status_code}")
    message = str(exc.detail) if exc.detail else "An HTTP error occurred."

    logger.warning(f"[X-Request-ID: {request_id}] HTTP {exc.status_code} ({error_code}) on {path}: {message}")
    content = {
        "status": exc.status_code,
        "error_code": error_code,
        "message": message,
        "detail": message,
        "details": None,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    headers = getattr(exc, "headers", None) or {}
    headers["X-Request-ID"] = request_id
    return JSONResponse(status_code=exc.status_code, content=content, headers=headers)


async def sqlalchemy_exception_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    """Handle database errors safely without leaking internal database schemas."""
    request_id, path, timestamp = _get_request_metadata(request)

    if isinstance(exc, IntegrityError):
        logger.warning(f"[X-Request-ID: {request_id}] Database integrity conflict on {path}: {exc}")
        content = {
            "status": status.HTTP_409_CONFLICT,
            "error_code": "RESOURCE_CONFLICT",
            "message": "A resource conflict occurred. The submitted data conflicts with an existing record.",
            "details": None,
            "timestamp": timestamp,
            "request_id": request_id,
            "path": path,
        }
        return JSONResponse(status_code=status.HTTP_409_CONFLICT, content=content, headers={"X-Request-ID": request_id})

    logger.error(f"[X-Request-ID: {request_id}] Database execution error on {path}: {exc}", exc_info=True)
    content = {
        "status": status.HTTP_500_INTERNAL_SERVER_ERROR,
        "error_code": "DATABASE_ERROR",
        "message": "A database error occurred. Please try again or contact support.",
        "details": None,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=content,
        headers={"X-Request-ID": request_id}
    )


async def global_unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all handler for unexpected runtime exceptions."""
    request_id, path, timestamp = _get_request_metadata(request)
    logger.exception(f"[X-Request-ID: {request_id}] Unhandled runtime exception on {path}: {exc}")

    is_prod = settings.app_env == "production"
    message = (
        "An unexpected internal error occurred. Please contact support with the request ID."
        if is_prod else str(exc)
    )

    content = {
        "status": status.HTTP_500_INTERNAL_SERVER_ERROR,
        "error_code": "INTERNAL_SERVER_ERROR",
        "message": message,
        "details": {"exception_type": exc.__class__.__name__} if not is_prod else None,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=content,
        headers={"X-Request-ID": request_id}
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all centralized structured exception handlers onto the FastAPI application."""
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(SQLAlchemyError, sqlalchemy_exception_handler)
    app.add_exception_handler(Exception, global_unhandled_exception_handler)
