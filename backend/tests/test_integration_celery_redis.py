"""
ConvertX AI — Live Celery Worker + Redis Integration Tests
Requires real Redis connection (e.g., docker-compose services or GitHub Actions Redis service).
Run with: pytest tests/test_integration_celery_redis.py -v -m integration

When CI_REQUIRE_REDIS=true is set (e.g., in GitHub Actions), unreachable Redis fails
instead of silently skipping.
"""

import json
import os
import tempfile
import uuid

import pytest
from starlette.requests import Request

redis_url = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
celery_broker = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/1")
celery_backend = os.environ.get("CELERY_RESULT_BACKEND", "redis://localhost:6379/2")

try:
    import redis

    _r = redis.from_url(redis_url, socket_connect_timeout=2)
    _r.ping()
    _r.close()
    REDIS_AVAILABLE = True
except Exception as exc:
    REDIS_AVAILABLE = False
    if os.environ.get("CI_REQUIRE_REDIS", "").lower() == "true":
        raise RuntimeError(f"CI_REQUIRE_REDIS=true but Redis at {redis_url} is unreachable: {exc}") from exc

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(not REDIS_AVAILABLE, reason="Redis not available — skipping live integration tests"),
]


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
@pytest.fixture
def redis_client():
    """Live Redis client for integration assertions."""
    client = redis.from_url(redis_url, decode_responses=True)
    yield client
    client.close()


@pytest.fixture
def broker_redis_client():
    """Live Redis client connected to the Celery broker DB."""
    client = redis.from_url(celery_broker, decode_responses=True)
    yield client
    client.close()


@pytest.fixture(autouse=True)
def reset_async_redis_pool():
    """
    Reset rate_limiter's cached async Redis client per test so each function-scoped
    pytest-asyncio event loop binds cleanly without 'Event loop is closed' errors.
    """
    import app.security.rate_limiter as rl

    rl._redis_client = None
    rl._redis_available = False
    rl._last_redis_check = 0.0
    yield
    rl._redis_client = None
    rl._redis_available = False
    rl._last_redis_check = 0.0


@pytest.fixture
def celery_live_app(setup_test_environment):
    """
    Function-scoped Celery app override (runs AFTER conftest.py's autouse
    setup_test_environment fixture) so tasks dispatch to real Redis instead of memory://.
    """
    from app.workers.celery_app import celery_app

    prev_eager = celery_app.conf.task_always_eager
    prev_prop = celery_app.conf.task_eager_propagates
    prev_broker = celery_app.conf.broker_url
    prev_backend = celery_app.conf.result_backend
    prev_queue = celery_app.conf.task_default_queue

    celery_app.conf.update(
        task_always_eager=False,
        task_eager_propagates=True,
        broker_url=celery_broker,
        result_backend=celery_backend,
        task_default_queue="integration_live_queue",
        broker_transport_options={
            "max_retries": 2,
            "socket_timeout": 5.0,
            "socket_connect_timeout": 5.0,
        },
    )
    yield celery_app

    celery_app.conf.update(
        task_always_eager=prev_eager,
        task_eager_propagates=prev_prop,
        broker_url=prev_broker,
        result_backend=prev_backend,
        task_default_queue=prev_queue,
    )


# ---------------------------------------------------------------------------
# 1. Redis Connectivity & Atomic Primitives
# ---------------------------------------------------------------------------
class TestRedisLiveConnectivity:
    """Verify real Redis connectivity and atomic operations."""

    def test_redis_ping(self, redis_client):
        """Redis PING returns True on a live connection."""
        assert redis_client.ping() is True

    def test_redis_set_get_roundtrip(self, redis_client):
        """SETEX -> GET -> TTL -> DELETE roundtrip."""
        key = f"integration:test:{uuid.uuid4().hex[:8]}"
        redis_client.setex(key, 30, "integration_value")
        assert redis_client.get(key) == "integration_value"
        assert redis_client.ttl(key) > 0
        redis_client.delete(key)
        assert redis_client.get(key) is None

    def test_redis_atomic_incr_for_rate_limiting(self, redis_client):
        """Atomic INCR simulating sliding-window counter."""
        key = f"ratelimit:integration:{uuid.uuid4().hex[:8]}"
        redis_client.setex(key, 10, 0)

        for i in range(1, 6):
            val = redis_client.incr(key)
            assert val == i

        redis_client.delete(key)

    def test_redis_setnx_for_idempotency(self, redis_client):
        """SET NX (set-if-not-exists) enforces atomic idempotency guard."""
        key = f"idempotency:integration:{uuid.uuid4().hex[:8]}"

        claimed = redis_client.set(key, "1", nx=True, ex=30)
        assert claimed is True

        duplicate = redis_client.set(key, "1", nx=True, ex=30)
        assert duplicate is None

        redis_client.delete(key)


