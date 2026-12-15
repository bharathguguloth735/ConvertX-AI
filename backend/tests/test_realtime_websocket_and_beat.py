"""
ConvertXAI — Tests for Real-Time WebSocket Progress & Distributed Celery Beat Scheduler
Verifies:
1. WebSocket live progress connection, token auth, snapshot emission, ping/pong, and cancel commands.
2. Distributed Beat Redis lock leader election, renewal, standby backoff, and graceful release.
"""

import uuid
from datetime import datetime, timezone

import pytest
from app.main import app
from app.models.core import JobStatus, ProcessingJob, SubscriptionPlan, User, UserRole
from app.security.auth import create_access_token, hash_password
from app.services.websocket_manager import publish_job_progress
from app.workers.distributed_beat import (
    BEAT_LOCK_KEY,
    STANDBY_SLEEP_INTERVAL,
    DistributedRedisBeatScheduler,
    get_beat_leader_status,
)
from starlette.testclient import TestClient


@pytest.fixture
def ws_test_user(sync_db):
    uid = uuid.uuid4().hex[:10]
    user = User(
        id=f"ws_usr_{uid}",
        email=f"ws_{uid}@example.com",
        username=f"ws_user_{uid}",
        hashed_password=hash_password("StrongPassword123!"),
        full_name="WebSocket Test User",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.PRO.value,
        is_active=True,
        conversions_used=0,
        ai_requests_used=0,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    sync_db.add(user)
    sync_db.commit()
    yield user


@pytest.fixture
def ws_test_job(sync_db, ws_test_user):
    job = ProcessingJob(
        id=f"job_{uuid.uuid4().hex[:12]}",
        user_id=ws_test_user.id,
        job_type="image.convert",
        status=JobStatus.PROCESSING.value,
        progress=35,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    sync_db.add(job)
    sync_db.commit()
    yield job


# ── 1. WebSocket Real-Time Progress Tests ────────────────────────────────────


class TestWebSocketJobProgress:
    """Verify WebSocket endpoint authentication, event dispatch, and lifecycle."""

    def test_websocket_rejects_unauthenticated_connection(self):
        """WebSocket connection with missing/invalid token is closed with policy violation."""
        client = TestClient(app)
        with pytest.raises(Exception):
            with client.websocket_connect("/api/jobs/ws/nonexistent_job?token=invalid_token"):
                pass

    def test_websocket_connects_and_receives_initial_snapshot(self, ws_test_user, ws_test_job):
        """WebSocket authenticates and receives immediate progress snapshot for active job."""
        client = TestClient(app)
        token = create_access_token({"sub": ws_test_user.id, "email": ws_test_user.email, "role": ws_test_user.role})

        with client.websocket_connect(f"/api/jobs/ws/{ws_test_job.id}?token={token}") as websocket:
            data = websocket.receive_json()
            assert data["id"] == ws_test_job.id
            assert data["progress"] == 35
            assert data["status"] == JobStatus.PROCESSING.value
            assert data["done"] is False

    def test_websocket_responds_to_client_ping(self, ws_test_user, ws_test_job):
        """WebSocket responds to client ping action with pong heartbeat."""
        client = TestClient(app)
        token = create_access_token({"sub": ws_test_user.id, "email": ws_test_user.email, "role": ws_test_user.role})

        with client.websocket_connect(f"/api/jobs/ws/{ws_test_job.id}?token={token}") as websocket:
            # Drain initial snapshot
            websocket.receive_json()

            # Send ping
            websocket.send_json({"action": "ping"})
            response = websocket.receive_json()
            assert response["action"] == "pong"
            assert response["job_id"] == ws_test_job.id

    def test_websocket_completed_job_closes_gracefully(self, sync_db, ws_test_user):
        """Connecting to an already completed job receives terminal payload and closes."""
        job = ProcessingJob(
            id=f"job_done_{uuid.uuid4().hex[:10]}",
            user_id=ws_test_user.id,
            job_type="pdf.compress",
            status=JobStatus.COMPLETED.value,
            progress=100,
            output_file_id="out_file_123",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        sync_db.add(job)
        sync_db.commit()

        client = TestClient(app)
        token = create_access_token({"sub": ws_test_user.id, "email": ws_test_user.email, "role": ws_test_user.role})

        with client.websocket_connect(f"/api/jobs/ws/{job.id}?token={token}") as websocket:
            data = websocket.receive_json()
            assert data["status"] == JobStatus.COMPLETED.value
            assert data["progress"] == 100
            assert data["done"] is True
            assert data["output_file_id"] == "out_file_123"

    def test_publish_job_progress_helper_callable(self):
        """publish_job_progress helper executes without throwing errors."""
        publish_job_progress(
            job_id="test_job_123",
            status="processing",
            progress=65,
            output_file_id=None,
            error_message=None,
        )


# ── 2. Distributed Celery Beat Scheduler Tests ───────────────────────────────


class TestDistributedBeatScheduler:
    """Verify multi-replica Beat leader election, lock renewal, and standby backoff."""

    def test_leader_election_and_renewal_in_standalone_or_redis(self, tmp_path):
        """Beat scheduler correctly acquires leadership and ticks."""
        from celery import Celery

        dummy_app = Celery("test_beat")
        sched_file = str(tmp_path / "beat_test_1")
        scheduler = DistributedRedisBeatScheduler(app=dummy_app, schedule_filename=sched_file)

        # First acquisition
        is_leader = scheduler.acquire_or_renew_leadership()
        assert is_leader is True
        assert scheduler._is_leader is True

        # Second acquisition (renewal)
        renewed = scheduler.acquire_or_renew_leadership()
        assert renewed is True

        # Close releases leadership
        scheduler.close()
        assert scheduler._is_leader is False

    def test_standby_replica_waits_when_lock_held_by_another_node(self, tmp_path):
        """Simulate two Beat replicas: node 1 acquires lock, node 2 stays in standby."""
        from celery import Celery

        dummy_app = Celery("test_beat")

        sched_file1 = str(tmp_path / "beat_test_2a")
        sched_file2 = str(tmp_path / "beat_test_2b")
        scheduler1 = DistributedRedisBeatScheduler(app=dummy_app, schedule_filename=sched_file1)
        scheduler2 = DistributedRedisBeatScheduler(app=dummy_app, schedule_filename=sched_file2)

        if scheduler1._redis:
            # When Redis is available, test mutual exclusion
            try:
                # Force scheduler1 to acquire
                scheduler1._redis.delete(BEAT_LOCK_KEY)
                acquired1 = scheduler1.acquire_or_renew_leadership()
                assert acquired1 is True

                # Scheduler 2 attempts to acquire while scheduler1 holds lock
                acquired2 = scheduler2.acquire_or_renew_leadership()
                assert acquired2 is False
                assert scheduler2._is_leader is False

                # Scheduler 2 tick should return standby sleep interval
                interval = scheduler2.tick()
                assert interval == STANDBY_SLEEP_INTERVAL
            finally:
                scheduler1.close()
                scheduler2.close()
        else:
            # In mock/offline environment, ensure standalone graceful fallback
            assert scheduler1.acquire_or_renew_leadership() is True
            scheduler1.close()

    def test_beat_status_reporter(self):
        """get_beat_leader_status returns valid status schema."""
        status = get_beat_leader_status()
        assert "ha_enabled" in status
        assert "has_active_leader" in status
        assert "status" in status
