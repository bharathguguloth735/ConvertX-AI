"""
ConvertXAI — Real-Time WebSocket Progress Manager
Provides live, zero-latency bidirectional progress streaming for background conversion jobs.
Includes Redis Pub/Sub integration with in-memory fallback for local/test environments.
"""

import asyncio
import logging
from collections import defaultdict
from typing import Any, Dict, List, Optional, Set

from fastapi import WebSocket, WebSocketDisconnect

logger = logging.getLogger("convertxai.websocket")


class JobProgressManager:
    """
    Manages active WebSocket connections subscribed to background job progress updates.
    Supports multi-subscriber broadcasting and Redis Pub/Sub pub-channel forwarding.
    """

    def __init__(self):
        # job_id -> set of active WebSockets
        self._connections: Dict[str, Set[WebSocket]] = defaultdict(set)
        # websocket -> job_id
        self._socket_to_job: Dict[WebSocket, str] = {}
        # websocket -> user_id
        self._socket_to_user: Dict[WebSocket, str] = {}
        # user_id -> set of active user notification WebSockets
        self._user_connections: Dict[str, Set[WebSocket]] = defaultdict(set)
        self._notif_socket_to_user: Dict[WebSocket, str] = {}
        # Bounded per-user recent push notifications
        self._user_notifications: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        self._lock = asyncio.Lock()
        self._redis_client = None
        self._pubsub_task: Optional[asyncio.Task] = None

    async def connect(self, websocket: WebSocket, job_id: str, user_id: str) -> None:
        """Register and accept an incoming client WebSocket connection."""
        await websocket.accept()
        async with self._lock:
            self._connections[job_id].add(websocket)
            self._socket_to_job[websocket] = job_id
            self._socket_to_user[websocket] = user_id
        logger.debug(f"[WS] Client connected to job {job_id} (user={user_id}, total={len(self._connections[job_id])})")

    async def disconnect(self, websocket: WebSocket, job_id: Optional[str] = None) -> None:
        """Unregister a disconnected WebSocket connection."""
        async with self._lock:
            jid = job_id or self._socket_to_job.get(websocket)
            if jid and jid in self._connections:
                self._connections[jid].discard(websocket)
                if not self._connections[jid]:
                    del self._connections[jid]
            self._socket_to_job.pop(websocket, None)
            self._socket_to_user.pop(websocket, None)
        logger.debug(f"[WS] Client disconnected from job {jid}")

    async def broadcast_to_job(self, job_id: str, data: Dict[str, Any]) -> None:
        """
        Broadcast a JSON payload directly to all connected WebSockets for a given job.
        Dead connections are automatically pruned.
        """
        async with self._lock:
            sockets = list(self._connections.get(job_id, []))

        if not sockets:
            return

        dead_sockets = []
        for ws in sockets:
            try:
                await ws.send_json(data)
            except (WebSocketDisconnect, ConnectionResetError, RuntimeError):
                dead_sockets.append(ws)
            except Exception as err:
                logger.warning(f"[WS] Error sending update to socket on job {job_id}: {err}")
                dead_sockets.append(ws)

        if dead_sockets:
            async with self._lock:
                for ws in dead_sockets:
                    self._connections[job_id].discard(ws)
                    self._socket_to_job.pop(ws, None)
                    self._socket_to_user.pop(ws, None)
                if job_id in self._connections and not self._connections[job_id]:
                    del self._connections[job_id]

    def get_connection_count(self, job_id: Optional[str] = None) -> int:
        """Return number of active connections for a specific job or globally."""
        if job_id:
            return len(self._connections.get(job_id, []))
        return sum(len(s) for s in self._connections.values())

    async def connect_user(self, websocket: WebSocket, user_id: str, *, accept: bool = True) -> None:
        """Register a user-wide notification WebSocket connection."""
        if accept:
            await websocket.accept()
        async with self._lock:
            self._user_connections[user_id].add(websocket)
            self._notif_socket_to_user[websocket] = user_id
            recent = list(self._user_notifications.get(user_id, [])[:20])
        try:
            from app.services.notification_service import fetch_user_notifications

            db_items = await fetch_user_notifications(None, user_id, limit=25)
            if db_items:
                recent = db_items
        except Exception:
            pass
        try:
            await websocket.send_json({"type": "notifications_init", "items": recent})
        except Exception:
            pass

    async def disconnect_user(self, websocket: WebSocket, user_id: Optional[str] = None) -> None:
        """Unregister a user notification WebSocket connection."""
        async with self._lock:
            uid = user_id or self._notif_socket_to_user.pop(websocket, None)
            self._notif_socket_to_user.pop(websocket, None)
            if uid and uid in self._user_connections:
                self._user_connections[uid].discard(websocket)
                if not self._user_connections[uid]:
                    del self._user_connections[uid]

    async def notify_user(self, user_id: str, notification: Dict[str, Any]) -> None:
        """Store and push a notification frame to all active sockets for `user_id`."""
        if not user_id:
            return
        async with self._lock:
            history = self._user_notifications[user_id]
            notif_id = notification.get("id")
            if not notif_id or not any(n.get("id") == notif_id for n in history):
                history.insert(0, notification)
                if len(history) > 50:
                    del history[50:]
            sockets = list(self._user_connections.get(user_id, []))

        dead_sockets: List[WebSocket] = []
        frame = {"type": "push_notification", "notification": notification}
        for ws in sockets:
            try:
                await ws.send_json(frame)
            except Exception:
                dead_sockets.append(ws)

        if dead_sockets:
            async with self._lock:
                for ws in dead_sockets:
                    self._user_connections[user_id].discard(ws)
                    self._notif_socket_to_user.pop(ws, None)
                if user_id in self._user_connections and not self._user_connections[user_id]:
                    del self._user_connections[user_id]

    def get_user_notifications(self, user_id: str) -> List[Dict[str, Any]]:
        """Return buffered notifications for `user_id`."""
        return list(self._user_notifications.get(user_id, []))

    def mark_notification_read(self, user_id: str, notification_id: Optional[str] = None) -> int:
        """Mark one or all buffered notifications for `user_id` as read; return updated count."""
        updated = 0
        for item in self._user_notifications.get(user_id, []):
            if notification_id is None or item.get("id") == notification_id:
                if not item.get("read"):
                    item["read"] = True
                    updated += 1
        return updated

    def clear_user_notifications(self, user_id: str) -> None:
        """Remove all buffered in-memory notifications for `user_id`."""
        self._user_notifications.pop(user_id, None)