# ---------------------------------------------------------------------------
# 2. JWT Blacklist Distributed Sync
# ---------------------------------------------------------------------------
class TestJWTBlacklistDistributedSync:
    """Verify JWT blacklist writes to Redis and reads back across workers."""

    @pytest.mark.asyncio
    async def test_blacklist_token_persists_in_redis(self, redis_client):
        """blacklist_token() writes JTI to Redis with accurate TTL."""
        from app.security.auth import blacklist_token, is_token_blacklisted

        jti = f"test_jti_{uuid.uuid4().hex[:8]}"
        await blacklist_token(jti, remaining_seconds=60)

        redis_key = f"jwt:blacklist:{jti}"
        assert redis_client.exists(redis_key) == 1
        ttl = redis_client.ttl(redis_key)
        assert 50 <= ttl <= 60
        assert await is_token_blacklisted(jti) is True

        redis_client.delete(redis_key)

    @pytest.mark.asyncio
    async def test_blacklist_cross_worker_visibility(self, redis_client):
        """Token blacklisted by worker A is visible to worker B via Redis."""
        from app.security.auth import _in_memory_blacklist, blacklist_token, is_token_blacklisted

        jti = f"cross_worker_{uuid.uuid4().hex[:8]}"
        await blacklist_token(jti, remaining_seconds=60)

        # Simulate Worker B by evicting local L1 cache
        _in_memory_blacklist.pop(jti, None)

        assert await is_token_blacklisted(jti) is True
        redis_client.delete(f"jwt:blacklist:{jti}")


# ---------------------------------------------------------------------------
# 3. Brute-Force Login Lockout via Live Redis
# ---------------------------------------------------------------------------
class TestLoginLockoutLiveRedis:
    """Verify brute-force login lockout counters and threshold enforcement in Redis."""

    @pytest.mark.asyncio
    async def test_login_failure_counter_and_lockout_threshold(self, redis_client):
        """Failed login attempts increment Redis counter and lock out on 5th failure."""
        from app.api.auth import (
            _MAX_FAILED_ATTEMPTS,
            _check_account_locked,
            _check_and_record_login_failure,
            _clear_login_failures,
        )
        from fastapi import HTTPException

        user_id = f"lockout_test_{uuid.uuid4().hex[:8]}"
        redis_key = f"auth:fail:{user_id}"

        try:
            for _ in range(_MAX_FAILED_ATTEMPTS - 1):
                await _check_and_record_login_failure(user_id)

            assert int(redis_client.get(redis_key) or 0) == _MAX_FAILED_ATTEMPTS - 1

            # Threshold attempt triggers 429 lockout
            with pytest.raises(HTTPException) as exc:
                await _check_and_record_login_failure(user_id)
            assert exc.value.status_code == 429

            with pytest.raises(HTTPException) as locked_exc:
                await _check_account_locked(user_id)
            assert locked_exc.value.status_code == 429

            await _clear_login_failures(user_id)
            assert redis_client.get(redis_key) is None
        finally:
            redis_client.delete(redis_key)


