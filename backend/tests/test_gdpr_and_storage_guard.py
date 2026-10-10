"""
DocuFlow AI — GDPR Erasure, Storage Pre-flight Guard & Single-Use Token Tests
Enterprise resilience testing for storage quotas, data rights compliance, and replay resistance.
"""
import uuid
import pytest
from unittest.mock import patch, MagicMock
from fastapi import HTTPException
from sqlalchemy import select, text
from httpx import AsyncClient

from app.database import AsyncSessionLocal
from app.models import User, File as FileModel, Session as SessionModel, ApiKey
from app.services.storage.storage_service import (
    LocalStorageService,
    check_storage_capacity,
    generate_storage_path,
)
from app.security.auth import (
    hash_password,
    create_password_reset_token,
    decode_password_reset_token,
)
from app.api.gdpr import _purge_user_data


# ── 1. Storage Capacity Pre-flight Guard Tests ──────────────────────────────

def test_storage_capacity_guard_healthy_pass():
    """Verify check_storage_capacity passes when disk headroom is sufficient."""
    # Under normal system operation, a small incoming size should pass
    result = check_storage_capacity(incoming_bytes=1024, min_free_bytes=1024)
    assert result is True


def test_storage_capacity_guard_exhaustion_507():
    """Verify check_storage_capacity raises HTTP 507 when disk capacity is below threshold."""
    fake_usage = MagicMock(free=50 * 1024 * 1024, total=100 * 1024 * 1024, used=50 * 1024 * 1024)
    with patch("shutil.disk_usage", return_value=fake_usage):
        with pytest.raises(HTTPException) as exc_info:
            # 50MB free vs 500MB minimum threshold
            check_storage_capacity(incoming_bytes=10 * 1024 * 1024, min_free_bytes=524288000)
        assert exc_info.value.status_code == 507
        assert "Insufficient storage on server" in exc_info.value.detail


@pytest.mark.asyncio
async def test_upload_api_blocks_on_disk_exhaustion(async_client: AsyncClient, auth_headers: dict):
    """Verify /api/files/upload rejects requests with HTTP 507 when storage is critically low."""
    fake_usage = MagicMock(free=10 * 1024 * 1024, total=100 * 1024 * 1024, used=90 * 1024 * 1024)

    with patch("shutil.disk_usage", return_value=fake_usage):
        response = await async_client.post(
            "/api/files/upload",
            headers=auth_headers,
            files={"file": ("test.pdf", b"%PDF-1.4\n%test content\n%%EOF", "application/pdf")},
        )
        assert response.status_code == 507
        data = response.json()
        assert "Insufficient storage on server" in data["detail"]


# ── 2. Storage Prefix Erasure (Local & S3 Abstraction) Tests ────────────────

@pytest.mark.asyncio
async def test_local_storage_delete_prefix(tmp_path):
    """Verify LocalStorageService.delete_prefix recursively deletes entire user directory trees."""
    storage_svc = LocalStorageService(base_path=str(tmp_path))
    user_id = f"user_{uuid.uuid4().hex[:8]}"

    # Populate several files in user folder
    p1 = f"uploads/{user_id}/doc1.pdf"
    p2 = f"uploads/{user_id}/subfolder/doc2.pdf"
    p3 = f"uploads/{user_id}/archive/doc3.pdf"
    other = f"uploads/other_user/keep.pdf"

    await storage_svc.upload(b"content1", p1)
    await storage_svc.upload(b"content2", p2)
    await storage_svc.upload(b"content3", p3)
    await storage_svc.upload(b"keep_me", other)

    assert await storage_svc.exists(p1) is True
    assert await storage_svc.exists(other) is True

    # Purge user directory prefix
    deleted_count = await storage_svc.delete_prefix(f"uploads/{user_id}")
    assert deleted_count == 3
    assert await storage_svc.exists(p1) is False
    assert await storage_svc.exists(p2) is False
    assert await storage_svc.exists(p3) is False
    # Other user data must remain completely intact
    assert await storage_svc.exists(other) is True


# ── 3. GDPR Data Export & Account Erasure Tests ─────────────────────────────

@pytest.mark.asyncio
async def test_gdpr_data_export_endpoint(async_client: AsyncClient, auth_headers: dict, mock_user: User):
    """Verify GET /api/user/export-data returns structured personal data portability JSON."""
    response = await async_client.get("/api/user/export-data", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["account"]["email"] == mock_user.email
    assert "data_retention_policy" in data
    assert "rights" in data
    assert data["rights"]["delete_account"] == "POST /api/user/delete-account"


@pytest.mark.asyncio
async def test_gdpr_delete_account_phrase_validation(async_client: AsyncClient, auth_headers: dict):
    """Verify account deletion rejects invalid confirmation phrases."""
    response = await async_client.post(
        "/api/user/delete-account",
        headers=auth_headers,
        json={"confirmation": "please delete my profile"},
    )
    assert response.status_code == 400
    assert "Confirmation phrase mismatch" in response.json()["detail"]


@pytest.mark.asyncio
async def test_gdpr_full_purge_workflow(mock_user: User, sync_db):
    """Verify _purge_user_data thoroughly cleanses DB, anonymizes user, and erases API keys."""
    user_id = str(mock_user.id)

    # 1. Create auxiliary entities belonging to this user
    test_key = ApiKey(
        id=str(uuid.uuid4()),
        user_id=user_id,
        name="Purge Test Key",
        key_prefix="df_live_purge",
        key_hash="fakehashforpurgetest",
    )
    sync_db.add(test_key)
    sync_db.commit()

    # Verify key exists
    key_check = sync_db.query(ApiKey).filter(ApiKey.user_id == user_id).first()
    assert key_check is not None

    # 2. Execute full GDPR purge with AsyncSession
    async with AsyncSessionLocal() as async_session:
        await _purge_user_data(user_id, async_session)

    # 3. Verify API keys are wiped
    sync_db.expire_all()
    key_after = sync_db.query(ApiKey).filter(ApiKey.user_id == user_id).first()
    assert key_after is None

    # 4. Verify user record is irreversibly anonymized & deactivated
    user_after = sync_db.query(User).filter(User.id == user_id).first()
    assert user_after is not None
    assert user_after.is_active is False
    assert user_after.email.startswith("deleted_")
    assert user_after.email.endswith("@docuflow.deleted")
    assert user_after.full_name == "Deleted User"
    assert user_after.hashed_password == ""


# ── 4. Single-Use Password Reset Token Replay Protection Tests ──────────────

@pytest.mark.asyncio
async def test_password_reset_single_use_replay_prevention(async_client: AsyncClient, mock_user: User):
    """
    Verify password reset tokens are strictly single-use.
    First submission succeeds; duplicate submission is blocked with HTTP 400.
    """
    token = create_password_reset_token(str(mock_user.id), str(mock_user.email))
    payload = decode_password_reset_token(token)
    assert payload is not None
    assert "jti" in payload

    # First reset attempt — must succeed
    res1 = await async_client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewSecretPassword@2026!"},
    )
    assert res1.status_code == 200
    assert "successfully reset" in res1.json()["message"]

    # Second reset attempt with same token — replay must be blocked!
    res2 = await async_client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "AnotherPassword@2026!"},
    )
    assert res2.status_code == 400
    assert "already been used" in res2.json()["detail"]
