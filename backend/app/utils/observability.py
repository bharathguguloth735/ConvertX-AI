"""
ConvertXAI — Observability, APM & Telemetry
Provides structured latency metrics, Sentry integration, and readiness probes.
"""

import logging
import shutil
import time
from collections import defaultdict
from typing import Any, Dict

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.config import settings
from app.core.logging import bind_contextvars, get_logger
from app.core.telemetry import get_current_trace_ids

logger = get_logger("convertxai.telemetry")
event_logger = get_logger("convertxai.events")
struct_logger = get_logger("convertxai.telemetry")

_request_counts = defaultdict(int)
_request_duration_sum = defaultdict(float)


def log_event(event_name: str, level: int = logging.INFO, **kwargs):
    """
    Structured JSON event logger for audit trails, observability, and compliance.
    Emits single-line JSON log for ingestion by Datadog, CloudWatch, or Loki.
    """
    event_logger.info(
        event_name,
        app=getattr(settings, "app_name", "convertxai"),
        env=getattr(settings, "app_env", "development"),
        **kwargs,
    )


def record_http_metric(method: str, status_code: int, duration_sec: float):
    key = (method, str(status_code))
    _request_counts[key] += 1
    _request_duration_sum[key] += duration_sec


def generate_prometheus_metrics() -> str:
    """Generate Prometheus-compatible text representation of application metrics."""
    lines = [
        "# HELP convertxai_http_requests_total Total number of HTTP requests processed",
        "# TYPE convertxai_http_requests_total counter",
    ]
    if _request_counts:
        for (method, status_code), count in sorted(_request_counts.items()):
            lines.append(f'convertxai_http_requests_total{{method="{method}",status="{status_code}"}} {count}')
    else:
        lines.append('convertxai_http_requests_total{method="GET",status="200"} 0')

    lines.extend(
        [
            "# HELP convertxai_http_request_duration_seconds_sum Total request duration in seconds",
            "# TYPE convertxai_http_request_duration_seconds_sum counter",
        ]
    )
    if _request_duration_sum:
        for (method, status_code), duration in sorted(_request_duration_sum.items()):
            lines.append(
                f'convertxai_http_request_duration_seconds_sum{{method="{method}",status="{status_code}"}} {duration:.4f}'
            )
    else:
        lines.append('convertxai_http_request_duration_seconds_sum{method="GET",status="200"} 0.0')

    lines.extend(
        [
            "# HELP convertxai_app_info Application metadata",
            "# TYPE convertxai_app_info gauge",
            f'convertxai_app_info{{app="{settings.app_name}",version="{settings.app_version}",env="{settings.app_env}"}} 1',
        ]
    )

    try:
        from app.core.event_bus import event_bus

        bus_stats = event_bus.get_stats()
        lines.extend(
            [
                "# HELP convertxai_events_published_total Total CloudEvents published to the event bus",
                "# TYPE convertxai_events_published_total counter",
                f"convertxai_events_published_total {bus_stats['published_total']}",
                "# HELP convertxai_events_dispatched_total Total CloudEvents delivered to subscribers",
                "# TYPE convertxai_events_dispatched_total counter",
                f"convertxai_events_dispatched_total {bus_stats['dispatched_total']}",
                "# HELP convertxai_events_failed_total Total CloudEvent subscriber dispatch failures",
                "# TYPE convertxai_events_failed_total counter",
                f"convertxai_events_failed_total {bus_stats['failed_total']}",
            ]
        )
    except Exception:
        pass

    try:
        from app.api.telemetry_vitals import get_web_vitals_summary

        vitals = get_web_vitals_summary()
        lines.extend(
            [
                "# HELP convertxai_web_vital_samples_total Total frontend Web Vitals samples ingested",
                "# TYPE convertxai_web_vital_samples_total counter",
            ]
        )
        for v_name, v_data in vitals.items():
            lines.append(f'convertxai_web_vital_samples_total{{metric="{v_name}"}} {v_data["count"]}')
            lines.append(f'convertxai_web_vital_avg{{metric="{v_name}"}} {v_data["avg"]}')
    except Exception:
        pass

    return "\n".join(lines) + "\n"


