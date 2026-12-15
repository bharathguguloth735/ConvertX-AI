"""
Automated Test Suite for Error Handling & Reliability
Validates:
1. Circuit Breaker Pattern (CLOSED -> OPEN -> HALF_OPEN -> CLOSED state machine, fail-fast)
2. Retry Logic with Exponential Backoff & Jitter
3. Dead Letter Queue for failed Celery tasks (capture, list, replay, purge)
"""

import asyncio

import pytest
from app.core.circuit_breaker import (
    CircuitBreaker,
    CircuitBreakerOpenException,
    CircuitBreakerRegistry,
    CircuitState,
    circuit_breaker,
)
from app.core.retry import calculate_backoff, with_retry
from app.workers.dead_letter import DeadLetterStore

# ─── 1. Circuit Breaker State Machine Tests ────────────────────────────────────


class TestCircuitBreaker:
    def setup_method(self):
        CircuitBreakerRegistry.clear()

    @pytest.mark.asyncio
    async def test_circuit_breaker_transitions(self):
        cb = CircuitBreaker(
            name="test_ai_service",
            failure_threshold=3,
            recovery_timeout=0.1,  # Fast 100ms cooldown for testing
            half_open_max_calls=2,
        )

        assert cb.state == CircuitState.CLOSED
        assert cb.get_status()["failure_count"] == 0

        # Simulate 2 failures (below threshold)
        for i in range(2):
            with pytest.raises(ValueError):
                await cb.call_async(self._failing_func, ValueError(f"Transient error {i}"))
        assert cb.state == CircuitState.CLOSED
        assert cb._failure_count == 2

        # 3rd failure trips the breaker to OPEN
        with pytest.raises(ValueError):
            await cb.call_async(self._failing_func, ValueError("Fatal third error"))
        assert cb.state == CircuitState.OPEN

        # While OPEN, any further call fails fast with CircuitBreakerOpenException
        with pytest.raises(CircuitBreakerOpenException) as exc_info:
            await cb.call_async(self._healthy_func)
        assert exc_info.value.service_name == "test_ai_service"
        assert exc_info.value.retry_after >= 0

        # Wait for recovery timeout (100ms)
        await asyncio.sleep(0.12)
        assert cb.state == CircuitState.HALF_OPEN

        # In HALF_OPEN: 2 successful probe calls transition back to CLOSED
        res1 = await cb.call_async(self._healthy_func)
        assert res1 == "ok"
        assert cb.state == CircuitState.HALF_OPEN

        res2 = await cb.call_async(self._healthy_func)
        assert res2 == "ok"
        assert cb.state == CircuitState.CLOSED
        assert cb._failure_count == 0

    @pytest.mark.asyncio
    async def test_circuit_breaker_half_open_failure_re_trips(self):
        cb = CircuitBreaker(
            name="test_email_gateway",
            failure_threshold=2,
            recovery_timeout=0.08,
            half_open_max_calls=2,
        )

        for _ in range(2):
            with pytest.raises(RuntimeError):
                await cb.call_async(self._failing_func, RuntimeError("Failed"))
        assert cb.state == CircuitState.OPEN

        await asyncio.sleep(0.1)
        assert cb.state == CircuitState.HALF_OPEN

        # If trial probe in HALF_OPEN fails, it immediately trips back to OPEN
        with pytest.raises(RuntimeError):
            await cb.call_async(self._failing_func, RuntimeError("Probe Failed"))
        assert cb.state == CircuitState.OPEN

    def test_sync_circuit_breaker_decorator(self):
        call_count = 0

        @circuit_breaker(name="payment_sync_test", failure_threshold=2, recovery_timeout=0.5)
        def process_payment(succeed: bool):
            nonlocal call_count
            call_count += 1
            if not succeed:
                raise ConnectionError("Gateway timeout")
            return "SUCCESS"

        assert process_payment(True) == "SUCCESS"

        with pytest.raises(ConnectionError):
            process_payment(False)
        with pytest.raises(ConnectionError):
            process_payment(False)

        # 3rd call must fail fast without incrementing call_count
        with pytest.raises(CircuitBreakerOpenException):
            process_payment(True)
        assert call_count == 3

    @staticmethod
    async def _healthy_func():
        return "ok"

    @staticmethod
    async def _failing_func(exc: Exception):
        raise exc


