"""
ConvertXAI — Main FastAPI Application
"""

from app.core.media_env import configure_media_environment

# Initialize audio/video codecs and FFmpeg toolchain
configure_media_environment()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from starlette.middleware.sessions import SessionMiddleware

from app.api.admin import router as admin_router
from app.api.ai import router as ai_router
from app.api.auth import router as auth_router
from app.api.batch import router as batch_router
from app.api.careers import router as careers_router
from app.api.contact import router as contact_router
from app.api.developer import router as developer_router
from app.api.files import router as files_router
from app.api.gateway import router as gateway_router
from app.api.gdpr import router as gdpr_router
from app.api.invoice import router as invoice_router
from app.api.jobs import router as jobs_router
from app.api.maintenance import router as maintenance_router
from app.api.media import audio_router, image_router, video_router
from app.api.oauth import router as oauth_router
from app.api.ocr import router as ocr_router
from app.api.payments import router as payments_router
from app.api.pdf import router as pdf_router
from app.api.rating import router as rating_router
from app.api.security_csp import router as security_csp_router
from app.api.social import router as social_router
from app.api.stats import router as stats_router
from app.api.student import router as student_router
from app.api.telemetry_vitals import router as telemetry_vitals_router
from app.api.v2 import router as v2_router
from app.api.workspaces import router as workspaces_router
from app.api.ws import router as ws_router
from app.config import settings
from app.core.logging import configure_logging, get_logger

configure_logging(log_level=settings.log_level, log_format=settings.log_format)
logger = get_logger("convertxai")

from app.core.error_handlers import register_exception_handlers
from app.core.lifecycle import lifespan

# Security Essential #18: Disable interactive API docs in production
# Prevents complete API surface exposure to unauthenticated users
_docs_url = None if settings.is_production else "/docs"
_redoc_url = None if settings.is_production else "/redoc"
_openapi_url = None if settings.is_production else "/openapi.json"

app = FastAPI(
    title="ConvertXAI",
    description="All-in-one AI-powered file conversion, editing, compression, and document understanding platform.",
    version=settings.app_version,
    docs_url=_docs_url,
    redoc_url=_redoc_url,
    openapi_url=_openapi_url,
    lifespan=lifespan,
)

# Attach centralized structured exception handlers
register_exception_handlers(app)

from app.core.telemetry import setup_opentelemetry
from app.utils.observability import ObservabilityMiddleware, check_system_readiness, setup_sentry

setup_sentry(app)
setup_opentelemetry(app)

# ── Middleware ─────────────────────────────────────────────────────────────────
from app.middleware import (
    ApiVersionRoutingMiddleware,
    GatewayContextMiddleware,
    MaxBodySizeMiddleware,
    RequestIDMiddleware,
    SecurityHeadersMiddleware,
)
from app.security.abuse_detection import IPAbuseAndGeoGuardMiddleware
from app.security.audit_trail import AuditTrailMiddleware
from app.security.rate_limiter import (
    RateLimitExceeded,
    SlowAPIMiddleware,
    custom_rate_limit_exceeded_handler,
    limiter,
)

if limiter is not None:
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, custom_rate_limit_exceeded_handler)
    if SlowAPIMiddleware is not None:
        app.add_middleware(SlowAPIMiddleware)

app.add_middleware(AuditTrailMiddleware)
app.add_middleware(ApiVersionRoutingMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(GatewayContextMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(MaxBodySizeMiddleware)
app.add_middleware(ObservabilityMiddleware)
app.add_middleware(IPAbuseAndGeoGuardMiddleware)

# Security Essential #9: Optional in-app HTTPS enforcement.
# Edge platforms (Railway, Cloudflare, Nginx) terminate TLS and forward plain HTTP
# internally, so only enable HTTPSRedirectMiddleware when enforce_https is explicitly True.
if settings.enforce_https:
    from starlette.middleware.httpsredirect import HTTPSRedirectMiddleware

    app.add_middleware(HTTPSRedirectMiddleware)

# Hardened session middleware with secure cookie flags
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.app_secret_key,
    https_only=settings.is_production,  # Secure flag: cookies sent only over HTTPS
    same_site="lax",  # SameSite=Lax: prevents CSRF from cross-origin POSTs
)
# Explicit allowlists — wildcard methods/headers + allow_credentials=True is a
# CORS misconfiguration that can allow cross-origin credentialed requests from any method.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Accept",
        "X-Request-ID",
        "X-Requested-With",
        "X-Guest-AI-Session",
        "X-API-Key",
    ],
    expose_headers=[
        "Content-Disposition",
        "Content-Length",
        "X-Process-Time-Ms",
        "Retry-After",
        "X-Request-ID",
        "X-Guest-AI-Session",
        "X-AI-Credits-Used",
        "X-AI-Credits-Limit",
        "X-AI-Credits-Remaining",
    ],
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
app.include_router(careers_router)
app.include_router(rating_router)
app.include_router(gdpr_router)
app.include_router(contact_router)
app.include_router(workspaces_router)
app.include_router(maintenance_router)
app.include_router(ocr_router)
app.include_router(telemetry_vitals_router)
app.include_router(security_csp_router)
app.include_router(gateway_router)
app.include_router(v2_router)
app.include_router(ws_router)

# Re-export static file download handler for backward compatibility


# ── Health & Readiness Probes ─────────────────────────────────────────────────


@app.get("/health")
@app.get("/health/live")
@app.get("/api/health")
@app.get("/api/health/live")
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


@app.get("/.well-known/security.txt", include_in_schema=False)
async def security_txt():
    """Serve RFC 9116 vulnerability disclosure policy."""
    from pathlib import Path

    from fastapi.responses import PlainTextResponse

    repo_security_txt = Path(__file__).resolve().parent.parent.parent / ".well-known" / "security.txt"
    if repo_security_txt.exists():
        return PlainTextResponse(repo_security_txt.read_text(encoding="utf-8"), media_type="text/plain; charset=utf-8")
    return PlainTextResponse(
        "Contact: mailto:bharathguguloth735@gmail.com\nPreferred-Languages: en\n",
        media_type="text/plain; charset=utf-8",
    )


@app.get("/")
async def root():
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "redoc": "/redoc",
    }
