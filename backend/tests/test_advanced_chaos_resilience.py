"""
ConvertX AI — Advanced Chaos Engineering & Resilience Test Suite
Extends the base chaos tests with fault injection for:
1. Cascading multi-service failures (Redis + Postgres + Disk simultaneously)
2. Rate limiter automatic in-memory fallback when Redis is unreachable
3. Circuit breaker state transitions & fail-fast concurrency guarantees
4. Real AIProviderManager multi-provider cascade (Groq -> Gemini -> OpenAI -> Ollama -> Mock) & circuit breaking
5. Recovery time verification (self-healing validation within SLA budget)
6. Retry with exponential backoff/jitter & WebSocket mass disconnection pruning
"""

import asyncio
import time
from unittest.mock import AsyncMock, patch

import pytest
import redis.exceptions
from app.utils.observability import check_system_readiness
from fastapi import HTTPException
from sqlalchemy.exc import OperationalError
from starlette.requests import Request


# ---------------------------------------------------------------------------
# 1. Cascading Multi-Service Failure & Graceful Fallback
# ---------------------------------------------------------------------------
class TestCascadingServiceFailure:
    """Simulate simultaneous Redis + PostgreSQL + Storage failures."""

    @pytest.mark.asyncio
    async def test_all_services_down_returns_degraded_not_crash(self):
        """When ALL backing services fail, readiness returns structured degraded response."""
        with (
            patch(
                "sqlalchemy.ext.asyncio.AsyncSession.execute",
                side_effect=OperationalError("SELECT 1", {}, Exception("DB connection refused")),
            ),
            patch(
                "redis.asyncio.from_url",
                side_effect=redis.exceptions.ConnectionError("Redis refused"),
            ),
            patch(
                "shutil.disk_usage",
                side_effect=OSError("Disk I/O error"),
            ),
            patch("app.config.settings.mongodb_url", ""),
        ):
            status = await check_system_readiness()
            assert status["status"] == "degraded"
            assert status["services"]["database"]["status"] == "down"
            assert status["services"]["redis"]["status"] == "degraded_fallback"

    @pytest.mark.asyncio
    async def test_partial_recovery_database_up_redis_down_rate_limiter_fallback(self):
        """When Redis fails, rate limiter cleanly falls back to in-memory enforcement."""
        import app.security.rate_limiter as rl

        rl._redis_client = None
        rl._redis_available = False
        rl._last_redis_check = 0.0

        try:
            with patch(
                "redis.asyncio.from_url",
                side_effect=redis.exceptions.ConnectionError("Redis network unreachable"),
            ):
                client = await rl._get_redis_client()
                assert client is None

                limiter = rl.RateLimiter(requests_per_minute=2, prefix="chaos_mem", window_seconds=60)
                req = Request(
                    {
                        "type": "http",
                        "method": "POST",
                        "path": "/api/auth/login",
                        "headers": [],
                        "client": ("127.0.0.99", 5000),
                    }
                )
                await limiter(req)
                await limiter(req)

                with pytest.raises(HTTPException) as exc:
                    await limiter(req)
                assert exc.value.status_code == 429
        finally:
            rl._redis_client = None
            rl._redis_available = False
            rl._last_redis_check = 0.0


