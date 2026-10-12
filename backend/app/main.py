"""
DocuFlow AI — Main FastAPI Application
"""
import os
import sys
import shutil
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

# Ensure audioop compatibility for Python 3.13+
try:
    import audioop
    if "pyaudioop" not in sys.modules:
        sys.modules["pyaudioop"] = audioop
except ImportError:
    pass

# Ensure imageio-ffmpeg binary is in PATH and registered
try:
    import imageio_ffmpeg
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    if ffmpeg_exe and os.path.exists(ffmpeg_exe):
        bin_dir = os.path.dirname(ffmpeg_exe)
        if bin_dir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = bin_dir + os.pathsep + os.environ.get("PATH", "")
        alias_exe = os.path.join(bin_dir, "ffmpeg.exe")
        if not os.path.exists(alias_exe):
            try:
                shutil.copy2(ffmpeg_exe, alias_exe)
            except Exception:
                pass
        try:
            from pydub import AudioSegment
            AudioSegment.converter = ffmpeg_exe
            AudioSegment.ffmpeg = ffmpeg_exe
        except Exception:
            pass
except Exception:
    pass

import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.config import settings
from app.database import create_tables, seed_initial_data
from app.api.auth import router as auth_router
from app.api.files import router as files_router
from app.api.pdf import router as pdf_router
from app.api.ai import router as ai_router
from app.api.invoice import router as invoice_router
from app.api.admin import router as admin_router
from app.api.jobs import router as jobs_router
from app.api.media import image_router, audio_router, video_router
from app.api.social import router as social_router
from app.api.payments import router as payments_router
from app.api.stats import router as stats_router
from app.api.batch import router as batch_router
from app.api.developer import router as developer_router
from app.api.student import router as student_router
from app.api.rating import router as rating_router
from app.api.oauth import router as oauth_router
from app.api.gdpr import router as gdpr_router
from app.api.contact import router as contact_router
from app.services.social.social_service import social_service


logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger("docuflow")

# In production, mute verbose SQLAlchemy logs that could contain raw query parameters (PII)
if os.environ.get("APP_ENV", "development") == "production":
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

from app.core.error_handlers import register_exception_handlers
from app.core.lifecycle import lifespan


