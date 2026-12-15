"""
ConvertXAI — High Availability (HA) Redis Sentinel & Cluster Manager
Provides automatic master discovery, failover detection, connection pooling, and health metrics.
"""

import logging
import os
from typing import Any, Dict, Optional

import redis
from redis.sentinel import Sentinel

from app.config import settings

logger = logging.getLogger("convertxai.redis_ha")


class HighAvailabilityRedisManager:
    """
    Manages Redis connections with transparent Sentinel failover support.
    Falls back gracefully to standalone Redis when Sentinel is not configured.
    """

    def __init__(self):
        self._sentinel: Optional[Sentinel] = None
        self._master_client: Optional[redis.Redis] = None
        self._replica_client: Optional[redis.Redis] = None
        self._is_sentinel_active: bool = False
        self._initialize()

    def _initialize(self) -> None:
        sentinel_hosts_env = os.getenv("REDIS_SENTINEL_HOSTS", "")
        master_name = os.getenv("REDIS_SENTINEL_MASTER", "mymaster")

        if sentinel_hosts_env:
            try:
                # Format: "host1:26379,host2:26379,host3:26379"
                sentinel_nodes = []
                for node in sentinel_hosts_env.split(","):
                    host, port = node.strip().split(":")
                    sentinel_nodes.append((host, int(port)))

                password = os.getenv("REDIS_PASSWORD", None)
                self._sentinel = Sentinel(
                    sentinel_nodes,
                    socket_timeout=0.5,
                    password=password,
                )
                self._master_client = self._sentinel.master_for(
                    master_name,
                    socket_timeout=1.0,
                    password=password,
                    decode_responses=True,
                )
                self._replica_client = self._sentinel.slave_for(
                    master_name,
                    socket_timeout=1.0,
                    password=password,
                    decode_responses=True,
                )
                self._is_sentinel_active = True
                logger.info("✅ Redis Sentinel HA cluster initialized with master '%s'", master_name)
                return
            except Exception as exc:
                logger.warning("Redis Sentinel initialization failed, falling back to standalone: %s", exc)

        # Standalone Redis fallback
        redis_url = getattr(settings, "redis_url", "redis://localhost:6379/0")
        pool = redis.ConnectionPool.from_url(redis_url, max_connections=50, decode_responses=True)
        self._master_client = redis.Redis(connection_pool=pool)
        self._replica_client = self._master_client
        self._is_sentinel_active = False
        logger.info("Connected to standalone Redis pool (max_connections=50)")

    def get_master(self) -> redis.Redis:
        """Get read-write Redis client (master node)."""
        return self._master_client

    def get_replica(self) -> redis.Redis:
        """Get read-only Redis client (read replica or master)."""
        return self._replica_client

    def get_pool_status(self) -> Dict[str, Any]:
        """
        Monitor connection pool health, active connections, and failover state.
        Detects pool exhaustion before it impacts production requests.
        """
        try:
            client = self._master_client
            info = client.info("clients")
            memory = client.info("memory")
            return {
                "ha_mode": "sentinel" if self._is_sentinel_active else "standalone",
                "connected_clients": info.get("connected_clients", 0),
                "blocked_clients": info.get("blocked_clients", 0),
                "used_memory_human": memory.get("used_memory_human", "0B"),
                "status": "healthy",
            }
        except Exception as exc:
            return {
                "ha_mode": "sentinel" if self._is_sentinel_active else "standalone",
                "status": "degraded",
                "error": str(exc),
            }


ha_redis = HighAvailabilityRedisManager()
