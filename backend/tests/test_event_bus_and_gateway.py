"""
Tests for ConvertXAI Event-Driven Architecture (CloudEvents EventBus)
and API Gateway Pattern (Traefik v3 + FastAPI ForwardAuth + Anti-Spoofing).
"""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
import yaml
from app.core.event_bus import CloudEvent, EventBus, EventTypes
from app.middleware.gateway_context import GatewayContextMiddleware
from app.models import SubscriptionPlan, User, UserRole
from app.security.auth import blacklist_token, create_access_token, decode_token, hash_password
from app.services.event_subscribers import register_default_event_subscribers
from fastapi import FastAPI, Request

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def test_cloudevent_serialization_and_headers():
    """CloudEvent v1.0 round-trips JSON cleanly and builds structured CE headers."""
    ev = CloudEvent(
        source="/convertxai/workers/pdf",
        type=EventTypes.JOB_COMPLETED,
        subject="job-999",
        correlation_id="req-123",
        data={"job_id": "job-999", "status": "completed", "progress": 100},
    )
    raw = ev.to_json()
    restored = CloudEvent.from_json(raw)
    headers = ev.to_headers()

    assert restored.specversion == "1.0"
    assert restored.id == ev.id
    assert restored.type == EventTypes.JOB_COMPLETED
    assert restored.subject == "job-999"
    assert restored.data["progress"] == 100
    assert headers["ce-type"] == EventTypes.JOB_COMPLETED
    assert headers["ce-subject"] == "job-999"
    assert headers["ce-correlationid"] == "req-123"


@pytest.mark.asyncio
async def test_event_bus_wildcard_routing_and_fault_isolation():
    """Failing subscribers must never break sibling subscribers on the same CloudEvent."""
    bus = EventBus()
    received: list[str] = []

    def broken_handler(_event: CloudEvent) -> None:
        raise RuntimeError("simulated subscriber crash")

    async def healthy_handler(event: CloudEvent) -> None:
        received.append(f"{event.type}:{event.subject}")

    bus.subscribe("ai.convertx.job.*", broken_handler, name="broken")
    bus.subscribe("ai.convertx.job.*", healthy_handler, name="healthy")

    event = CloudEvent(
        source="/convertxai/tests",
        type=EventTypes.JOB_PROGRESS,
        subject="job-42",
        data={"progress": 50},
    )
    with patch.object(bus, "_publish_redis_async", AsyncMock(return_value=False)):
        await bus.publish(event)

    assert received == ["ai.convertx.job.progress:job-42"]
    stats = bus.get_stats()
    assert stats["published_total"] == 1
    assert stats["dispatched_total"] == 1
    assert stats["failed_total"] == 1


@pytest.mark.asyncio
async def test_event_bus_deduplicates_remote_redis_echo_and_honors_local_scope():
    """
    1. A remote Redis echo of the same CloudEvent ID must not re-fire local handlers.
    2. A fresh remote CloudEvent triggers 'all' handlers but skips 'local'-scoped handlers.
    """
    bus = EventBus()
    all_calls: list[str] = []
    local_only_calls: list[str] = []

    bus.subscribe("ai.convertx.job.*", lambda e: all_calls.append(e.id), scope="all")
    bus.subscribe("ai.convertx.job.completed", lambda e: local_only_calls.append(e.id), scope="local")

    ev_origin = CloudEvent(source="/api", type=EventTypes.JOB_COMPLETED, subject="j1")
    with patch.object(bus, "_publish_redis_async", AsyncMock(return_value=True)):
        await bus.publish(ev_origin)
    # Simulated Redis echo with same ID
    await bus._dispatch_async(ev_origin, origin="remote")

    assert all_calls == [ev_origin.id]
    assert local_only_calls == [ev_origin.id]

    # Remote event originating from another worker pod
    ev_remote = CloudEvent(source="/worker-pod-2", type=EventTypes.JOB_COMPLETED, subject="j2")
    await bus._dispatch_async(ev_remote, origin="remote")

    assert all_calls == [ev_origin.id, ev_remote.id]
    assert local_only_calls == [ev_origin.id]


