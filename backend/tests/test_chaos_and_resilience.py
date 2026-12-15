"""
ConvertX AI — Chaos & Resilience Test Suite
Simulates Toxiproxy-style network failure injection (connection drops, latency spikes,
socket resets, and connection pool exhaustion) for Redis and PostgreSQL.
Verifies graceful degradation, in-memory fallbacks, and automatic self-healing.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import redis.exceptions
from app.services.websocket_manager import JobProgressManager, publish_job_progress
from app.utils.observability import check_system_readiness
from app.workers.distributed_beat import DistributedRedisBeatScheduler
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as SQLTimeoutError


class ToxiproxyChaosSimulator:
    """Simulates Toxiproxy network partitions, resets, and latency spikes."""

    @staticmethod
    def simulate_connection_reset(*args, **kwargs):
        raise ConnectionResetError("Toxiproxy injected: Connection reset by peer")

    @staticmethod
    def simulate_redis_connection_error(*args, **kwargs):
        raise redis.exceptions.ConnectionError("Toxiproxy injected: Error connecting to Redis host")

    @staticmethod
    def simulate_redis_timeout(*args, **kwargs):
        raise redis.exceptions.TimeoutError("Toxiproxy injected: Redis command timed out")

    @staticmethod
    def simulate_postgres_drop(*args, **kwargs):
        raise OperationalError(
            "SELECT 1", {}, Exception("Toxiproxy injected: server closed the connection unexpectedly")
        )

    @staticmethod
    def simulate_postgres_pool_exhaustion(*args, **kwargs):
        raise SQLTimeoutError("QueuePool limit of size 5 overflow 10 reached, connection timed out")


class TestRedisChaosResilience:
    """Verifies that Redis network drops do not crash the application or worker tasks."""

    def test_publish_job_progress_survives_redis_connection_drop(self):
        """Simulate abrupt Redis host failure during worker task completion."""
        with patch("redis.from_url", side_effect=ToxiproxyChaosSimulator.simulate_redis_connection_error):
            # Must not raise an unhandled exception
            try:
                publish_job_progress(
                    job_id="chaos-job-123",
                    status="completed",
                    progress=100,
                    output_file_id="out-456",
                )
            except Exception as e:
                pytest.fail(f"publish_job_progress failed under Redis connection drop: {e}")

    def test_publish_job_progress_survives_redis_timeout(self):
        """Simulate high network latency / timeout packet drop."""
        with patch("redis.from_url", side_effect=ToxiproxyChaosSimulator.simulate_redis_timeout):
            try:
                publish_job_progress(
                    job_id="chaos-job-timeout",
                    status="processing",
                    progress=45,
                )
            except Exception as e:
                pytest.fail(f"publish_job_progress failed under Redis timeout: {e}")

    @pytest.mark.asyncio
    async def test_websocket_manager_survives_client_socket_reset(self):
        """Simulate clients abruptly cutting TCP connection without clean close frame."""
        manager = JobProgressManager()
        mock_ws_alive = AsyncMock()
        mock_ws_dead = AsyncMock()
        mock_ws_dead.send_json.side_effect = ConnectionResetError("Client TCP reset")

        await manager.connect(mock_ws_alive, job_id="job-reset", user_id="user-1")
        await manager.connect(mock_ws_dead, job_id="job-reset", user_id="user-2")

        assert manager.get_connection_count("job-reset") == 2

        # Broadcast update: dead socket must be pruned, live socket must receive message
        await manager.broadcast_to_job("job-reset", {"progress": 50})

        # Dead socket pruned; live socket kept
        assert manager.get_connection_count("job-reset") == 1
        mock_ws_alive.send_json.assert_awaited_once_with({"progress": 50})

    def test_distributed_beat_scheduler_resilience_under_redis_network_failure(self, tmp_path):
        """Simulate Celery Beat losing Redis network connection during leader election."""
        from celery import Celery

        dummy_app = Celery("test_chaos_beat")
        scheduler = DistributedRedisBeatScheduler(
            app=dummy_app,
            schedule_filename=str(tmp_path / "test-chaos-schedule"),
        )

        # Mock Redis client raising ConnectionError
        mock_redis = MagicMock()
        mock_redis.set.side_effect = ToxiproxyChaosSimulator.simulate_redis_connection_error
        scheduler._redis = mock_redis

        # Must not raise; must return False and retain non-leader status under network failure
        leadership = scheduler.acquire_or_renew_leadership()
        assert leadership is False
        assert scheduler._is_leader is False

        # When network is restored, it should self-heal and acquire leadership
        mock_redis.set.side_effect = None
        mock_redis.set.return_value = True

        leadership_restored = scheduler.acquire_or_renew_leadership()
        assert leadership_restored is True
        assert scheduler._is_leader is True

        scheduler.close()


class TestPostgresChaosResilience:
    """Verifies that PostgreSQL connection resets and pool exhaustion degrade gracefully."""

    @pytest.mark.asyncio
    async def test_readiness_probe_graceful_degradation_when_postgres_drops(self):
        """Simulate database disconnection during kubernetes readiness probe."""
        with patch(
            "sqlalchemy.ext.asyncio.AsyncSession.execute",
            side_effect=ToxiproxyChaosSimulator.simulate_postgres_drop,
        ):
            status = await check_system_readiness()
            # Probe must return structured degraded status, never an unhandled 500 crash
            assert status["status"] == "degraded"
            assert status["services"]["database"]["status"] == "down"
            assert "Toxiproxy injected" in status["services"]["database"]["error"]

    @pytest.mark.asyncio
    async def test_readiness_probe_graceful_degradation_under_pool_exhaustion(self):
        """Simulate connection pool exhaustion during traffic spike."""
        with patch(
            "sqlalchemy.ext.asyncio.AsyncSession.execute",
            side_effect=ToxiproxyChaosSimulator.simulate_postgres_pool_exhaustion,
        ):
            status = await check_system_readiness()
            assert status["status"] == "degraded"
            assert status["services"]["database"]["status"] == "down"
            assert "QueuePool limit" in status["services"]["database"]["error"]

    @pytest.mark.asyncio
    async def test_database_auto_reconnection_after_network_restoration(self):
        """Simulate network partition recovery: DB goes down then comes back up."""
        # 1. Failure phase
        with patch(
            "sqlalchemy.ext.asyncio.AsyncSession.execute",
            side_effect=ToxiproxyChaosSimulator.simulate_postgres_drop,
        ):
            down_status = await check_system_readiness()
            assert down_status["status"] == "degraded"

        # 2. Recovery phase (clean execution)
        recovered_status = await check_system_readiness()
        assert recovered_status["status"] in ("ok", "ready")
        assert recovered_status["services"]["database"]["status"] == "ok"
        assert "latency_ms" in recovered_status["services"]["database"]


class TestStorageChaosResilience:
    """Verifies storage low-disk watermark detection."""

    @pytest.mark.asyncio
    async def test_storage_watermark_warning_under_disk_pressure(self):
        """Simulate disk space dropping below 1.0 GB."""
        # Mock disk usage: 100 GB total, 99.5 GB used, 0.5 GB free
        with patch("shutil.disk_usage", return_value=(100 * 1024**3, 99.5 * 1024**3, 0.5 * 1024**3)):
            status = await check_system_readiness()
            assert status["services"]["storage"]["status"] == "warning_low_disk"
            assert status["services"]["storage"]["free_gb"] == 0.5