class ObservabilityMiddleware(BaseHTTPMiddleware):
    """
    Middleware measuring request duration, attaching X-Process-Time-Ms header,
    and recording structured telemetry and Prometheus metrics.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        start_time = time.perf_counter()
        client_ip = request.headers.get("X-Forwarded-For", request.client.host if request.client else "unknown")

        # Bind request metadata and OpenTelemetry trace IDs to contextvars
        trace_ids = get_current_trace_ids()
        bind_contextvars(
            client_ip=client_ip,
            method=request.method,
            path=request.url.path,
            **trace_ids,
        )

        try:
            response: Response = await call_next(request)
            duration_sec = time.perf_counter() - start_time
            duration_ms = round(duration_sec * 1000, 2)
            response.headers["X-Process-Time-Ms"] = str(duration_ms)
            if "trace_id" in trace_ids:
                response.headers["X-Trace-Id"] = trace_ids["trace_id"]

            # Record Prometheus metric
            record_http_metric(request.method, response.status_code, duration_sec)

            # Structured access logging for non-health endpoints
            if (
                not request.url.path.startswith("/health")
                and not request.url.path.startswith("/api/health")
                and not request.url.path.startswith("/metrics")
            ):
                struct_logger.info(
                    "http_request_processed",
                    method=request.method,
                    path=request.url.path,
                    status=response.status_code,
                    duration_ms=duration_ms,
                    client_ip=client_ip,
                    **trace_ids,
                )
            return response
        except Exception as exc:
            duration_sec = time.perf_counter() - start_time
            duration_ms = round(duration_sec * 1000, 2)
            record_http_metric(request.method, 500, duration_sec)
            struct_logger.error(
                "http_request_failed",
                method=request.method,
                path=request.url.path,
                duration_ms=duration_ms,
                client_ip=client_ip,
                error=str(exc),
                exc_info=True,
            )
            raise exc


async def check_system_readiness() -> Dict[str, Any]:
    """
    Comprehensive health and readiness diagnostic probe.
    Inspects Database connection, Redis latency, and disk storage headroom.
    """
    import os

    from sqlalchemy import text

    from app.database import AsyncSessionLocal

    status = {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "services": {},
    }

    # 1. Database Check
    db_ok = False
    db_latency_ms = None
    try:
        t0 = time.perf_counter()
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        db_ok = True
    except Exception as e:
        status["status"] = "degraded"
        status["services"]["database"] = {"status": "down", "error": str(e)}

    if db_ok:
        status["services"]["database"] = {"status": "ok", "latency_ms": db_latency_ms}

    # 2. Redis Check
    try:
        import redis.asyncio as aioredis

        t0 = time.perf_counter()
        r = aioredis.from_url(settings.redis_url, socket_timeout=1.0)
        await r.ping()
        await r.aclose()
        redis_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        status["services"]["redis"] = {"status": "ok", "latency_ms": redis_latency_ms}
    except Exception:
        # In development without Redis running, report as fallback
        status["services"]["redis"] = {"status": "degraded_fallback", "message": "In-memory rate limiting active"}

    # 3. Storage Disk Check
    try:
        storage_path = settings.storage_local_path
        if os.path.exists(storage_path):
            total, used, free = shutil.disk_usage(storage_path)
            free_gb = round(free / (1024**3), 2)
            total_gb = round(total / (1024**3), 2)
            status["services"]["storage"] = {
                "status": "ok" if free_gb > 1.0 else "warning_low_disk",
                "free_gb": free_gb,
                "total_gb": total_gb,
                "provider": settings.storage_provider,
            }
    except Exception as e:
        status["services"]["storage"] = {"status": "unknown", "error": str(e)}

    # 4. MongoDB Atlas (Option A: Hybrid Architecture)
    if settings.mongodb_url:
        try:
            from app.database_mongo import check_mongo_health

            mongo_health = await check_mongo_health()
            status["services"]["mongodb"] = mongo_health
        except Exception as e:
            status["services"]["mongodb"] = {"status": "unreachable", "connected": False, "error": str(e)}

    # 5. CloudEvents Event Bus Status
    try:
        from app.core.event_bus import event_bus

        bus_stats = event_bus.get_stats()
        status["services"]["event_bus"] = {
            "status": "ok",
            "mode": "redis_pubsub" if bus_stats["redis_listener_active"] else "in_process_fallback",
            "subscribers": bus_stats["subscriber_count"],
            "published_total": bus_stats["published_total"],
        }
    except Exception as e:
        status["services"]["event_bus"] = {"status": "unknown", "error": str(e)}

    return status


def setup_sentry(app):
    """Initialize Sentry APM error and performance telemetry if DSN is configured."""
    if not settings.sentry_dsn:
        return

    try:
        import importlib

        sentry_sdk = importlib.import_module("sentry_sdk")
        fastapi_mod = importlib.import_module("sentry_sdk.integrations.fastapi")
        sqlalchemy_mod = importlib.import_module("sentry_sdk.integrations.sqlalchemy")
        FastApiIntegration = getattr(fastapi_mod, "FastApiIntegration")  # noqa: B009
        SqlalchemyIntegration = getattr(sqlalchemy_mod, "SqlalchemyIntegration")  # noqa: B009

        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment=settings.app_env,
            release=f"convertxai@{settings.app_version}",
            traces_sample_rate=settings.sentry_traces_sample_rate,
            profiles_sample_rate=settings.sentry_profiles_sample_rate,
            integrations=[
                FastApiIntegration(transaction_style="endpoint"),
                SqlalchemyIntegration(),
            ],
        )
        logger.info("Sentry APM & Error Monitoring initialized.")
    except (ImportError, ModuleNotFoundError):
        logger.warning("sentry-sdk not installed; skipping Sentry telemetry initialization.")
