"""
ConvertXAI — Celery Dead Letter Queue (DLQ) Engine
Captures, persists, inspects, and re-dispatches tasks that fail permanently
after exhausting maximum retry thresholds.
"""

import json
import logging
import traceback
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from celery import Task

from app.workers.celery_app import celery_app

logger = logging.getLogger("convertxai.workers.dead_letter")

# Redis key prefix for DLQ items
DLQ_REDIS_KEY = "convertxai:dlq:tasks"


class DeadLetterRecord:
    """Structured representation of a permanently failed task."""

    def __init__(
        self,
        dlq_id: str,
        task_id: str,
        task_name: str,
        args: list,
        kwargs: dict,
        exception_type: str,
        exception_message: str,
        traceback_str: str,
        retry_count: int,
        timestamp_utc: str,
        status: str = "FAILED",
    ):
        self.dlq_id = dlq_id
        self.task_id = task_id
        self.task_name = task_name
        self.args = args
        self.kwargs = kwargs
        self.exception_type = exception_type
        self.exception_message = exception_message
        self.traceback_str = traceback_str
        self.retry_count = retry_count
        self.timestamp_utc = timestamp_utc
        self.status = status

    def to_dict(self) -> Dict[str, Any]:
        return {
            "dlq_id": self.dlq_id,
            "task_id": self.task_id,
            "task_name": self.task_name,
            "args": self.args,
            "kwargs": self.kwargs,
            "exception_type": self.exception_type,
            "exception_message": self.exception_message,
            "traceback_str": self.traceback_str,
            "retry_count": self.retry_count,
            "timestamp_utc": self.timestamp_utc,
            "status": self.status,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "DeadLetterRecord":
        return cls(**data)


class DeadLetterStore:
    """
    Storage manager for Dead Letter Queue entries.
    Provides Redis persistence with in-memory fallback for local execution and unit tests.
    """

    _in_memory_records: Dict[str, DeadLetterRecord] = {}

    @classmethod
    def _get_redis_client(cls):
        try:
            import redis

            from app.config import settings

            return redis.Redis.from_url(settings.redis_url, socket_timeout=1.0)
        except Exception:
            return None

    @classmethod
    def capture(
        cls,
        task_id: str,
        task_name: str,
        args: list,
        kwargs: dict,
        exc: Exception,
        traceback_str: Optional[str] = None,
        retry_count: int = 0,
    ) -> DeadLetterRecord:
        """Saves a permanently failed task context to the Dead Letter Queue."""
        dlq_id = f"dlq_{uuid.uuid4().hex[:12]}"
        timestamp = datetime.now(timezone.utc).isoformat()
        tb = traceback_str or traceback.format_exc()

        record = DeadLetterRecord(
            dlq_id=dlq_id,
            task_id=task_id,
            task_name=task_name,
            args=list(args) if args else [],
            kwargs=dict(kwargs) if kwargs else {},
            exception_type=type(exc).__name__,
            exception_message=str(exc),
            traceback_str=tb,
            retry_count=retry_count,
            timestamp_utc=timestamp,
            status="FAILED",
        )

        # Store in-memory
        cls._in_memory_records[dlq_id] = record

        # Try persisting to Redis
        r = cls._get_redis_client()
        if r:
            try:
                r.hset(DLQ_REDIS_KEY, dlq_id, json.dumps(record.to_dict()))
            except Exception as e:
                logger.warning("Failed to persist DLQ record to Redis: %s", e)

        logger.error(
            "☠️ Task '%s' (ID: %s) permanently failed after %d retries. Captured in DLQ (DLQ-ID: %s)",
            task_name,
            task_id,
            retry_count,
            dlq_id,
        )
        return record

    @classmethod
    def list_records(cls, limit: int = 50) -> List[DeadLetterRecord]:
        """Lists captured dead letter tasks."""
        r = cls._get_redis_client()
        if r:
            try:
                raw_items = r.hgetall(DLQ_REDIS_KEY)
                records = []
                for raw in raw_items.values():
                    data = json.loads(raw.decode("utf-8"))
                    records.append(DeadLetterRecord.from_dict(data))
                records.sort(key=lambda x: x.timestamp_utc, reverse=True)
                return records[:limit]
            except Exception as e:
                logger.warning("Failed to fetch DLQ records from Redis: %s", e)

        records = list(cls._in_memory_records.values())
        records.sort(key=lambda x: x.timestamp_utc, reverse=True)
        return records[:limit]

    @classmethod
    def get_record(cls, dlq_id: str) -> Optional[DeadLetterRecord]:
        """Retrieves a single dead letter record by DLQ ID."""
        if dlq_id in cls._in_memory_records:
            return cls._in_memory_records[dlq_id]

        r = cls._get_redis_client()
        if r:
            try:
                raw = r.hget(DLQ_REDIS_KEY, dlq_id)
                if raw:
                    data = json.loads(raw.decode("utf-8"))
                    return DeadLetterRecord.from_dict(data)
            except Exception:
                pass
        return None

    @classmethod
    def replay(cls, dlq_id: str) -> Optional[str]:
        """
        Replays a dead letter task by re-dispatching it through Celery.
        Returns the new Celery task_id if replayed, or None.
        """
        record = cls.get_record(dlq_id)
        if not record:
            logger.warning("DLQ record '%s' not found for replay.", dlq_id)
            return None

        logger.info("🔁 Replaying task '%s' from DLQ (DLQ-ID: %s)...", record.task_name, dlq_id)
        try:
            # Re-enqueue using Celery send_task
            result = celery_app.send_task(
                record.task_name,
                args=record.args,
                kwargs=record.kwargs,
            )
            record.status = "REPLAYED"
            if dlq_id in cls._in_memory_records:
                cls._in_memory_records[dlq_id].status = "REPLAYED"
            r = cls._get_redis_client()
            if r:
                try:
                    r.hset(DLQ_REDIS_KEY, dlq_id, json.dumps(record.to_dict()))
                except Exception:
                    pass
            return result.id
        except Exception as e:
            logger.error("Failed to re-dispatch DLQ task '%s': %s", dlq_id, e)
            return None

    @classmethod
    def purge(cls, dlq_id: str) -> bool:
        """Deletes a dead letter task from storage."""
        if dlq_id in cls._in_memory_records:
            del cls._in_memory_records[dlq_id]

        r = cls._get_redis_client()
        if r:
            try:
                r.hdel(DLQ_REDIS_KEY, dlq_id)
            except Exception:
                pass
        return True

    @classmethod
    def clear(cls) -> None:
        """Clears all dead letter records."""
        cls._in_memory_records.clear()
        r = cls._get_redis_client()
        if r:
            try:
                r.delete(DLQ_REDIS_KEY)
            except Exception:
                pass


class DeadLetterTask(Task):
    """
    Base Celery task class that automatically captures fatal failures into the Dead Letter Queue.
    """

    abstract = True

    def on_failure(self, exc, task_id, args, kwargs, einfo):
        """Called by Celery when the task fails."""
        tb_str = str(einfo) if einfo else traceback.format_exc()
        retry_count = getattr(self.request, "retries", 0)
        DeadLetterStore.capture(
            task_id=task_id,
            task_name=self.name,
            args=args,
            kwargs=kwargs,
            exc=exc,
            traceback_str=tb_str,
            retry_count=retry_count,
        )
        super().on_failure(exc, task_id, args, kwargs, einfo)


# ─── Celery DLQ Operational Tasks ─────────────────────────────────────────────


@celery_app.task(name="app.workers.dead_letter.route_to_dead_letter")
def route_to_dead_letter(
    task_id: str,
    task_name: str,
    args: list,
    kwargs: dict,
    exception_type: str,
    exception_message: str,
    traceback_str: str,
    retry_count: int = 0,
) -> Dict[str, Any]:
    """Explicit task to route payloads to the Dead Letter Queue."""
    record = DeadLetterStore.capture(
        task_id=task_id,
        task_name=task_name,
        args=args,
        kwargs=kwargs,
        exc=Exception(f"{exception_type}: {exception_message}"),
        traceback_str=traceback_str,
        retry_count=retry_count,
    )
    return record.to_dict()


@celery_app.task(name="app.workers.dead_letter.replay_task")
def replay_task(dlq_id: str) -> Optional[str]:
    """Worker task to replay a failed task from the DLQ."""
    return DeadLetterStore.replay(dlq_id)
