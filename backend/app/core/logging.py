"""
ConvertXAI — Centralized Structured Logging System
Configures structlog for high-performance JSON logging in production and
human-readable console formatting in development.
Provides unified log formatting for both structlog and standard library logging.
"""

import logging
import os
import sys
from typing import Any, Optional

import structlog
from structlog.types import Processor

# Cached configuration flag
_LOGGING_CONFIGURED = False


def is_json_logging_enabled(log_format: Optional[str] = None) -> bool:
    """Determine whether JSON logging should be enabled."""
    fmt = (log_format or os.getenv("LOG_FORMAT", "auto")).lower()
    if fmt == "json":
        return True
    if fmt == "console":
        return False
    # Auto: production/staging use JSON, development uses console
    env = os.getenv("APP_ENV", "development").lower()
    return env in ("production", "staging", "prod")


def configure_logging(
    log_level: Optional[str] = None,
    log_format: Optional[str] = None,
    force_reconfigure: bool = False,
) -> None:
    """
    Configure unified structured logging for ConvertXAI.
    Routes both structlog calls and Python stdlib logging calls through
    the same structured processing pipeline (JSON in prod, Console in dev).
    """
    global _LOGGING_CONFIGURED
    if _LOGGING_CONFIGURED and not force_reconfigure:
        return

    level_name = (log_level or os.getenv("LOG_LEVEL", "INFO")).upper()
    numeric_level = getattr(logging, level_name, logging.INFO)
    use_json = is_json_logging_enabled(log_format)

    # Common processors shared by structlog and standard library log entries
    shared_processors: list[Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.ExtraAdder(),
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
    ]

    # Renderer for the final output
    if use_json:
        final_renderer: Processor = structlog.processors.JSONRenderer()
    else:
        final_renderer = structlog.dev.ConsoleRenderer(colors=sys.stderr.isatty())

    # Configure structlog internal pipeline
    structlog.configure(
        processors=[
            *shared_processors,
            structlog.stdlib.filter_by_level,
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        context_class=dict,
        cache_logger_on_first_use=True,
    )

    # Formatter for the standard library logging handler
    formatter = structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=shared_processors,
        processors=[
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            final_renderer,
        ],
    )

    # Configure standard library root logger handler
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)

    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    # Remove any existing handlers to prevent duplicate output
    root_logger.handlers.clear()
    root_logger.addHandler(handler)

    # Prevent noisy third-party loggers from flooding the stream
    for noisy in ["uvicorn.access", "sqlalchemy.engine", "httpcore", "httpx"]:
        logging.getLogger(noisy).setLevel(logging.WARNING)

    _LOGGING_CONFIGURED = True


def get_logger(name: Optional[str] = "convertxai") -> structlog.stdlib.BoundLogger:
    """
    Get a structured logger instance bound to the given name.
    """
    if not _LOGGING_CONFIGURED:
        configure_logging()
    return structlog.get_logger(name)


def bind_contextvars(**kwargs: Any) -> None:
    """Bind key-value pairs to the current async context."""
    structlog.contextvars.bind_contextvars(**kwargs)


def clear_contextvars() -> None:
    """Clear all context variables for the current async context."""
    structlog.contextvars.clear_contextvars()


def unbind_contextvars(*keys: str) -> None:
    """Unbind specific keys from the current async context."""
    structlog.contextvars.unbind_contextvars(*keys)
