"""
ConvertXAI — Shareable Copy-Link & Cross-Session Download Verification Tests
"""

import time
import uuid

import pytest
from app.models.core import File as FileModel
from app.models.core import FileStatus, SubscriptionPlan, ToolCategory, User, UserRole
from app.security.auth import create_access_token, hash_password
from app.services.storage.storage_service import (
    generate_signed_download_token,
    storage,
    verify_signed_download_token,
)
from httpx import AsyncClient


def _sample_pdf_bytes() -> bytes:
    return b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


@pytest.mark.asyncio
async def test_share_uploaded_file_allows_anonymous_download_without_phantom_users(
    async_client: AsyncClient, sync_db, tmp_path, monkeypatch
):
    """Client/local files uploaded via /api/files/share produce signed URLs downloadable by any recipient."""
    from app.config import settings

    monkeypatch.setattr(settings, "storage_local_path", str(tmp_path))
    pdf_payload = _sample_pdf_bytes()

    share_res = await async_client.post(
        "/api/files/share",
        files={"file": ("merged_client_copy.pdf", pdf_payload, "application/pdf")},
    )
    assert share_res.status_code == 200, share_res.text
    body = share_res.json()
    assert body["filename"] == "merged_client_copy.pdf"
    assert body["expires_in"] == 7200
    assert "/api/files/download/" in body["download_url"]
    assert "token=" in body["download_url"]

    user_count_before = sync_db.query(User).count()

    # Completely unauthenticated recipient opens the copied link
    dl_res = await async_client.get(body["download_url"])
    assert dl_res.status_code == 200, dl_res.text
    assert dl_res.content == pdf_payload
    assert "merged_client_copy.pdf" in (dl_res.headers.get("Content-Disposition") or "")

    # Downloading with a shared link must NOT insert phantom guest rows into users
    assert sync_db.query(User).count() == user_count_before


@pytest.mark.asyncio
async def test_share_endpoint_blocks_dangerous_executable(async_client: AsyncClient):
    """POST /api/files/share must reject disguised PE executables."""
    res = await async_client.post(
        "/api/files/share",
        files={"file": ("bad.pdf", b"MZ\x90\x00\x03\x00\x00\x00" + b"X" * 64, "application/pdf")},
    )
    assert res.status_code == 415


@pytest.mark.asyncio
async def test_share_link_enforces_tool_plan_on_issue_and_allows_recipient_download(
    async_client: AsyncClient, sync_db, monkeypatch
):
    """Entitled creator can issue a share link for a paid tool output and any recipient can open it."""
    from app.services.tool_registry import tool_registry

    pro_id = str(uuid.uuid4())
    free_id = str(uuid.uuid4())
    pro_user = User(
        id=pro_id,
        email=f"pro_share_{pro_id[:8]}@example.com",
        username=f"pro_share_{pro_id[:8]}",
        hashed_password=hash_password("StrongPass#2026"),
        full_name="Pro Sharer",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.PRO.value,
        is_active=True,
        is_email_verified=True,
    )
    free_user = User(
        id=free_id,
        email=f"free_share_{free_id[:8]}@example.com",
        username=f"free_share_{free_id[:8]}",
        hashed_password=hash_password("StrongPass#2026"),
        full_name="Free User",
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
        is_email_verified=True,
    )
    sync_db.add_all([pro_user, free_user])
    sync_db.commit()

    payload = _sample_pdf_bytes()
    out_id = str(uuid.uuid4())
    out_path = f"outputs/{pro_id}/{out_id}.pdf"
    await storage.upload(payload, out_path, "application/pdf")
    sync_db.add(
        FileModel(
            id=out_id,
            user_id=pro_id,
            original_filename="pro_export.pdf",
            stored_filename="pro_export.pdf",
            storage_path=out_path,
            mime_type="application/pdf",
            file_size=len(payload),
            file_extension=".pdf",
            status=FileStatus.COMPLETED.value,
            tool_type="pro_custom_share_test",
            category=ToolCategory.PDF.value,
            is_output=True,
        )
    )
    sync_db.commit()

    monkeypatch.setattr(
        tool_registry,
        "get_tool",
        lambda tid, category=None: (
            {"id": tid, "name": "Pro Tool", "min_plan": "pro", "enabled": True, "maintenance_mode": False}
            if tid == "pro_custom_share_test"
            else None
        ),
    )

    pro_token = create_access_token({"sub": pro_id, "role": "user", "plan": "pro"})
    free_token = create_access_token({"sub": free_id, "role": "user", "plan": "free"})

    # Raw direct HMAC link STILL requires Pro subscription
    direct_tok = generate_signed_download_token(out_id, expires_in=7200)
    direct_anon = await async_client.get(f"/api/files/download/{out_id}/pro_export.pdf?token={direct_tok}")
    assert direct_anon.status_code == 403

    # Non-owner free user cannot mint a share link
    free_issue = await async_client.post(
        f"/api/files/{out_id}/share-link",
        headers={"Authorization": f"Bearer {free_token}"},
    )
    assert free_issue.status_code == 404

    # Entitled Pro owner mints a share link
    issue_res = await async_client.post(
        f"/api/files/{out_id}/share-link",
        headers={"Authorization": f"Bearer {pro_token}"},
        json={"filename": "pro_export.pdf"},
    )
    assert issue_res.status_code == 200, issue_res.text
    share_url = issue_res.json()["download_url"]
    assert "token=" in share_url

    # Any anonymous recipient can now download via the shared URL
    anon_dl = await async_client.get(share_url)
    assert anon_dl.status_code == 200, anon_dl.text
    assert anon_dl.content == payload


def test_signed_download_token_defaults_to_two_hours():
    """Default signed token lifetime matches 2-hour retention policy (valid at +90m, invalid past +120m)."""
    tok = generate_signed_download_token("file-ttl-check")
    expiry_ts = int(tok.split(":")[0])
    remaining = expiry_ts - int(time.time())
    assert 7100 <= remaining <= 7210
    assert verify_signed_download_token("file-ttl-check", tok) is True