def test_default_event_subscribers_dispatch_webhooks_on_sync_publish():
    """Default subscriber bridges CloudEvents terminal job state to Celery webhook dispatch."""
    bus = EventBus()
    register_default_event_subscribers(bus)

    with (
        patch("app.workers.webhook_tasks.dispatch_webhook_task.delay") as mock_delay,
        patch.object(bus, "_publish_redis_sync", return_value=False),
    ):
        bus.publish_sync(
            CloudEvent(
                source="/convertxai/workers/pdf",
                type=EventTypes.JOB_COMPLETED,
                subject="job-abc",
                data={
                    "user_id": "user-123",
                    "job_id": "job-abc",
                    "status": "completed",
                    "tool_type": "pdf.merge",
                    "skip_ws": True,
                },
            )
        )

    mock_delay.assert_called_once()
    uid, ev_name, payload = mock_delay.call_args[0]
    assert uid == "user-123"
    assert ev_name == "job.completed"
    assert payload["job_id"] == "job-abc"
    assert "user_id" not in payload


@pytest.mark.asyncio
async def test_gateway_context_strips_spoofed_headers_from_untrusted_ip():
    """Direct clients on public IPs must never be allowed to spoof X-Gateway-* headers."""
    mini = FastAPI()
    mini.add_middleware(GatewayContextMiddleware)

    @mini.get("/inspect")
    async def inspect(request: Request):
        return {
            "hdr_verified": request.headers.get("X-Gateway-Auth-Verified"),
            "hdr_role": request.headers.get("X-Gateway-User-Role"),
            "state_verified": getattr(request.state, "gateway_auth_verified", False),
        }

    spoof_headers = {
        "X-Gateway-Auth-Verified": "true",
        "X-Gateway-User-Id": "admin-spoof",
        "X-Gateway-User-Role": "admin",
        "X-Gateway-Forwarded-By": "forged",
    }

    # Simulate untrusted external peer via direct ASGI scope client
    captured_body = {}
    scope_untrusted = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": "/inspect",
        "raw_path": b"/inspect",
        "query_string": b"",
        "headers": [(k.lower().encode(), v.encode()) for k, v in spoof_headers.items()],
        "client": ("203.0.113.99", 55555),
        "server": ("testserver", 80),
    }

    async def _receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def _send(message):
        if message["type"] == "http.response.body":
            captured_body["data"] = json.loads(message["body"].decode())

    await mini(scope_untrusted, _receive, _send)
    assert captured_body["data"]["hdr_verified"] is None
    assert captured_body["data"]["hdr_role"] is None
    assert captured_body["data"]["state_verified"] is False