app = FastAPI(
    title="DocuFlow AI",
    description="All-in-one AI-powered file conversion, editing, compression, and document understanding platform.",
    version=settings.app_version,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Attach centralized structured exception handlers
register_exception_handlers(app)

from app.utils.observability import ObservabilityMiddleware, check_system_readiness, setup_sentry

setup_sentry(app)

# ── Middleware ─────────────────────────────────────────────────────────────────

# Hard cap on request body size — prevents OOM on malicious oversized uploads
class MaxBodySizeMiddleware(BaseHTTPMiddleware):
    """Reject requests whose Content-Length header exceeds the configured maximum."""
    MAX_BYTES = 600 * 1024 * 1024  # 600 MB absolute ceiling

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > self.MAX_BYTES:
                    return JSONResponse(
                        {"detail": f"Request too large. Maximum upload size is 600 MB."},
                        status_code=413,
                    )
            except ValueError:
                pass
        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforce strict security headers across all API responses."""
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()"
        # Full production-grade Content-Security-Policy
        # Restricts script/style/image/font sources, disallows objects and data URIs for scripts,
        # and prevents all forms of framing from external origins.
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://js.razorpay.com; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "img-src 'self' data: https:; "
            "font-src 'self' https://fonts.gstatic.com; "
            "connect-src 'self'; "
            "frame-src https://api.razorpay.com https://checkout.razorpay.com; "
            "frame-ancestors 'self'; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "form-action 'self';"
        )
        if settings.app_env == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"
        return response


class RequestIDMiddleware(BaseHTTPMiddleware):
    """
    Injects a unique X-Request-ID header into every request and response.
    Enables full forensic traceability of requests across logs.
    If the client provides an X-Request-ID, it is reused (for distributed tracing).
    """
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


class ApiVersionRoutingMiddleware:
    """
    Transparent API versioning middleware.
    Maps /api/v1/* requests to /api/* handlers, providing backwards-compatible
    support for /api/v1/* endpoints across all services, while preserving
    explicitly registered /api/v1 routes (such as /api/v1/convert).
    """
    EXPLICIT_V1_ROUTES = {"/api/v1/convert"}

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/api/v1/"):
            if scope["path"] not in self.EXPLICIT_V1_ROUTES:
                scope = dict(scope)
                scope["path"] = "/api/" + scope["path"][len("/api/v1/"):]
        await self.app(scope, receive, send)


app.add_middleware(ApiVersionRoutingMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(MaxBodySizeMiddleware)
app.add_middleware(ObservabilityMiddleware)
app.add_middleware(SessionMiddleware, secret_key=settings.app_secret_key)
# Explicit allowlists — wildcard methods/headers + allow_credentials=True is a
# CORS misconfiguration that can allow cross-origin credentialed requests from any method.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "X-Request-ID", "X-Requested-With"],
    expose_headers=["Content-Disposition", "Content-Length", "X-Process-Time-Ms", "Retry-After"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# ── Routers ───────────────────────────────────────────────────────────────────

app.include_router(auth_router)
app.include_router(oauth_router)
app.include_router(files_router)
app.include_router(pdf_router)
app.include_router(image_router)
app.include_router(audio_router)
app.include_router(video_router)
app.include_router(ai_router)
app.include_router(invoice_router, prefix="/api/invoice")
app.include_router(admin_router)
app.include_router(jobs_router)
app.include_router(social_router)
app.include_router(payments_router)
app.include_router(stats_router)
app.include_router(batch_router)
app.include_router(developer_router)
app.include_router(student_router)
app.include_router(rating_router)
app.include_router(gdpr_router)
app.include_router(contact_router)

# ── Static File Download Endpoint (Local Storage Fallback) ─────────────────────

@app.get("/api/files/raw/{path:path}")
@app.get("/api/files/static/{path:path}")
async def serve_local_file(request: Request, path: str, token: str | None = None):
    """Serve files from local storage with path traversal protection, signed token authorization, and ETag caching."""
    from fastapi import HTTPException
    from fastapi.responses import FileResponse, Response
    from pathlib import Path
    from app.services.storage.storage_service import verify_signed_download_token

    clean_path = path.lstrip("/\\")
    base_dir = os.path.realpath(settings.storage_local_path)
    full_path = os.path.realpath(os.path.join(base_dir, clean_path))

    # Strict path traversal boundary check
    try:
        if os.path.commonpath([full_path, base_dir]) != base_dir:
            raise HTTPException(403, "Access denied: path traversal detected")
    except ValueError:
        raise HTTPException(403, "Access denied: path traversal detected")

    # Reject hidden or sensitive system files (.env, .git, etc.)
    if any(segment.startswith(".") for segment in Path(clean_path).parts):
        raise HTTPException(403, "Access denied: protected file")

    if not os.path.exists(full_path):
        raise HTTPException(404, "File not found")

    # Public folder check; otherwise require signed token
    is_public = clean_path.startswith("public/") or clean_path.startswith("avatars/")
    if not is_public:
        if not token or not verify_signed_download_token(clean_path, token):
            raise HTTPException(403, "Access denied: valid signed token required")

    # HTTP 304 Not Modified validation via ETag
    stat = os.stat(full_path)
    etag = f'W/"{int(stat.st_mtime)}-{stat.st_size}"'
    client_etag = request.headers.get("if-none-match")
    cache_control = "public, max-age=86400, stale-while-revalidate=3600" if is_public else "private, max-age=3600"

    if client_etag and client_etag.strip('"') == etag.strip('"'):
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": cache_control})

    safe_name = os.path.basename(path)
    response = FileResponse(full_path, filename=safe_name)
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = cache_control
    return response


# ── Health & Readiness Probes ─────────────────────────────────────────────────

@app.get("/health")
@app.get("/health/live")
async def liveness_check():
    """Liveness probe: verifies the API process is responsive."""
    return {"status": "ok", "app": settings.app_name, "version": settings.app_version}


@app.get("/health/ready")
async def readiness_check():
    """Readiness probe: validates database, cache, and disk subsystems."""
    return await check_system_readiness()


@app.get("/metrics")
async def prometheus_metrics():
    """Prometheus scrape target exposing request latency, throughput, and error rates."""
    from fastapi.responses import PlainTextResponse
    from app.utils.observability import generate_prometheus_metrics
    return PlainTextResponse(generate_prometheus_metrics(), media_type="text/plain; version=0.0.4; charset=utf-8")


@app.get("/")
async def root():
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "redoc": "/redoc",
    }