# ---------------------------------------------------------------------------
# 2. Circuit Breaker State Machine & Concurrent Fail-Fast
# ---------------------------------------------------------------------------
class TestCircuitBreakerAICascade:
    """Verify circuit breaker state machine transitions and fail-fast concurrency."""

    @pytest.mark.asyncio
    async def test_circuit_breaker_state_transitions_under_sustained_failure(self):
        """Circuit breaker transitions: CLOSED -> OPEN -> HALF_OPEN -> CLOSED."""
        from app.core.circuit_breaker import CircuitBreaker, CircuitBreakerOpenException, CircuitState

        cb = CircuitBreaker(
            name="test_ai_cascade_stress",
            failure_threshold=3,
            recovery_timeout=0.05,
            half_open_max_calls=1,
        )

        for i in range(3):
            with pytest.raises(ConnectionError):
                await cb.call_async(_always_fail, ConnectionError(f"Provider timeout #{i}"))

        assert cb.state == CircuitState.OPEN

        start = time.monotonic()
        with pytest.raises(CircuitBreakerOpenException):
            await cb.call_async(_healthy_response)
        elapsed = time.monotonic() - start
        assert elapsed < 0.05

        await asyncio.sleep(0.06)
        assert cb.state == CircuitState.HALF_OPEN

        result = await cb.call_async(_healthy_response)
        assert result == "AI response OK"
        assert cb.state == CircuitState.CLOSED

    @pytest.mark.asyncio
    async def test_circuit_breaker_half_open_failure_retrips(self):
        """If the probe call in HALF_OPEN fails, breaker transitions immediately back to OPEN."""
        from app.core.circuit_breaker import CircuitBreaker, CircuitState

        cb = CircuitBreaker(
            name="test_retrip",
            failure_threshold=2,
            recovery_timeout=0.03,
            half_open_max_calls=1,
        )

        for _ in range(2):
            with pytest.raises(RuntimeError):
                await cb.call_async(_always_fail, RuntimeError("Provider down"))
        assert cb.state == CircuitState.OPEN

        await asyncio.sleep(0.04)
        assert cb.state == CircuitState.HALF_OPEN

        with pytest.raises(RuntimeError):
            await cb.call_async(_always_fail, RuntimeError("Still down"))
        assert cb.state == CircuitState.OPEN

    @pytest.mark.asyncio
    async def test_concurrent_requests_during_circuit_open(self):
        """Multiple concurrent requests fail-fast when circuit is OPEN."""
        from app.core.circuit_breaker import CircuitBreaker, CircuitBreakerOpenException, CircuitState

        cb = CircuitBreaker(name="test_concurrent_open", failure_threshold=1, recovery_timeout=1.0)

        with pytest.raises(ValueError):
            await cb.call_async(_always_fail, ValueError("boom"))
        assert cb.state == CircuitState.OPEN

        async def try_call():
            with pytest.raises(CircuitBreakerOpenException):
                await cb.call_async(_healthy_response)

        await asyncio.gather(*[try_call() for _ in range(10)])


# ---------------------------------------------------------------------------
# 3. AIProviderManager Multi-Provider Cascade & Circuit Breaker Verification
# ---------------------------------------------------------------------------
class TestAIProviderManagerCascadeChaos:
    """Exercise real AIProviderManager cascade (Groq -> Gemini -> OpenAI -> Ollama) under failures."""

    @pytest.mark.asyncio
    async def test_ai_manager_cascades_across_providers_on_failure(self):
        """When Groq times out and Gemini errors, AIProviderManager automatically fails over to OpenAI."""
        from app.services.ai.provider_manager import AIProviderManager

        mgr = AIProviderManager()
        mgr.groq_key = "test-groq-key"
        mgr.gemini_key = "test-gemini-key"
        mgr.openai_key = "test-openai-key"
        mgr.ollama_enabled = False
        mgr.ollama_url = ""
        mgr.timeout = 1.0

        with (
            patch(
                "app.services.ai.provider_manager._call_groq",
                new=AsyncMock(side_effect=TimeoutError("Groq edge timeout")),
            ),
            patch(
                "app.services.ai.provider_manager._call_gemini",
                new=AsyncMock(side_effect=ConnectionError("Gemini 503 upstream reset")),
            ),
            patch(
                "app.services.ai.provider_manager._call_openai",
                new=AsyncMock(return_value="OpenAI fallback summary"),
            ),
        ):
            res = await mgr.generate_completion("Summarize contract", max_retries=1)

        assert res["success"] is True
        assert res["provider"] == "openai"
        assert res["content"] == "OpenAI fallback summary"
        assert mgr._health["groq"].failures == 1
        assert mgr._health["gemini"].failures == 1
        assert mgr._health["openai"].failures == 0

    @pytest.mark.asyncio
    async def test_ai_manager_trips_provider_circuit_after_three_failures(self):
        """After 3 consecutive Groq failures, its circuit opens and subsequent calls skip Groq."""
        from app.services.ai.provider_manager import AIProviderManager

        mgr = AIProviderManager()
        mgr.groq_key = "test-groq-key"
        mgr.gemini_key = "test-gemini-key"
        mgr.openai_key = ""
        mgr.ollama_enabled = False
        mgr.ollama_url = ""

        groq_mock = AsyncMock(side_effect=ConnectionError("Groq down"))
        gemini_mock = AsyncMock(return_value="Gemini standby OK")

        with (
            patch("app.services.ai.provider_manager._call_groq", new=groq_mock),
            patch("app.services.ai.provider_manager._call_gemini", new=gemini_mock),
        ):
            # 3 calls trip Groq's circuit breaker (failure_threshold = 3)
            for _ in range(3):
                r = await mgr.generate_completion("hello", max_retries=1)
                assert r["provider"] == "gemini"

            assert mgr._health["groq"].is_available() is False
            calls_before_skip = groq_mock.await_count

            # 4th call must skip Groq completely without invoking _call_groq
            r4 = await mgr.generate_completion("hello again", max_retries=1)
            assert r4["provider"] == "gemini"
            assert groq_mock.await_count == calls_before_skip