@pytest.mark.asyncio
async def test_gateway_forward_auth_verify_and_status(async_client, sync_db):
    """Verify Traefik ForwardAuth endpoint enforces JWT validity, revocation, and admin role."""
    # 1. Missing token -> 401
    res_anon = await async_client.get("/api/gateway/verify")
    assert res_anon.status_code == 401

    # Create standard user + admin user
    uid_u = f"gw_u_{uuid.uuid4().hex[:8]}"
    uid_a = f"gw_a_{uuid.uuid4().hex[:8]}"
    regular_user = User(
        id=uid_u,
        email=f"{uid_u}@example.com",
        username=uid_u,
        hashed_password=hash_password("Pass12345!"),
        role=UserRole.USER,
        plan=SubscriptionPlan.PRO,
        is_active=True,
    )
    admin_user = User(
        id=uid_a,
        email=f"{uid_a}@example.com",
        username=uid_a,
        hashed_password=hash_password("Pass12345!"),
        role=UserRole.ADMIN,
        plan=SubscriptionPlan.ENTERPRISE,
        is_active=True,
    )
    sync_db.add_all([regular_user, admin_user])
    sync_db.commit()

    user_token = create_access_token({"sub": uid_u, "role": "user"})
    admin_token = create_access_token({"sub": uid_a, "role": "admin"})

    # 2. Valid user for developer endpoint -> 200 with identity headers
    res_ok = await async_client.get(
        "/api/gateway/verify",
        headers={
            "Authorization": f"Bearer {user_token}",
            "X-Forwarded-Uri": "/api/developer/keys",
        },
    )
    assert res_ok.status_code == 200
    assert res_ok.headers["X-Gateway-Auth-Verified"] == "true"
    assert res_ok.headers["X-Gateway-User-Id"] == uid_u
    assert res_ok.headers["X-Gateway-User-Role"] == "user"
    assert res_ok.headers["X-Gateway-User-Plan"] == "pro"

    # 3. Regular user attempting admin-prefixed route -> 403 at Gateway edge
    res_forbidden = await async_client.get(
        "/api/gateway/verify",
        headers={
            "Authorization": f"Bearer {user_token}",
            "X-Forwarded-Uri": "/api/admin/users",
        },
    )
    assert res_forbidden.status_code == 403

    # 4. Admin user on admin route -> 200
    res_admin_ok = await async_client.get(
        "/api/gateway/verify",
        headers={
            "Authorization": f"Bearer {admin_token}",
            "X-Forwarded-Uri": "/api/v1/admin/users",
        },
    )
    assert res_admin_ok.status_code == 200
    assert res_admin_ok.headers["X-Gateway-User-Role"] == "admin"

    # 5. Revoked token (blacklisted JTI) -> 401
    claims = decode_token(user_token)
    await blacklist_token(claims["jti"], 300)
    res_revoked = await async_client.get(
        "/api/gateway/verify",
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert res_revoked.status_code == 401

    # 6. Public gateway & event bus status snapshot
    res_status = await async_client.get("/api/gateway/status")
    assert res_status.status_code == 200
    body = res_status.json()
    assert body["gateway"]["provider"] == "traefik"
    assert body["gateway"]["forward_auth_endpoint"] == "/api/gateway/verify"
    assert "published_total" in body["event_bus"]


def test_traefik_gateway_configurations_valid():
    """Ensure Traefik static, dynamic, and compose gateway configs remain well-formed."""
    traefik_static = yaml.safe_load((ROOT_DIR / "docker" / "gateway" / "traefik.yml").read_text(encoding="utf-8"))
    traefik_dynamic = yaml.safe_load((ROOT_DIR / "docker" / "gateway" / "dynamic.yml").read_text(encoding="utf-8"))
    compose_gw = yaml.safe_load((ROOT_DIR / "docker-compose.gateway.yml").read_text(encoding="utf-8"))

    assert "web" in traefik_static["entryPoints"]
    assert "websecure" in traefik_static["entryPoints"]
    middlewares = traefik_dynamic["http"]["middlewares"]
    routers = traefik_dynamic["http"]["routers"]
    assert "gateway-forward-auth" in middlewares
    assert middlewares["gateway-forward-auth"]["forwardAuth"]["address"] == "http://api:8000/api/gateway/verify"
    assert "gateway-ratelimit-api" in middlewares
    assert "gateway-ratelimit-auth" in middlewares
    assert "api-admin" in routers
    assert "api-websocket" in routers
    assert "gateway" in compose_gw["services"]


@pytest.mark.asyncio
async def test_user_push_notifications_via_event_bus_and_rest_api(async_client, sync_db):
    """Completed job CloudEvents deliver user push notifications & REST read state."""
    from app.services.websocket_manager import job_progress_manager

    uid = f"notif_u_{uuid.uuid4().hex[:8]}"
    user = User(
        id=uid,
        email=f"{uid}@example.com",
        username=uid,
        hashed_password=hash_password("Pass12345!"),
        role=UserRole.USER,
        plan=SubscriptionPlan.PRO,
        is_active=True,
    )
    sync_db.add(user)
    sync_db.commit()

    bus = EventBus()
    register_default_event_subscribers(bus)
    ev = CloudEvent(
        source="/convertxai/workers/pdf",
        type=EventTypes.JOB_COMPLETED,
        subject="job-push-1",
        data={
            "user_id": uid,
            "job_id": "job-push-1",
            "status": "completed",
            "tool_type": "pdf.merge",
            "output_file_id": "out-push-1",
            "skip_ws": True,
            "skip_webhook": True,
        },
    )
    with patch.object(bus, "_publish_redis_async", AsyncMock(return_value=False)):
        await bus.publish(ev)

    stored = job_progress_manager.get_user_notifications(uid)
    assert any(n["id"] == ev.id and n["title"] == "Job Completed" and n["read"] is False for n in stored)

    token = create_access_token({"sub": uid, "role": "user"})
    res_list = await async_client.get("/api/jobs/notifications", headers={"Authorization": f"Bearer {token}"})
    assert res_list.status_code == 200
    assert res_list.json()["unread_count"] >= 1

    res_read = await async_client.post("/api/jobs/notifications/read-all", headers={"Authorization": f"Bearer {token}"})
    assert res_read.status_code == 200
    assert res_read.json()["updated"] >= 1