# Module-level singleton
job_progress_manager = JobProgressManager()


def publish_job_progress(
    job_id: str,
    status: str,
    progress: int,
    output_file_id: Optional[str] = None,
    error_message: Optional[str] = None,
    result: Optional[Any] = None,
) -> None:
    """
    Publish real-time progress update for a job via the CloudEvents EventBus.
    Called by sync Celery workers and async API services; fans out over
    Redis Pub/Sub (`convertxai:events:*`) and dispatches to local WebSockets.
    """
    is_done = status in ("completed", "failed", "cancelled")
    payload = {
        "job_id": job_id,
        "id": job_id,
        "status": status,
        "progress": progress,
        "done": is_done,
        "output_file_id": output_file_id,
        "error_message": error_message,
        "result": result,
    }

    try:
        from app.core.event_bus import CloudEvent, EventTypes, event_bus
        from app.services.event_subscribers import register_default_event_subscribers

        register_default_event_subscribers(event_bus)
        event_bus.publish_sync(
            CloudEvent(
                source="/convertxai/workers/jobs",
                type=EventTypes.JOB_PROGRESS,
                subject=job_id,
                data=payload,
            )
        )
    except Exception:
        # In-process non-fatal fallback if EventBus wiring is unavailable
        try:
            loop = asyncio.get_running_loop()
            if loop and loop.is_running():
                asyncio.create_task(job_progress_manager.broadcast_to_job(job_id, payload))
        except RuntimeError:
            pass
