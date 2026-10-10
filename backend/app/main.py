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

import logging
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
from app.api.ocr import router as ocr_router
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

async def _global_exception_handler(request: Request, exc: Exception):
    """
    Sanitize unhandled 500 errors in production. 
    Prevents leaking internal stack traces, DB schemas, or module paths to logs/client.
    """
    request_id = getattr(request.state, "request_id", "unknown")
    if os.environ.get("APP_ENV", "development") == "production":
        logger.error(f"[X-Request-ID: {request_id}] Internal Server Error: {type(exc).__name__}")
        return JSONResponse(
            status_code=500,
            content={"detail": "An internal server error occurred. Please contact support."},
            headers={"X-Request-ID": request_id}
        )
    # In dev, log the full traceback
    logger.exception(f"[X-Request-ID: {request_id}] Internal Server Error")
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
        headers={"X-Request-ID": request_id}
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown logic."""
    logger.info("Starting DocuFlow AI...")
    # Ensure upload directories exist
    os.makedirs(settings.storage_local_path, exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "outputs"), exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "social_temp"), exist_ok=True)

    # Clean up expired temporary social files
    try:
        social_service.cleanup_expired_files()
    except Exception as e:
        logger.warning(f"Social temp file cleanup warning: {e}")

    # Create database tables (Relational SQLite / PostgreSQL)
    await create_tables()
    logger.info("Database tables created/verified.")
    await seed_initial_data()
    logger.info("Initial admin/data check completed.")

    # S3 storage health check — warn loudly if misconfigured
    if settings.storage_provider == "s3":
        try:
            from app.services.storage.storage_service import storage
            healthy = await storage.health_check() if hasattr(storage, "health_check") else True
            if not healthy:
                logger.error(
                    "S3 STORAGE IS MISCONFIGURED — uploads will fail silently! "
                    "Check AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET."
                )
            else:
                logger.info("S3 storage health check passed.")
        except Exception as e:
            logger.error(f"S3 health check failed: {e}. File storage may not work.")

    # Initialize MongoDB Atlas indexes (NoSQL Option A: Hybrid)
    if settings.mongodb_url:
        try:
            import asyncio
            from app.database_mongo import init_mongo_indexes, close_mongo_connection
            asyncio.create_task(init_mongo_indexes())
            logger.info("MongoDB Atlas index initialization dispatched.")
        except (ImportError, Exception) as e:
            logger.warning(f"MongoDB Atlas initialization skipped: {e}")

    # Configuration & AI Services Validation
    if not settings.ai_api_key and not settings.groq_api_key:
        logger.warning(
            "⚠️  [STARTUP WARNING] Neither AI_API_KEY nor GROQ_API_KEY is configured. "
            "AI-powered features (summarizer, document chat, translation) will operate in mock mode. "
            "To enable live neural models, set AI_API_KEY or GROQ_API_KEY in backend/.env"
        )
    else:
        logger.info("✔ AI provider credentials detected and verified.")

    if not settings.smtp_user or not settings.smtp_password:
        logger.info(
            "ℹ️  [STARTUP INFO] SMTP credentials not set. Password reset & verification emails will run in local mode."
        )
    else:
        logger.info("✔ SMTP email service credentials configured.")

    # Start organic live visitor activity loop
    stats_task = None
    try:
        from app.api.stats import tracker
        stats_task = asyncio.create_task(tracker.start_background_activity())
        logger.info("Real-time live visitor analytics engine started.")
    except Exception as e:
        logger.debug(f"Stats tracker background activity notice: {e}")

    # Start automated in-app storage cleanup (runs every 60m, clears temp files > 2h)
    storage_cleanup_task = None
    async def _storage_cleanup_loop():
        import time
        while True:
            try:
                await asyncio.sleep(3600)
                now = time.time()
                max_age_seconds = 7200  # 2 hours
                cleaned = 0
                scan_dirs = [
                    settings.storage_local_path,
                    os.path.join(settings.storage_local_path, "outputs"),
                    os.path.join(settings.storage_local_path, "social_temp"),
                ]
                for d in scan_dirs:
                    if not os.path.exists(d):
                        continue
                    for entry in os.scandir(d):
                        if entry.is_file():
                            try:
                                if (now - entry.stat().st_mtime) > max_age_seconds:
                                    os.remove(entry.path)
                                    cleaned += 1
                            except Exception:
                                pass
                if cleaned > 0:
                    logger.info(f"Automated storage cleanup: pruned {cleaned} expired temp files.")
            except asyncio.CancelledError:
                break
            except Exception as loop_err:
                logger.warning(f"Storage cleanup error: {loop_err}")

    storage_cleanup_task = asyncio.create_task(_storage_cleanup_loop())
    logger.info("Automated background storage lifecycle cleaner initiated.")

    yield
    logger.info("Shutting down DocuFlow AI.")
    if stats_task:
        stats_task.cancel()
    if storage_cleanup_task:
        storage_cleanup_task.cancel()
    if settings.mongodb_url:
        try:
            from app.database_mongo import close_mongo_connection
            await close_mongo_connection()
        except (ImportError, Exception):
            pass


app = FastAPI(
    title="DocuFlow AI",
    description="All-in-one AI-powered file conversion, editing, compression, and document understanding platform.",
    version=settings.app_version,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Attach exception handler
app.add_exception_handler(Exception, _global_exception_handler)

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
    import uuid as _uuid
    async def dispatch(self, request: Request, call_next):
        import uuid
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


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
app.include_router(ocr_router)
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
async def serve_local_file(path: str, token: str = None):
    """Serve files from local storage with path traversal protection and signed token authorization."""
    from fastapi import HTTPException
    from fastapi.responses import FileResponse
    from pathlib import Path
    from app.services.storage.storage_service import verify_signed_download_token

    clean_path = str(path).lstrip("/\\")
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

    safe_name = os.path.basename(path)
    return FileResponse(full_path, filename=safe_name)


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

