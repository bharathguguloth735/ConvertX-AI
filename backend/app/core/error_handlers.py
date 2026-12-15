"""
ConvertXAI — Global Exception Handlers
Transforms all domain, validation, HTTP, database, and unexpected exceptions
into uniform, RFC 7807 compliant error envelopes with forensic request IDs.
"""

from datetime import datetime, timezone
from typing import Any, cast

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.core.exceptions import AppException
from app.core.logging import get_logger

logger = get_logger("convertxai.errors")

HINDI_ERROR_MESSAGES: dict = {
    "VALIDATION_FAILED": "एक या अधिक फ़ील्ड के लिए अनुरोध सत्यापन विफल रहा।",
    "UNAUTHORIZED": "अनधिकृत पहुंच। जारी रखने के लिए कृपया लॉगिन करें।",
    "FORBIDDEN": "इस संसाधन तक पहुँचने की अनुमति नहीं है।",
    "NOT_FOUND": "अनुरोधित संसाधन नहीं मिला।",
    "METHOD_NOT_ALLOWED": "इस संसाधन के लिए यह HTTP विधि समर्थित नहीं है।",
    "PAYLOAD_TOO_LARGE": "अपलोड की गई फ़ाइल अनुमत अधिकतम आकार सीमा से बड़ी है।",
    "UNSUPPORTED_MEDIA_TYPE": "असमर्थित मीडिया प्रकार या फ़ाइल प्रारूप।",
    "TOO_MANY_REQUESTS": "बहुत अधिक अनुरोध। कृपया कुछ समय बाद पुनः प्रयास करें।",
    "INTERNAL_SERVER_ERROR": "एक आंतरिक सर्वर त्रुटि उत्पन्न हुई।",
    "SERVICE_UNAVAILABLE": "सेवा वर्तमान में अनुपलब्ध है। कृपया बाद में प्रयास करें।",
    "RESOURCE_CONFLICT": "संसाधन विरोध। प्रस्तुत डेटा मौजूदा रिकॉर्ड के साथ विरोध करता है।",
    "INVALID_CREDENTIALS": "अमान्य ईमेल या पासवर्ड।",
    "TOKEN_EXPIRED": "सत्र समाप्त हो गया है। कृपया पुनः लॉगिन करें।",
    "FILE_TOO_LARGE": "फ़ाइल बहुत बड़ी है।",
    "FILE_TYPE_NOT_ALLOWED": "यह फ़ाइल प्रकार समर्थित नहीं है।",
    "RATE_LIMIT_EXCEEDED": "दर सीमा पार हो गई। कृपया प्रतीक्षा करें।",
}

TELUGU_ERROR_MESSAGES: dict = {
    "VALIDATION_FAILED": "ఒకటి లేదా అంతకంటే ఎక్కువ ఫీల్డ్‌ల కోసం ధ్రువీకరణ విఫలమైంది.",
    "UNAUTHORIZED": "అనధికార ప్రాప్యత. దయచేసి లాగిన్ అవ్వండి.",
    "FORBIDDEN": "ఈ వనరును యాక్సెస్ చేయడానికి అనుమతి లేదు.",
    "NOT_FOUND": "అభ్యర్థించిన వనరు కనుగొనబడలేదు.",
    "PAYLOAD_TOO_LARGE": "అప్‌లోడ్ చేసిన ఫైల్ గరిష్ట పరిమాణాన్ని మించిపోయింది.",
    "UNSUPPORTED_MEDIA_TYPE": "మద్దతు లేని ఫైల్ ఫార్మాట్.",
    "TOO_MANY_REQUESTS": "చాలా ఎక్కువ అభ్యర్థనలు. దయచేసి కాసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.",
    "INTERNAL_SERVER_ERROR": "సర్వర్ లోపం సంభవించింది.",
    "SERVICE_UNAVAILABLE": "సేవ ప్రస్తుతం అందుబాటులో లేదు.",
    "RESOURCE_CONFLICT": "వనరుల వైరుధ్యం ఏర్పడింది.",
}


