"""
ConvertXAI — Database Query Performance & Connection Pool Benchmarks
Tests query execution thresholds, N+1 pattern detection, and connection pool metrics.
"""

from app.core.query_optimizer import (
    N_PLUS_ONE_THRESHOLD,
    SLOW_QUERY_THRESHOLD_MS,
    get_query_stats,
    normalize_statement,
    reset_query_context,
)
from app.core.redis_ha import ha_redis


class TestDatabaseQueryBenchmarks:
    """Benchmarks query optimizer thresholds and metrics collection."""

    def setup_method(self):
        reset_query_context()

    def test_sql_fingerprint_normalization(self):
        """Statement literals must be stripped to group query shapes accurately."""
        stmt1 = "SELECT * FROM users WHERE id = 42 AND status = 'active'"
        stmt2 = "SELECT * FROM users WHERE id = 100 AND status = 'inactive'"
        assert normalize_statement(stmt1) == normalize_statement(stmt2)

    def test_query_context_stats_initial_state(self):
        """Initial query metrics should be zeroed and clean."""
        stats = get_query_stats()
        assert stats["total_queries"] == 0
        assert stats["slow_queries"] == []
        assert stats["n_plus_one_alerts"] == []

    def test_slow_query_threshold_configuration(self):
        """Slow query threshold should be configured at 150ms ceiling."""
        assert SLOW_QUERY_THRESHOLD_MS == 150.0

    def test_n_plus_one_threshold_configuration(self):
        """N+1 repeated query pattern threshold should alert at 5 repeated queries."""
        assert N_PLUS_ONE_THRESHOLD == 5

    def test_redis_connection_pool_metrics(self):
        """HA Redis manager should provide client and memory health telemetry."""
        pool_status = ha_redis.get_pool_status()
        assert "ha_mode" in pool_status
        assert "status" in pool_status
        assert pool_status["status"] in ("healthy", "degraded")
