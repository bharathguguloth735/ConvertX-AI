"""
ConvertXAI — Dedicated Real-Time WebSocket Gateway Router
Consolidates and exposes canonical `/api/ws/*` real-time channels alongside
channel discovery and live connection telemetry in `app.main`.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Query, WebSocket

from app.api.jobs import websocket_job_progress, websocket_user_notifications
from app.api.stats import tracker, websocket_live_viewers
from app.api.workspaces import workspace_collaboration_websocket, workspace_presence_manager
from app.services.websocket_manager import job_progress_manager

router = APIRouter(prefix="/api/ws", tags=["WebSockets"])


@router.get("/channels")
async def list_websocket_channels():
    """List canonical WebSocket endpoints, auth protocols, and live connection metrics."""
    workspace_connections = sum(len(room) for room in workspace_presence_manager.rooms.values())
    user_notif_connections = sum(len(s) for s in job_progress_manager._user_connections.values())
    return {
        "protocol": "ws / wss",
        "heartbeat": {"request": {"action": "ping"}, "response": {"type": "pong"}},
        "auth": {
            "methods": ["query:?token=<jwt>", "first_frame_json:{'token':'<jwt>'}", "cookie:access_token"],
        },
        "metrics": {
            "active_job_sockets": job_progress_manager.get_connection_count(),
            "active_notification_sockets": user_notif_connections,
            "active_viewer_sockets": len(tracker.active_sockets),
            "active_workspace_sockets": workspace_connections,
        },
        "channels": [
            {
                "name": "job_progress",
                "canonical_path": "/api/ws/jobs/{job_id}",
                "legacy_path": "/api/jobs/ws/{job_id}",
                "auth_required": True,
            },
            {
                "name": "user_notifications",
                "canonical_path": "/api/ws/notifications",
                "legacy_path": "/api/jobs/ws/notifications",
                "auth_required": True,
            },
            {
                "name": "live_viewers",
                "canonical_path": "/api/ws/viewers",
                "legacy_path": "/api/stats/ws/viewers",
                "auth_required": False,
            },
            {
                "name": "workspace_collaboration",
                "canonical_path": "/api/ws/workspaces/{workspace_id}",
                "legacy_path": "/api/workspaces/{workspace_id}/ws",
                "auth_required": True,
            },
        ],
    }


@router.websocket("/jobs/{job_id}")
async def ws_job_progress(
    websocket: WebSocket,
    job_id: str,
    token: Optional[str] = Query(None),
):
    """Canonical WebSocket endpoint streaming real-time progress updates for a job."""
    await websocket_job_progress(websocket, job_id, token=token)


@router.websocket("/notifications")
async def ws_notifications(
    websocket: WebSocket,
    token: Optional[str] = Query(None),
):
    """Canonical user-scoped WebSocket channel for instant push notifications."""
    await websocket_user_notifications(websocket, token=token)


@router.websocket("/viewers")
async def ws_live_viewers(
    websocket: WebSocket,
    client_id: Optional[str] = Query(None),
):
    """Canonical WebSocket channel for real-time live viewer metrics."""
    await websocket_live_viewers(websocket, client_id=client_id)


@router.websocket("/workspaces/{workspace_id}")
async def ws_workspace_collaboration(
    websocket: WebSocket,
    workspace_id: str,
    token: Optional[str] = Query(None),
    client_name: Optional[str] = Query(None),
):
    """Canonical WebSocket channel for multi-user team workspace presence & annotations."""
    await workspace_collaboration_websocket(
        websocket,
        workspace_id,
        token=token,
        client_name=client_name,
    )
