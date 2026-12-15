"""
Tests for Platform Maintenance Mode & Diagnostics Endpoints
"""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_public_maintenance_status_endpoint(async_client: AsyncClient):
    res = await async_client.get("/api/system/maintenance-status")
    assert res.status_code == 200
    data = res.json()
    assert "maintenance_mode" in data
    assert "summary" in data
    assert "eta_minutes" in data
    assert "apology_message" in data
    assert "tools" in data
    assert isinstance(data["tools"], dict)
    assert data["total_tools"] > 0


@pytest.mark.asyncio
async def test_admin_set_maintenance_and_tool_toggle(
    async_client: AsyncClient,
    admin_auth_headers: dict,
):
    # 1. Activate global maintenance
    set_res = await async_client.post(
        "/api/admin/maintenance/set",
        headers=admin_auth_headers,
        json={
            "enabled": True,
            "summary": "Urgent database cluster migration",
            "eta_minutes": 45,
            "apology_message": "We apologize for the brief downtime.",
        },
    )
    assert set_res.status_code == 200
    set_data = set_res.json()
    assert set_data["state"]["enabled"] is True
    assert set_data["state"]["summary"] == "Urgent database cluster migration"
    assert set_data["state"]["eta_minutes"] == 45

    # 2. Verify public endpoint reflects change
    pub_res = await async_client.get("/api/system/maintenance-status")
    assert pub_res.status_code == 200
    assert pub_res.json()["maintenance_mode"] is True

    # 3. Toggle single tool maintenance
    tool_res = await async_client.post(
        "/api/admin/maintenance/tool",
        headers=admin_auth_headers,
        json={
            "tool_id": "pdf-merge",
            "maintenance_mode": True,
            "maintenance_reason": "Upgrading PDF compression engine",
            "maintenance_eta": "15 mins",
        },
    )
    assert tool_res.status_code == 200
    tool_data = tool_res.json()
    assert tool_data["tool"]["maintenance_mode"] is True
    assert tool_data["tool"]["maintenance_reason"] == "Upgrading PDF compression engine"

    # 4. Check affected users endpoint
    users_res = await async_client.get("/api/admin/maintenance/users", headers=admin_auth_headers)
    assert users_res.status_code == 200
    users_data = users_res.json()
    assert "users" in users_data
    assert "plan_breakdown" in users_data

    # 5. Notify users endpoint
    notify_res = await async_client.post(
        "/api/admin/maintenance/notify",
        headers=admin_auth_headers,
        json={
            "plan_filter": "all",
            "subject": "Platform Maintenance Update",
            "custom_message": "Testing automated maintenance broadcast",
            "status_type": "maintenance_started",
        },
    )
    assert notify_res.status_code == 200
    notify_data = notify_res.json()
    assert notify_data["success"] is True
    assert "delivered_count" in notify_data

    # 6. Restore global maintenance
    restore_res = await async_client.post(
        "/api/admin/maintenance/set",
        headers=admin_auth_headers,
        json={
            "enabled": False,
            "summary": "All systems operational.",
        },
    )
    assert restore_res.status_code == 200
    assert restore_res.json()["state"]["enabled"] is False

    # 7. Restore tool maintenance
    restore_tool = await async_client.post(
        "/api/admin/maintenance/tool",
        headers=admin_auth_headers,
        json={
            "tool_id": "pdf-merge",
            "maintenance_mode": False,
        },
    )
    assert restore_tool.status_code == 200
    assert restore_tool.json()["tool"]["maintenance_mode"] is False

    # 8. Notify specific target recipient email with simulated mode
    single_res = await async_client.post(
        "/api/admin/maintenance/notify",
        headers=admin_auth_headers,
        json={
            "target_email": "bharathguguloth735@gmail.com",
            "subject": "ConvertXAI Maintenance Direct Notice",
            "status_type": "maintenance_completed",
            "simulation_mode": True,
        },
    )
    assert single_res.status_code == 200
    single_data = single_res.json()
    assert single_data["success"] is True
    assert single_data["delivered_count"] == 1
    assert "bharathguguloth735@gmail.com" in single_data["message"]