def _localize_error_message(request: Request, error_code: str, default_message: str) -> str:
    accept_lang = request.headers.get("Accept-Language", "").lower()
    if accept_lang.startswith("hi") or "hi-in" in accept_lang:
        return HINDI_ERROR_MESSAGES.get(error_code, default_message)
    if accept_lang.startswith("te") or "te-in" in accept_lang:
        return TELUGU_ERROR_MESSAGES.get(error_code, default_message)
    return default_message


def _get_request_metadata(request: Request):
    """Safely extract correlation request ID and URL path."""
    request_id = getattr(request.state, "request_id", None) or request.headers.get("X-Request-ID") or "unknown"
    path = request.url.path
    timestamp = datetime.now(timezone.utc).isoformat()
    return request_id, path, timestamp


async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    """Handle custom application domain exceptions."""
    request_id, path, timestamp = _get_request_metadata(request)
    localized_message = _localize_error_message(request, exc.error_code, exc.message)
    logger.warning(
        "app_exception_handled",
        request_id=request_id,
        path=path,
        exception=exc.__class__.__name__,
        error_code=exc.error_code,
        message=exc.message,
    )
    content = {
        "status": exc.status_code,
        "error_code": exc.error_code,
        "message": localized_message,
        "detail": localized_message,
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
        formatted_errors.append(
            {
                "field": field_name,
                "message": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
        )

    logger.info(
        "request_validation_failed",
        request_id=request_id,
        path=path,
        errors=formatted_errors,
    )
    localized_message = _localize_error_message(
        request, "VALIDATION_FAILED", "Request validation failed for one or more fields."
    )
    content = {
        "status": status.HTTP_422_UNPROCESSABLE_ENTITY,
        "error_code": "VALIDATION_FAILED",
        "message": localized_message,
        "detail": localized_message,
        "details": formatted_errors,
        "timestamp": timestamp,
        "request_id": request_id,
        "path": path,
    }
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, content=content, headers={"X-Request-ID": request_id}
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
    raw_message = str(exc.detail) if exc.detail else "An HTTP error occurred."
    localized_message = _localize_error_message(request, error_code, raw_message)

    logger.warning(
        "http_exception_handled",
        request_id=request_id,
        path=path,
        status_code=exc.status_code,
        error_code=error_code,
        message=raw_message,
    )
    content = {
        "status": exc.status_code,
        "error_code": error_code,
        "message": localized_message,
        "detail": localized_message,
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
        logger.warning(
            "database_integrity_conflict",
            request_id=request_id,
            path=path,
            error=str(exc),
        )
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

    logger.error(
        "database_execution_error",
        request_id=request_id,
        path=path,
        error=str(exc),
        exc_info=True,
    )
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
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content=content, headers={"X-Request-ID": request_id}
    )


async def global_unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all handler for unexpected runtime exceptions."""
    request_id, path, timestamp = _get_request_metadata(request)
    logger.error(
        "unhandled_runtime_exception",
        request_id=request_id,
        path=path,
        error=str(exc),
        exc_info=True,
    )

    is_prod = settings.app_env == "production"
    message = (
        "An unexpected internal error occurred. Please contact support with the request ID." if is_prod else str(exc)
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
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content=content, headers={"X-Request-ID": request_id}
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all centralized structured exception handlers onto the FastAPI application."""
    app.add_exception_handler(AppException, cast(Any, app_exception_handler))
    app.add_exception_handler(RequestValidationError, cast(Any, validation_exception_handler))
    app.add_exception_handler(StarletteHTTPException, cast(Any, http_exception_handler))
    app.add_exception_handler(SQLAlchemyError, cast(Any, sqlalchemy_exception_handler))
    app.add_exception_handler(Exception, cast(Any, global_unhandled_exception_handler))