# ---------------------------------------------------------------------------
# 4. Recovery Time Verification
# ---------------------------------------------------------------------------
class TestRecoveryTimeVerification:
    """Measure and validate self-healing recovery time."""

    @pytest.mark.asyncio
    async def test_database_recovery_within_acceptable_window(self):
        """After a PostgreSQL failure, readiness recovers within 5 seconds."""
        with patch("app.config.settings.mongodb_url", ""):
            with patch(
                "sqlalchemy.ext.asyncio.AsyncSession.execute",
                side_effect=OperationalError("SELECT 1", {}, Exception("connection reset")),
            ):
                down = await check_system_readiness()
                assert down["status"] == "degraded"

            start = time.monotonic()
            recovered = await check_system_readiness()
            recovery_ms = (time.monotonic() - start) * 1000

            assert recovered["status"] in ("ok", "ready")
            assert recovered["services"]["database"]["status"] == "ok"
            assert recovery_ms < 5000, f"Recovery took {recovery_ms:.0f}ms, exceeds 5s budget"


# ---------------------------------------------------------------------------
# 5. Retry Logic Under Sustained Back-Pressure
# ---------------------------------------------------------------------------
class TestRetryUnderBackPressure:
    """Verify retry with exponential backoff doesn't amplify failures."""

    @pytest.mark.asyncio
    async def test_retry_respects_max_attempts(self):
        """Retry decorator stops after max_retries and raises the last error."""
        from app.core.retry import with_retry

        attempt_count = 0

        @with_retry(max_retries=3, base_delay=0.001, max_delay=0.01, retry_on=(ConnectionError,))
        async def unstable_service():
            nonlocal attempt_count
            attempt_count += 1
            raise ConnectionError("Service overloaded")

        with pytest.raises(ConnectionError):
            await unstable_service()

        assert attempt_count == 4

    @pytest.mark.asyncio
    async def test_retry_with_jitter_prevents_thundering_herd(self):
        """Backoff with jitter should produce varying delays."""
        from app.core.retry import calculate_backoff

        delays = set()
        for attempt in range(5):
            delay = calculate_backoff(attempt, base_delay=0.1, max_delay=5.0, jitter=True)
            delays.add(round(delay, 4))

        assert len(delays) >= 2


# ---------------------------------------------------------------------------
# 6. WebSocket Connection Resilience
# ---------------------------------------------------------------------------
class TestWebSocketResilience:
    """Verify WebSocket manager handles mass disconnection gracefully."""

    @pytest.mark.asyncio
    async def test_mass_client_disconnection(self):
        """50 clients disconnect simultaneously — no crash, dead sockets pruned."""
        from app.services.websocket_manager import JobProgressManager

        manager = JobProgressManager()
        job_id = "stress-test-job"

        for i in range(50):
            ws = AsyncMock()
            ws.send_json = AsyncMock(side_effect=ConnectionResetError("Client disconnected") if i % 2 == 0 else None)
            await manager.connect(ws, job_id=job_id, user_id=f"user-{i}")

        assert manager.get_connection_count(job_id) == 50

        await manager.broadcast_to_job(job_id, {"progress": 100, "status": "completed"})
        assert manager.get_connection_count(job_id) == 25


# ---------------------------------------------------------------------------
# Helper functions
# ---------------------------------------------------------------------------
async def _always_fail(exc: Exception):
    raise exc


async def _healthy_response():
    return "AI response OK"
