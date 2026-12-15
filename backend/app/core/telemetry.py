"""
ConvertXAI — OpenTelemetry Distributed Tracing
Initializes OpenTelemetry TracerProvider, OTLP HTTP/gRPC exporter,
and automatic FastAPI instrumentation for distributed request tracing.
"""

from typing import Dict

from fastapi import FastAPI

from app.config import settings
from app.core.logging import get_logger

logger = get_logger("convertxai.telemetry.otel")

_OTEL_INITIALIZED = False
_TRACER_PROVIDER = None


def setup_opentelemetry(app: FastAPI) -> None:
    """
    Initialize OpenTelemetry SDK, OTLP exporters, and FastAPI instrumentation.
    """
    global _OTEL_INITIALIZED, _TRACER_PROVIDER

    if not getattr(settings, "otel_enabled", True):
        logger.info("opentelemetry_disabled_by_config")
        return

    if _OTEL_INITIALIZED:
        return

    try:
        from opentelemetry import trace
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import (
            BatchSpanProcessor,
            SimpleSpanProcessor,
        )
        from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
        from opentelemetry.sdk.trace.sampling import TraceIdRatioBased

        # Define service resource metadata
        resource = Resource.create(
            {
                "service.name": getattr(settings, "otel_service_name", "convertxai-backend"),
                "service.version": getattr(settings, "app_version", "1.0.0"),
                "deployment.environment": getattr(settings, "app_env", "development"),
            }
        )

        sampler = TraceIdRatioBased(getattr(settings, "otel_sample_rate", 1.0))
        provider = TracerProvider(resource=resource, sampler=sampler)

        # Setup OTLP Exporter if configured in production, or fallback to in-memory processor
        endpoint = getattr(settings, "otel_exporter_otlp_endpoint", "").rstrip("/")
        exporter_configured = False
        if endpoint and getattr(settings, "app_env", "development") == "production":
            try:
                from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter

                otlp_url = f"{endpoint}/v1/traces" if not endpoint.endswith("/v1/traces") else endpoint
                exporter = OTLPSpanExporter(endpoint=otlp_url, timeout=2.0)
                provider.add_span_processor(BatchSpanProcessor(exporter))
                exporter_configured = True
                logger.info("opentelemetry_otlp_exporter_configured", endpoint=otlp_url)
            except Exception as exp_err:
                logger.warning("opentelemetry_otlp_exporter_failed", error=str(exp_err))

        if not exporter_configured:
            # In development and testing, record spans in-memory to ensure trace context propagation
            provider.add_span_processor(SimpleSpanProcessor(InMemorySpanExporter()))

        trace.set_tracer_provider(provider)
        _TRACER_PROVIDER = provider

        # Instrument FastAPI application
        FastAPIInstrumentor.instrument_app(
            app,
            tracer_provider=provider,
            excluded_urls="health,health/*,metrics,docs,redoc,favicon.ico",
        )

        _OTEL_INITIALIZED = True
        logger.info(
            "opentelemetry_initialized",
            service_name=settings.otel_service_name,
            env=settings.app_env,
        )
    except (ImportError, Exception) as e:
        logger.warning("opentelemetry_initialization_skipped", error=str(e))


def get_tracer(name: str = "convertxai"):
    """
    Get an OpenTelemetry Tracer instance for custom span creation.
    """
    try:
        from opentelemetry import trace

        return trace.get_tracer(name)
    except Exception:

        class _NoOpTracer:
            def start_as_current_span(self, name, *args, **kwargs):
                from contextlib import nullcontext

                return nullcontext()

        return _NoOpTracer()


def get_current_trace_ids() -> Dict[str, str]:
    """
    Retrieve active trace_id and span_id formatted as standard 32/16-char hex strings.
    Used for correlating HTTP responses and structlog context variables.
    """
    try:
        from opentelemetry import trace

        span = trace.get_current_span()
        ctx = span.get_span_context()
        if ctx.is_valid:
            return {
                "trace_id": trace.format_trace_id(ctx.trace_id),
                "span_id": trace.format_span_id(ctx.span_id),
            }
    except Exception:
        pass
    return {}
