"""
ConvertXAI — CloudEvents v1.0 Event Bus (Redis Pub/Sub + In-Process Fallback)
Decouples API routers, Celery background workers, WebSocket broadcasters,
webhook dispatchers, and audit/telemetry handlers via standardized domain events.
"""

from __future__ import annotations

import asyncio
import fnmatch
import inspect
import logging
import time
import uuid
from collections import OrderedDict, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Dict, List, Optional

from pydantic import BaseModel, Field

from app.config import settings

logger = logging.getLogger("convertxai.event_bus")

HandlerFn = Callable[["CloudEvent"], Any]


class EventTypes:
    """Canonical CloudEvents v1.0 domain event type identifiers."""

    JOB_PROGRESS = "ai.convertx.job.progress"
    JOB_COMPLETED = "ai.convertx.job.completed"
    JOB_FAILED = "ai.convertx.job.failed"
    JOB_CANCELLED = "ai.convertx.job.cancelled"
    BATCH_COMPLETED = "ai.convertx.batch.completed"
    BATCH_FAILED = "ai.convertx.batch.failed"
    AUTH_USER_REGISTERED = "ai.convertx.auth.user.registered"
    PAYMENT_VERIFIED = "ai.convertx.payment.verified"
    SECURITY_ALERT = "ai.convertx.security.alert"


class CloudEvent(BaseModel):
    """
    CNCF CloudEvents v1.0 structured JSON envelope.
    https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md
    """

    specversion: str = Field(default="1.0")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    source: str
    type: str
    datacontenttype: str = Field(default="application/json")
    time: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    subject: Optional[str] = None
    correlation_id: Optional[str] = None
    traceparent: Optional[str] = None
    data: Dict[str, Any] = Field(default_factory=dict)

    def to_json(self) -> str:
        """Serialize envelope using compact JSON without dropping empty fields needed by consumers."""
        return self.model_dump_json(exclude_none=True)

    @classmethod
    def from_json(cls, raw: str | bytes) -> "CloudEvent":
        """Deserialize a CloudEvent from JSON string or bytes."""
        if isinstance(raw, bytes):
            raw = raw.decode("utf-8")
        return cls.model_validate_json(raw)

    def to_headers(self) -> Dict[str, str]:
        """Produce CloudEvents HTTP binary/structured transport headers."""
        headers = {
            "ce-specversion": self.specversion,
            "ce-id": self.id,
            "ce-source": self.source,
            "ce-type": self.type,
            "ce-time": self.time,
            "Content-Type": "application/cloudevents+json; charset=utf-8",
        }
        if self.subject:
            headers["ce-subject"] = self.subject
        if self.correlation_id:
            headers["ce-correlationid"] = self.correlation_id
        return headers


@dataclass
class _Subscription:
    """Internal representation of an event pattern subscription."""

    pattern: str
    handler: HandlerFn
    name: str
    scope: str = "all"  # "all" = producer + remote Redis listeners, "local" = originating process only


