"""
Tests for ConvertXAI Structlog JSON Logging Integration.
Verifies JSON formatting, schema keys, contextvars binding, and standard library redirection.
"""

import io
import json
import logging

import pytest
from app.core.logging import (
    bind_contextvars,
    clear_contextvars,
    configure_logging,
    get_logger,
    is_json_logging_enabled,
)


@pytest.fixture(autouse=True)
def clean_context():
    """Ensure contextvars are cleared before and after each test."""
    clear_contextvars()
    yield
    clear_contextvars()


def test_is_json_logging_enabled():
    assert is_json_logging_enabled("json") is True
    assert is_json_logging_enabled("console") is False


def test_structlog_json_output_format(monkeypatch):
    """Verify that get_logger produces valid single-line JSON with required schema fields."""
    stream = io.StringIO()
    configure_logging(log_level="INFO", log_format="json", force_reconfigure=True)

    # Re-attach stream to capture stdout
    root = logging.getLogger()
    for handler in root.handlers:
        if isinstance(handler, logging.StreamHandler):
            handler.stream = stream

    logger = get_logger("convertxai.test.suite")
    logger.info("file_converted_successfully", tool="pdf_to_word", pages=15, duration_ms=230.5)

    output = stream.getvalue().strip()
    assert output, "No log output produced"

    # Must be valid JSON
    data = json.loads(output)
    assert data["event"] == "file_converted_successfully"
    assert data["logger"] == "convertxai.test.suite"
    assert data["level"] == "info"
    assert "timestamp" in data
    assert data["tool"] == "pdf_to_word"
    assert data["pages"] == 15
    assert data["duration_ms"] == 230.5


def test_contextvars_injection(monkeypatch):
    """Verify that bind_contextvars injects correlation IDs into structured JSON output."""
    stream = io.StringIO()
    configure_logging(log_level="INFO", log_format="json", force_reconfigure=True)

    root = logging.getLogger()
    for handler in root.handlers:
        if isinstance(handler, logging.StreamHandler):
            handler.stream = stream

    logger = get_logger("convertxai.api")
    bind_contextvars(request_id="req-uuid-1234", user_id="usr_888", client_ip="192.168.1.100")
    logger.info("payment_verified", amount=499, currency="INR")

    data = json.loads(stream.getvalue().strip())
    assert data["event"] == "payment_verified"
    assert data["request_id"] == "req-uuid-1234"
    assert data["user_id"] == "usr_888"
    assert data["client_ip"] == "192.168.1.100"
    assert data["amount"] == 499

    # Clear contextvars and verify they are no longer included
    stream.truncate(0)
    stream.seek(0)
    clear_contextvars()
    logger.info("subsequent_action", state="fresh")

    data_after = json.loads(stream.getvalue().strip())
    assert "request_id" not in data_after
    assert "user_id" not in data_after
    assert data_after["state"] == "fresh"


def test_standard_logging_routed_through_structlog(monkeypatch):
    """Verify that Python's standard logging.getLogger() calls are captured and formatted as JSON."""
    stream = io.StringIO()
    configure_logging(log_level="INFO", log_format="json", force_reconfigure=True)

    root = logging.getLogger()
    for handler in root.handlers:
        if isinstance(handler, logging.StreamHandler):
            handler.stream = stream

    legacy_logger = logging.getLogger("legacy.thirdparty.client")
    legacy_logger.warning("Connection pool nearly exhausted")

    output = stream.getvalue().strip()
    data = json.loads(output)
    assert data["event"] == "Connection pool nearly exhausted"
    assert data["logger"] == "legacy.thirdparty.client"
    assert data["level"] == "warning"
    assert "timestamp" in data


def test_log_level_filtering(monkeypatch):
    """Verify that messages below the configured log_level threshold are suppressed."""
    stream = io.StringIO()
    configure_logging(log_level="WARNING", log_format="json", force_reconfigure=True)

    root = logging.getLogger()
    for handler in root.handlers:
        if isinstance(handler, logging.StreamHandler):
            handler.stream = stream

    logger = get_logger("convertxai.filter")
    logger.info("this_should_be_filtered_out")
    logger.debug("this_too_should_be_filtered")
    logger.warning("this_should_appear", reason="warning_threshold")

    lines = [l for l in stream.getvalue().strip().split("\n") if l]
    assert len(lines) == 1
    data = json.loads(lines[0])
    assert data["event"] == "this_should_appear"
    assert data["reason"] == "warning_threshold"