# ---------------------------------------------------------------------------
# 4. Real Celery Worker + Redis Broker & Result Backend Dispatch
# ---------------------------------------------------------------------------
class TestCeleryLiveWorkerAndBroker:
    """Verify actual non-eager Celery task enqueue and worker execution via Redis."""

    def test_celery_broker_connection_and_non_eager_enqueue(self, celery_live_app, broker_redis_client):
        """apply_async() in non-eager mode pushes serialized task message into Redis queue."""
        assert celery_live_app.conf.task_always_eager is False

        conn = celery_live_app.connection()
        try:
            conn.ensure_connection(max_retries=3, timeout=5)
        finally:
            conn.close()

        queue_name = f"integration_enqueue_{uuid.uuid4().hex[:8]}"
        broker_redis_client.delete(queue_name)

        try:
            async_result = celery_live_app.send_task(
                "app.workers.cleanup_tasks.purge_expired_files_task",
                kwargs={"retention_hours": 24},
                queue=queue_name,
            )
            assert async_result.id is not None
            assert broker_redis_client.llen(queue_name) == 1

            raw_msg = broker_redis_client.lindex(queue_name, 0)
            payload = json.loads(raw_msg)
            assert payload["headers"]["id"] == async_result.id
            assert payload["headers"]["task"] == "app.workers.cleanup_tasks.purge_expired_files_task"
        finally:
            broker_redis_client.delete(queue_name)

    def test_real_celery_worker_executes_task_end_to_end(self, celery_live_app, broker_redis_client):
        """
        Spin up a real solo-pool Celery worker connected to the live Redis broker &
        result backend, dispatch a task, and retrieve its result via AsyncResult.get().
        """
        from celery.contrib.testing.worker import start_worker

        queue_name = f"integration_worker_{uuid.uuid4().hex[:8]}"
        task_name = "tests.integration.live_echo_task"

        @celery_live_app.task(name=task_name)
        def _live_echo_task(payload: str) -> dict:
            return {"echo": payload, "non_eager": True}

        broker_redis_client.delete(queue_name)
        try:
            with start_worker(
                celery_live_app,
                pool="solo",
                queues=[queue_name],
                perform_ping_check=False,
                shutdown_timeout=10,
            ):
                async_res = _live_echo_task.apply_async(
                    args=["redis-worker-verified"],
                    queue=queue_name,
                )
                result = async_res.get(timeout=15)
                assert result == {"echo": "redis-worker-verified", "non_eager": True}
                assert async_res.state == "SUCCESS"
        finally:
            broker_redis_client.delete(queue_name)


# ---------------------------------------------------------------------------
# 5. Rate Limiter Live Redis Sliding Window
# ---------------------------------------------------------------------------
class TestRateLimiterLiveRedis:
    """Verify RateLimiter uses real Redis sorted sets and enforces thresholds."""

    @pytest.mark.asyncio
    async def test_rate_limiter_redis_sliding_window_enforced(self, redis_client):
        from app.security.rate_limiter import RateLimiter, _get_redis_client
        from fastapi import HTTPException

        client = await _get_redis_client()
        assert client is not None
        assert await client.ping() is True

        prefix = f"inttest_{uuid.uuid4().hex[:8]}"
        limiter = RateLimiter(requests_per_minute=2, prefix=prefix, window_seconds=30)
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/test",
            "headers": [],
            "client": ("10.10.10.42", 12345),
        }
        req = Request(scope)
        redis_key = f"rl:{prefix}:10.10.10.42"

        try:
            await limiter(req)
            await limiter(req)
            assert redis_client.zcard(redis_key) == 2

            with pytest.raises(HTTPException) as exc:
                await limiter(req)
            assert exc.value.status_code == 429
            assert exc.value.headers.get("Retry-After") == "30"
        finally:
            redis_client.delete(redis_key)


# ---------------------------------------------------------------------------
# 6. Celery Beat Distributed Leader Election & Failover
# ---------------------------------------------------------------------------
class TestCeleryBeatLeaderElection:
    """Verify multi-node HA Beat scheduler leader election & failover via Redis SETNX."""

    def test_leader_election_and_failover_via_redis(self, redis_client):
        """Node A acquires lock; Node B stays standby; when Node A closes, Node B takes over."""
        from app.workers.distributed_beat import BEAT_LOCK_KEY, DistributedRedisBeatScheduler
        from celery import Celery

        redis_client.delete(BEAT_LOCK_KEY)
        dummy_app = Celery("test_live_beat")
        with tempfile.TemporaryDirectory() as tmpdir:
            node_a = DistributedRedisBeatScheduler(
                app=dummy_app,
                schedule_filename=f"{tmpdir}/beat-a",
            )
            node_b = DistributedRedisBeatScheduler(
                app=dummy_app,
                schedule_filename=f"{tmpdir}/beat-b",
            )
            node_a._redis = redis.from_url(redis_url, decode_responses=True)
            node_b._redis = redis.from_url(redis_url, decode_responses=True)

            try:
                assert node_a.acquire_or_renew_leadership() is True
                assert node_a._is_leader is True
                assert redis_client.get(BEAT_LOCK_KEY) == node_a.node_id

                # Competing standby replica must NOT steal leadership
                assert node_b.acquire_or_renew_leadership() is False
                assert node_b._is_leader is False

                # Graceful handoff triggers automatic standby takeover
                node_a.close()
                assert redis_client.get(BEAT_LOCK_KEY) is None
                assert node_b.acquire_or_renew_leadership() is True
                assert node_b._is_leader is True
            finally:
                node_b.close()
                redis_client.delete(BEAT_LOCK_KEY)
