"""
ConvertXAI — Distributed Celery Beat Scheduler
Implements HA (High Availability) leader election across multi-replica Celery Beat deployments
using distributed Redis locks with automatic heartbeat renewal and graceful failover.
"""

import logging
import os
import socket
import uuid
from typing import Any, Dict

from celery.beat import PersistentScheduler

from app.config import settings

logger = logging.getLogger("convertxai.celery.beat")

BEAT_LOCK_KEY = "convertxai:celery:beat:leader_lock"
DEFAULT_LOCK_TIMEOUT = 30  # seconds
STANDBY_SLEEP_INTERVAL = 5.0  # seconds


class DistributedRedisBeatScheduler(PersistentScheduler):
    """
    HA Distributed Beat Scheduler.
    Only the elected leader replica executes schedules and dispatches tasks.
    Standby replicas remain idle in hot-standby, periodically checking leader heartbeat.
    If the leader pod terminates or crashes, a standby replica seamlessly takes over leadership.
    """

    def __init__(self, *args, **kwargs):
        if not kwargs.get("schedule_filename"):
            kwargs["schedule_filename"] = "celerybeat-schedule"
        super().__init__(*args, **kwargs)
        self.node_id = f"{socket.gethostname()}_{os.getpid()}_{uuid.uuid4().hex[:6]}"
        self._is_leader = False
        self._redis = None
        self._lock_timeout = DEFAULT_LOCK_TIMEOUT
        self._init_redis()

    def _init_redis(self):
        try:
            import redis

            self._redis = redis.from_url(
                settings.redis_url,
                socket_timeout=1.0,
                socket_connect_timeout=1.0,
                decode_responses=True,
            )
            self._redis.ping()
        except Exception as e:
            logger.warning(
                f"[BEAT HA] Redis unreachable for distributed lock ({e}). "
                "Running in standalone mode (safe for dev/single-node)."
            )
            self._redis = None

    def acquire_or_renew_leadership(self) -> bool:
        """
        Attempt to acquire or renew leadership using atomic Redis lock.
        Returns True if this node is the active leader, False if standby.
        """
        if not self._redis:
            # Standalone dev or test mode — always leader
            self._is_leader = True
            return True

        try:
            # 1. Try to acquire if no leader exists
            acquired = self._redis.set(
                BEAT_LOCK_KEY,
                self.node_id,
                nx=True,
                ex=self._lock_timeout,
            )
            if acquired:
                if not self._is_leader:
                    logger.info(f"🏆 [BEAT HA] Node {self.node_id} elected as LEADER. Activating periodic dispatch.")
                self._is_leader = True
                return True

            # 2. If already leader, renew lock expiry
            current_leader = self._redis.get(BEAT_LOCK_KEY)
            if current_leader == self.node_id:
                self._redis.expire(BEAT_LOCK_KEY, self._lock_timeout)
                self._is_leader = True
                return True

            # 3. Otherwise, another replica holds the lock
            if self._is_leader:
                logger.warning(
                    f"⚠️ [BEAT HA] Node {self.node_id} lost leadership to {current_leader}. Entering STANDBY."
                )
            self._is_leader = False
            return False
        except Exception as e:
            logger.error(f"[BEAT HA] Error checking leader lock: {e}")
            # If Redis errors, maintain previous leadership state for resilience
            return self._is_leader

    def release_leadership(self) -> None:
        """Gracefully release leadership on shutdown if held by this node."""
        if self._redis and self._is_leader:
            try:
                # Lua script ensures we only delete if the lock still belongs to this node
                release_script = """
                if redis.call("get", KEYS[1]) == ARGV[1] then
                    return redis.call("del", KEYS[1])
                else
                    return 0
                end
                """
                self._redis.eval(release_script, 1, BEAT_LOCK_KEY, self.node_id)
                logger.info(f"[BEAT HA] Node {self.node_id} released leader lock gracefully.")
            except Exception as e:
                logger.warning(f"[BEAT HA] Failed to release leader lock cleanly: {e}")
        self._is_leader = False

    def tick(self) -> float:
        """
        Beat loop tick hook.
        If leader: runs PersistentScheduler.tick() to dispatch scheduled tasks.
        If standby: sleeps for STANDBY_SLEEP_INTERVAL without firing tasks.
        """
        is_leader = self.acquire_or_renew_leadership()
        if is_leader:
            return super().tick()
        else:
            # Standby mode — sleep and check back
            return STANDBY_SLEEP_INTERVAL

    def close(self):
        """Clean shutdown hook."""
        self.release_leadership()
        super().close()


def get_beat_leader_status() -> Dict[str, Any]:
    """Inspect current Celery Beat HA leader status across the cluster."""
    try:
        import redis

        r = redis.from_url(settings.redis_url, socket_timeout=0.5, decode_responses=True)
        current_leader = r.get(BEAT_LOCK_KEY)
        ttl = r.ttl(BEAT_LOCK_KEY)
        return {
            "ha_enabled": True,
            "has_active_leader": bool(current_leader),
            "leader_node_id": current_leader,
            "lock_ttl_seconds": max(0, ttl) if ttl else 0,
            "status": "healthy" if current_leader else "elections_in_progress",
        }
    except Exception as e:
        return {
            "ha_enabled": False,
            "has_active_leader": False,
            "error": str(e),
            "status": "standalone_or_redis_offline",
        }