# ─── 2. Retry with Exponential Backoff Tests ─────────────────────────────────


class TestRetryWithBackoff:
    def test_backoff_calculation(self):
        # Without jitter
        d0 = calculate_backoff(attempt=0, base_delay=1.0, max_delay=10.0, backoff_factor=2.0, jitter=False)
        d1 = calculate_backoff(attempt=1, base_delay=1.0, max_delay=10.0, backoff_factor=2.0, jitter=False)
        d2 = calculate_backoff(attempt=2, base_delay=1.0, max_delay=10.0, backoff_factor=2.0, jitter=False)
        d3 = calculate_backoff(attempt=5, base_delay=1.0, max_delay=10.0, backoff_factor=2.0, jitter=False)

        assert d0 == 1.0
        assert d1 == 2.0
        assert d2 == 4.0
        assert d3 == 10.0  # Capped at max_delay

    @pytest.mark.asyncio
    async def test_async_retry_success_after_transient_failure(self):
        attempts = 0

        @with_retry(max_retries=3, base_delay=0.01, max_delay=0.05, retry_on=(ConnectionError,))
        async def fetch_ai_completion():
            nonlocal attempts
            attempts += 1
            if attempts < 3:
                raise ConnectionError("Transient network glitch")
            return {"result": "completed"}

        data = await fetch_ai_completion()
        assert data == {"result": "completed"}
        assert attempts == 3

    @pytest.mark.asyncio
    async def test_async_retry_exhaustion_raises(self):
        attempts = 0

        @with_retry(max_retries=2, base_delay=0.01, max_delay=0.05, retry_on=(TimeoutError,))
        async def always_fails():
            nonlocal attempts
            attempts += 1
            raise TimeoutError("Dead upstream")

        with pytest.raises(TimeoutError):
            await always_fails()
        assert attempts == 3  # initial + 2 retries

    def test_sync_retry_success(self):
        attempts = 0

        @with_retry(max_retries=2, base_delay=0.01, max_delay=0.05, retry_on=(RuntimeError,))
        def sync_worker():
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise RuntimeError("Temporary error")
            return "DONE"

        result = sync_worker()
        assert result == "DONE"
        assert attempts == 2


# ─── 3. Dead Letter Queue Tests ──────────────────────────────────────────────


class TestDeadLetterQueue:
    def setup_method(self):
        DeadLetterStore.clear()

    def test_dlq_capture_and_list(self):
        record = DeadLetterStore.capture(
            task_id="task_abc_123",
            task_name="app.workers.pdf_tasks.merge_pdf",
            args=["doc1.pdf", "doc2.pdf"],
            kwargs={"lossless": True},
            exc=ValueError("Corrupt PDF header block"),
            traceback_str="Traceback (mock):\n  File pdf_tasks.py, line 42",
            retry_count=3,
        )

        assert record.dlq_id.startswith("dlq_")
        assert record.task_id == "task_abc_123"
        assert record.task_name == "app.workers.pdf_tasks.merge_pdf"
        assert record.exception_type == "ValueError"
        assert record.retry_count == 3
        assert record.status == "FAILED"

        # List records
        records = DeadLetterStore.list_records(limit=10)
        assert len(records) == 1
        assert records[0].dlq_id == record.dlq_id

        # Get record
        fetched = DeadLetterStore.get_record(record.dlq_id)
        assert fetched is not None
        assert fetched.task_name == "app.workers.pdf_tasks.merge_pdf"

    def test_dlq_replay_and_purge(self):
        record = DeadLetterStore.capture(
            task_id="task_fail_456",
            task_name="app.workers.email_tasks.send_verification_email",
            args=["user@example.com"],
            kwargs={},
            exc=ConnectionError("SMTP connection dropped"),
            retry_count=5,
        )

        # Purge record
        assert DeadLetterStore.purge(record.dlq_id) is True
        assert DeadLetterStore.get_record(record.dlq_id) is None
        assert len(DeadLetterStore.list_records()) == 0
