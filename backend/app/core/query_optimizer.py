"""
ConvertXAI — Database Query Optimization & Monitoring
Provides:
1. Slow query logging when statement execution exceeds threshold (default: 150ms).
2. Automated N+1 query detection heuristic tracking repeated query patterns within request context.
3. Query metrics collectors and context isolation using Python contextvars.
"""

import re
import time
from contextvars import ContextVar
from typing import Any, Dict, Optional

from sqlalchemy import event

from app.core.logging import get_logger

logger = get_logger("convertxai.database.optimizer")

# Default thresholds
SLOW_QUERY_THRESHOLD_MS = 150.0
N_PLUS_ONE_THRESHOLD = 5


def _default_query_stats() -> Dict[str, Any]:
    return {
        "total_queries": 0,
        "query_fingerprints": {},
        "slow_queries": [],
        "n_plus_one_alerts": [],
    }


# Context variable to isolate query metrics per HTTP request
_request_query_context: ContextVar[Optional[Dict[str, Any]]] = ContextVar(
    "_request_query_context",
    default=None,
)


def reset_query_context() -> None:
    """Reset query tracking state for the beginning of an HTTP request."""
    _request_query_context.set(_default_query_stats())


def get_query_stats() -> Dict[str, Any]:
    """Retrieve query execution statistics for the current request context."""
    stats = _request_query_context.get()
    if stats is None:
        stats = _default_query_stats()
        _request_query_context.set(stats)
    return stats


def normalize_statement(statement: str) -> str:
    """
    Strip literal values and normalize whitespace to derive an SQL fingerprint.
    E.g., 'SELECT * FROM users WHERE id = 42' -> 'SELECT * FROM users WHERE id = ?'
    """
    # Replace single-quoted strings
    stmt = re.sub(r"'[^']*'", "?", statement)
    # Replace numeric literals
    stmt = re.sub(r"\b\d+\b", "?", stmt)
    # Collapse multiple whitespaces
    stmt = re.sub(r"\s+", " ", stmt).strip()
    return stmt


def on_before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    """Record query start timestamp on connection info dictionary."""
    conn.info.setdefault("query_start_time", []).append(time.perf_counter())


def on_after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
    """
    Evaluate query execution duration and check for slow queries and N+1 patterns.
    """
    start_times = conn.info.get("query_start_time")
    if not start_times:
        return
    start_time = start_times.pop()
    duration_ms = (time.perf_counter() - start_time) * 1000.0

    # Retrieve current context stats
    stats = _request_query_context.get()
    # Shallow copy to trigger context update
    ctx = {
        "total_queries": stats["total_queries"] + 1,
        "query_fingerprints": dict(stats["query_fingerprints"]),
        "slow_queries": list(stats["slow_queries"]),
        "n_plus_one_alerts": list(stats["n_plus_one_alerts"]),
    }

    # 1. Slow Query Detection
    if duration_ms >= SLOW_QUERY_THRESHOLD_MS:
        slow_info = {
            "duration_ms": round(duration_ms, 2),
            "threshold_ms": SLOW_QUERY_THRESHOLD_MS,
            "statement": statement[:300],
        }
        ctx["slow_queries"].append(slow_info)
        logger.warning(
            "slow_query_detected",
            duration_ms=round(duration_ms, 2),
            threshold_ms=SLOW_QUERY_THRESHOLD_MS,
            statement=statement[:300],
        )

    # 2. N+1 Query Detection Heuristic
    fingerprint = normalize_statement(statement)
    current_count = ctx["query_fingerprints"].get(fingerprint, 0) + 1
    ctx["query_fingerprints"][fingerprint] = current_count

    if current_count == N_PLUS_ONE_THRESHOLD:
        alert = {
            "fingerprint": fingerprint[:200],
            "count": current_count,
            "threshold": N_PLUS_ONE_THRESHOLD,
        }
        ctx["n_plus_one_alerts"].append(alert)
        logger.warning(
            "n_plus_one_query_detected",
            fingerprint=fingerprint[:200],
            count=current_count,
            threshold=N_PLUS_ONE_THRESHOLD,
        )

    _request_query_context.set(ctx)


def setup_query_monitoring(engine_or_sync) -> None:
    """Attach query monitoring event listeners to an engine or sync_engine."""
    target = getattr(engine_or_sync, "sync_engine", engine_or_sync)

    if not event.contains(target, "before_cursor_execute", on_before_cursor_execute):
        event.listen(target, "before_cursor_execute", on_before_cursor_execute)
    if not event.contains(target, "after_cursor_execute", on_after_cursor_execute):
        event.listen(target, "after_cursor_execute", on_after_cursor_execute)
