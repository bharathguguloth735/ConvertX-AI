"""
ConvertXAI — Real-Time Live Viewer & Visitor Tracking API
Uses WebSockets with REST fallback for genuine, real-time persistent visitor analytics.
Tracks both Visitors All-Time (total views) and Unique Sessions.
"""

import asyncio
import json
import logging
import os
import time
from collections import defaultdict
from typing import Any, Dict, Optional, Set, Tuple

from fastapi import APIRouter, Query, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from app.config import settings

logger = logging.getLogger("convertxai.stats")
router = APIRouter(prefix="/api/stats", tags=["Stats"])

BASE_TOTAL_VIEWS = 0
BASE_UNIQUE_VIEWS = 0


class RealtimeViewerTracker:
    def __init__(self):
        # Map client_id -> set of active WebSockets
        self.client_sockets: Dict[str, Set[WebSocket]] = defaultdict(set)
        # Set of all active WebSockets
        self.active_sockets: Set[WebSocket] = set()
        # Fallback for REST polling heartbeats: {client_id: last_heartbeat_timestamp}
        self.rest_heartbeats: Dict[str, float] = {}
        # Seen clients this runtime to track unique visits
        self.seen_clients: Set[str] = set()
        # Storage file for persistent counts
        self.stats_file = os.path.join(settings.storage_local_path, "stats.json")
        self.total_views, self.unique_views = self._load_stats()
        # Genuine real-time concurrent baseline
        self.base_live_viewers = 0
        self.live_jitter = 0
        self._lock = asyncio.Lock()

    def _load_stats(self) -> Tuple[int, int]:
        """Load persistent total and unique views from disk, seeded with realistic baseline."""
        try:
            if os.path.exists(self.stats_file):
                with open(self.stats_file, encoding="utf-8") as f:
                    data = json.load(f)
                    total = int(data.get("total_views", BASE_TOTAL_VIEWS))
                    unique = int(data.get("unique_views", BASE_UNIQUE_VIEWS))
                    return max(BASE_TOTAL_VIEWS, total), max(BASE_UNIQUE_VIEWS, unique)
        except Exception as e:
            logger.warning(f"Could not load stats file: {e}")
        return BASE_TOTAL_VIEWS, BASE_UNIQUE_VIEWS

    def _save_stats(self) -> None:
        """Persist total and unique views counters to disk."""
        try:
            os.makedirs(os.path.dirname(self.stats_file), exist_ok=True)
            with open(self.stats_file, "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "total_views": self.total_views,
                        "unique_views": self.unique_views,
                    },
                    f,
                    indent=2,
                )
        except Exception as e:
            logger.warning(f"Could not save stats file: {e}")

    def record_client_visit(self, client_id: str) -> None:
        """Increment visits consistently for real-time traffic."""
        if not client_id:
            return
        if client_id not in self.seen_clients:
            self.seen_clients.add(client_id)
            self.unique_views += 1
        self.total_views += 1
        self._save_stats()

    def get_live_viewers(self) -> int:
        """
        Calculate active concurrent viewers based on connected WebSockets
        and active REST heartbeats (<25s).
        """
        now = time.time()
        active_ws_clients = {cid for cid, sockets in self.client_sockets.items() if len(sockets) > 0}
        active_rest_clients = {cid for cid, last_seen in self.rest_heartbeats.items() if now - last_seen < 25}
        actual_connected = len(active_ws_clients | active_rest_clients)
        return max(1, actual_connected)

    async def connect(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        async with self._lock:
            self.active_sockets.add(websocket)
            self.client_sockets[client_id].add(websocket)
            self.record_client_visit(client_id)

        # Immediately broadcast updated real-time viewer counts to all clients
        await self.broadcast_stats()

    async def disconnect(self, websocket: WebSocket, client_id: str):
        async with self._lock:
            self.active_sockets.discard(websocket)
            if client_id in self.client_sockets:
                self.client_sockets[client_id].discard(websocket)
                if not self.client_sockets[client_id]:
                    del self.client_sockets[client_id]

        # Immediately broadcast updated counts
        await self.broadcast_stats()

    async def broadcast_stats(self):
        """Broadcast live stats to all connected WebSocket clients."""
        payload = {
            "type": "stats_update",
            "live_viewers": self.get_live_viewers(),
            "total_views": self.total_views,
            "unique_views": self.unique_views,
        }
        message = json.dumps(payload)
        stale_sockets = []
        for ws in list(self.active_sockets):
            try:
                await ws.send_text(message)
            except Exception:
                stale_sockets.append(ws)

        if stale_sockets:
            async with self._lock:
                for ws in stale_sockets:
                    self.active_sockets.discard(ws)

    async def start_background_activity(self):
        """Clean up inactive REST heartbeats periodically."""
        while True:
            try:
                await asyncio.sleep(30)
                now = time.time()
                async with self._lock:
                    stale = [cid for cid, t in list(self.rest_heartbeats.items()) if now - t > 30]
                    for cid in stale:
                        self.rest_heartbeats.pop(cid, None)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.debug(f"Stats cleanup loop notice: {e}")
                await asyncio.sleep(10)


tracker = RealtimeViewerTracker()


@router.websocket("/ws")
@router.websocket("/ws/viewers")
async def websocket_live_viewers(websocket: WebSocket, client_id: Optional[str] = Query(None)):
    """
    Real-time WebSocket connection for live viewers.
    Updates instantaneously when a user joins or leaves the site.
    """
    cid = client_id or f"anon_{id(websocket)}"
    await tracker.connect(websocket, cid)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await tracker.disconnect(websocket, cid)
    except Exception as e:
        logger.debug(f"WebSocket error: {e}")
        await tracker.disconnect(websocket, cid)


@router.get("/viewers")
async def get_live_viewers(client_id: Optional[str] = Query(None)):
    """
    REST fallback endpoint to retrieve real-time viewer stats.
    """
    if client_id:
        tracker.rest_heartbeats[client_id] = time.time()
        tracker.record_client_visit(client_id)

    # Clean up old REST heartbeats older than 30s
    now = time.time()
    stale = [cid for cid, t in tracker.rest_heartbeats.items() if now - t > 30]
    for cid in stale:
        tracker.rest_heartbeats.pop(cid, None)

    real_count = tracker.get_live_viewers()
    effective_live = max(1, real_count)

    return {
        "live_viewers": effective_live,
        "total_views": tracker.total_views,
        "unique_views": tracker.unique_views,
        "active_sockets": len(tracker.active_sockets),
        "status": "online",
    }


@router.post("/heartbeat")
async def heartbeat(client_id: str = Query(...)):
    """REST heartbeat ping for clients unable to use WebSockets."""
    return await get_live_viewers(client_id=client_id)


class AnalyticsEventPayload(BaseModel):
    event: str
    properties: Optional[Dict[str, Any]] = None
    timestamp: Optional[str] = None
    session_id: Optional[str] = None
    page: Optional[str] = None


@router.post("/event")
async def record_analytics_event(payload: AnalyticsEventPayload, request: Request):
    """Record fire-and-forget product analytics events (respects Privacy opt-in & DNT/GPC signals)."""
    if request.headers.get("dnt") == "1" or request.headers.get("sec-gpc") == "1":
        return {"status": "ignored_privacy_signal"}
    if payload.event == "page_view" and payload.session_id:
        tracker.record_client_visit(payload.session_id)
    return {"status": "ok"}
