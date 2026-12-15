"""
Tests for ConvertXAI OpenTelemetry Distributed Tracing Integration.
Verifies TracerProvider configuration, custom span generation, trace_id/span_id extraction,
and context propagation.
"""

import pytest

pytest.importorskip("opentelemetry")
from app.core.telemetry import (
    get_current_trace_ids,
    get_tracer,
    setup_opentelemetry,
)
from fastapi import FastAPI
from opentelemetry import trace


def test_opentelemetry_setup_on_app():
    """Verify that setup_opentelemetry instruments a FastAPI application without error."""
    test_app = FastAPI()
    setup_opentelemetry(test_app)

    provider = trace.get_tracer_provider()
    assert provider is not None


def test_custom_span_creation_and_attributes():
    """Verify that custom spans can be created with domain attributes."""
    tracer = get_tracer("convertxai.tests")

    with tracer.start_as_current_span("pdf_compression_operation") as span:
        span.set_attribute("convertxai.tool", "pdf-compress")
        span.set_attribute("convertxai.file_size_bytes", 5242880)
        span.set_attribute("convertxai.compression_level", "extreme")

        # Verify active trace IDs are non-empty and 32/16-char hex strings
        ids = get_current_trace_ids()
        assert "trace_id" in ids
        assert "span_id" in ids
        assert len(ids["trace_id"]) == 32
        assert len(ids["span_id"]) == 16


def test_nested_spans_share_trace_id():
    """Verify that child spans inherit the parent's trace_id for distributed correlation."""
    tracer = get_tracer("convertxai.tests")

    with tracer.start_as_current_span("parent_job"):
        parent_ids = get_current_trace_ids()

        with tracer.start_as_current_span("child_task"):
            child_ids = get_current_trace_ids()

            # Trace IDs must match for distributed tracing correlation
            assert child_ids["trace_id"] == parent_ids["trace_id"]
            # Span IDs must be unique
            assert child_ids["span_id"] != parent_ids["span_id"]


def test_trace_ids_empty_outside_active_span():
    """Verify get_current_trace_ids returns empty dict when no active trace context exists."""
    ids = get_current_trace_ids()
    assert ids == {}