class EventBus:
    """
    Hybrid Redis Pub/Sub + Async/Sync In-Process CloudEvents Event Bus.

    - Multi-pod fan-out: publishes events on `convertxai:events:<type>` channels
      and consumes remote events via a background `PSUBSCRIBE convertxai:events:*` task.
    - Single-pod / test fallback: invokes matching local handlers transparently
      even when Redis is offline or disabled.
    - Deduplication: keeps a bounded ring of recent event IDs so a publisher's own
      Redis echo does not double-trigger `"all"` handlers in the same process.
    """

    MAX_SEEN_IDS = 2048

    def __init__(self, channel_prefix: str = "convertxai:events") -> None:
        self.channel_prefix = channel_prefix
        self._subscriptions: List[_Subscription] = []
        self._seen_ids: OrderedDict[str, float] = OrderedDict()
        self._listener_task: Optional[asyncio.Task[Any]] = None
        self._stop_event: Optional[asyncio.Event] = None
        self._redis_listener_active: bool = False
        self._stats: Dict[str, Any] = {
            "published_total": 0,
            "redis_published_total": 0,
            "dispatched_total": 0,
            "failed_total": 0,
            "by_type": defaultdict(int),
        }

    def subscribe(
        self,
        pattern: str,
        handler: HandlerFn,
        *,
        name: Optional[str] = None,
        scope: str = "all",
    ) -> None:
        """
        Register an async or sync handler for CloudEvent types matching `pattern` (glob).
        `scope="local"` runs only on the originating call (e.g., enqueuing one Celery task),
        avoiding duplicate task triggers across N replicas subscribed to Redis Pub/Sub.
        """
        if scope not in ("all", "local"):
            raise ValueError(f"Unsupported subscription scope: {scope!r}")
        for sub in self._subscriptions:
            if sub.pattern == pattern and sub.handler == handler:
                return
        self._subscriptions.append(
            _Subscription(
                pattern=pattern,
                handler=handler,
                name=name or getattr(handler, "__name__", repr(handler)),
                scope=scope,
            )
        )

    def unsubscribe(self, pattern: str, handler: HandlerFn) -> bool:
        """Remove a specific pattern/handler subscription."""
        before = len(self._subscriptions)
        self._subscriptions = [
            sub for sub in self._subscriptions if not (sub.pattern == pattern and sub.handler == handler)
        ]
        return len(self._subscriptions) < before

    def clear_subscribers(self) -> None:
        """Remove all registered handlers (primarily for deterministic test isolation)."""
        self._subscriptions.clear()
        self._seen_ids.clear()

    def _matching_subscribers(self, event_type: str, *, origin: str) -> List[_Subscription]:
        matched: List[_Subscription] = []
        for sub in self._subscriptions:
            if origin == "remote" and sub.scope == "local":
                continue
            if fnmatch.fnmatchcase(event_type, sub.pattern):
                matched.append(sub)
        return matched

    def _mark_seen(self, event_id: str) -> bool:
        """
        Record event ID and return True if it was NOT already seen.
        Prevents double execution when an API node receives its own Redis Pub/Sub echo.
        """
        if event_id in self._seen_ids:
            return False
        self._seen_ids[event_id] = time.time()
        while len(self._seen_ids) > self.MAX_SEEN_IDS:
            self._seen_ids.popitem(last=False)
        return True

    def _record_publish_metrics(self, event_type: str) -> None:
        self._stats["published_total"] += 1
        self._stats["by_type"][event_type] += 1

    def _channel_for(self, event_type: str) -> str:
        return f"{self.channel_prefix}:{event_type}"

    async def _publish_redis_async(self, event: CloudEvent) -> bool:
        client = None
        try:
            import redis.asyncio as aioredis

            client = aioredis.from_url(
                settings.redis_url,
                socket_timeout=0.5,
                socket_connect_timeout=0.5,
            )
            await client.publish(self._channel_for(event.type), event.to_json())
            self._stats["redis_published_total"] += 1
            return True
        except Exception:
            return False
        finally:
            if client is not None:
                try:
                    await client.aclose()
                except Exception:
                    pass

    def _publish_redis_sync(self, event: CloudEvent) -> bool:
        client = None
        try:
            import redis

            client = redis.from_url(
                settings.redis_url,
                socket_timeout=0.5,
                socket_connect_timeout=0.5,
            )
            client.publish(self._channel_for(event.type), event.to_json())
            self._stats["redis_published_total"] += 1
            return True
        except Exception:
            return False
        finally:
            if client is not None:
                try:
                    client.close()
                except Exception:
                    pass

    async def _dispatch_async(self, event: CloudEvent, *, origin: str) -> int:
        if origin == "remote" and event.id in self._seen_ids:
            return 0
        self._mark_seen(event.id)
        subscribers = self._matching_subscribers(event.type, origin=origin)
        if not subscribers:
            return 0

        dispatched = 0
        for sub in subscribers:
            try:
                res = sub.handler(event)
                if inspect.isawaitable(res):
                    await res
                self._stats["dispatched_total"] += 1
                dispatched += 1
            except Exception as exc:
                self._stats["failed_total"] += 1
                logger.warning(
                    "Event subscriber '%s' failed for %s (%s): %s",
                    sub.name,
                    event.type,
                    event.id,
                    exc,
                )
        return dispatched

    def _dispatch_sync(self, event: CloudEvent) -> int:
        self._mark_seen(event.id)
        subscribers = self._matching_subscribers(event.type, origin="local")
        if not subscribers:
            return 0

        dispatched = 0
        try:
            running_loop: Optional[asyncio.AbstractEventLoop] = asyncio.get_running_loop()
        except RuntimeError:
            running_loop = None

        for sub in subscribers:
            try:
                if inspect.iscoroutinefunction(sub.handler):
                    if running_loop and running_loop.is_running():
                        running_loop.create_task(self._invoke_coro_safe(sub, event))
                        self._stats["dispatched_total"] += 1
                        dispatched += 1
                else:
                    res = sub.handler(event)
                    if inspect.isawaitable(res):
                        if running_loop and running_loop.is_running():
                            running_loop.create_task(self._await_safe(sub, event, res))
                            self._stats["dispatched_total"] += 1
                            dispatched += 1
                        elif asyncio.iscoroutine(res):
                            res.close()
                    else:
                        self._stats["dispatched_total"] += 1
                        dispatched += 1
            except Exception as exc:
                self._stats["failed_total"] += 1
                logger.warning(
                    "Sync event subscriber '%s' failed for %s (%s): %s",
                    sub.name,
                    event.type,
                    event.id,
                    exc,
                )
        return dispatched

    async def _invoke_coro_safe(self, sub: _Subscription, event: CloudEvent) -> None:
        try:
            await sub.handler(event)
        except Exception as exc:
            self._stats["failed_total"] += 1
            logger.warning("Async task subscriber '%s' failed: %s", sub.name, exc)

    async def _await_safe(self, sub: _Subscription, event: CloudEvent, awaitable: Awaitable[Any]) -> None:
        try:
            await awaitable
        except Exception as exc:
            self._stats["failed_total"] += 1
            logger.warning("Async awaitable subscriber '%s' failed: %s", sub.name, exc)

    async def publish(self, event: CloudEvent) -> bool:
        """
        Publish a CloudEvent from async FastAPI code:
        1. Attempts Redis Pub/Sub broadcast to peer pods.
        2. Dispatches locally (deduplicated via `event.id` if echoed back from Redis).
        """
        self._record_publish_metrics(event.type)
        redis_ok = await self._publish_redis_async(event)
        await self._dispatch_async(event, origin="local")
        return redis_ok

    def publish_sync(self, event: CloudEvent) -> bool:
        """
        Publish a CloudEvent from synchronous Celery workers or sync helpers:
        1. Publishes JSON envelope to Redis Pub/Sub channel for API pods / listeners.
        2. Runs local matching sync handlers and schedules async handlers if a loop runs.
        """
        self._record_publish_metrics(event.type)
        redis_ok = self._publish_redis_sync(event)
        self._dispatch_sync(event)
        return redis_ok

    async def _redis_subscriber_loop(self) -> None:
        """Background listener forwarding cross-process Redis Pub/Sub CloudEvents."""
        assert self._stop_event is not None
        while not self._stop_event.is_set():
            client = None
            pubsub = None
            try:
                import redis.asyncio as aioredis

                client = aioredis.from_url(
                    settings.redis_url,
                    socket_connect_timeout=1.5,
                )
                pubsub = client.pubsub(ignore_subscribe_messages=True)
                await pubsub.psubscribe(f"{self.channel_prefix}:*")
                self._redis_listener_active = True
                logger.info("CloudEvents Redis Pub/Sub listener active (%s:*)", self.channel_prefix)

                while not self._stop_event.is_set():
                    message = await pubsub.get_message(timeout=1.0)
                    if message and message.get("type") == "pmessage":
                        raw = message.get("data")
                        if raw:
                            try:
                                event = CloudEvent.from_json(raw)
                                await self._dispatch_async(event, origin="remote")
                            except Exception as parse_err:
                                self._stats["failed_total"] += 1
                                logger.warning("Malformed CloudEvent on Redis Pub/Sub: %s", parse_err)
            except asyncio.CancelledError:
                break
            except Exception as err:
                self._redis_listener_active = False
                logger.debug("Redis EventBus listener unavailable (in-process fallback active): %s", err)
                try:
                    await asyncio.wait_for(self._stop_event.wait(), timeout=5.0)
                except TimeoutError:
                    pass
            finally:
                self._redis_listener_active = False
                if pubsub is not None:
                    try:
                        await pubsub.aclose()
                    except Exception:
                        pass
                if client is not None:
                    try:
                        await client.aclose()
                    except Exception:
                        pass

    async def start(self) -> None:
        """Start the background Redis Pub/Sub subscriber loop (idempotent)."""
        if self._listener_task and not self._listener_task.done():
            return
        self._stop_event = asyncio.Event()
        self._listener_task = asyncio.create_task(self._redis_subscriber_loop())

    async def stop(self) -> None:
        """Gracefully stop the Redis Pub/Sub subscriber loop."""
        if self._stop_event is not None:
            self._stop_event.set()
        if self._listener_task is not None:
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass
            self._listener_task = None
        self._redis_listener_active = False

    def get_stats(self) -> Dict[str, Any]:
        """Return runtime metrics and active subscriptions for health/observability."""
        return {
            "channel_prefix": self.channel_prefix,
            "redis_listener_active": self._redis_listener_active,
            "subscriber_count": len(self._subscriptions),
            "subscribers": [{"pattern": s.pattern, "name": s.name, "scope": s.scope} for s in self._subscriptions],
            "published_total": self._stats["published_total"],
            "redis_published_total": self._stats["redis_published_total"],
            "dispatched_total": self._stats["dispatched_total"],
            "failed_total": self._stats["failed_total"],
            "by_type": dict(self._stats["by_type"]),
        }


# Shared platform singleton
event_bus = EventBus()
