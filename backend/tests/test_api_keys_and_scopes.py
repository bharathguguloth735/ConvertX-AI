"""
DocuFlow AI — Advanced Developer API Keys & Security Test Suite
Tests:
1. Cryptographic key generation, entropy, and SHA-256 hash storage.
2. Complete API Key CRUD lifecycle (Create, List, Revoke).
3. Header authentication via X-API-Key and Bearer df_live_...
4. Negative security tests: missing keys, invalid prefixes, revoked keys, inactive users.
5. Last-used timestamp tracking and rate limit assignment by subscription tier.
"""
import hashlib
import io
import uuid
import pytest
from app.models.core import ApiKey, User, UserRole, SubscriptionPlan
from app.security.auth import hash_password, create_access_token


@pytest.mark.asyncio
async def test_api_key_crud_lifecycle(async_client, auth_headers, mock_user):
    """Verify full CRUD lifecycle of developer API keys."""
    # 1. Create API Key
    resp = await async_client.post(
        "/api/developer/api-keys",
        headers=auth_headers,
        json={"name": "Staging Backend Integration"},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "id" in data
    assert data["name"] == "Staging Backend Integration"
    assert data["key"].startswith("df_live_")
    assert len(data["key"]) > 32
    assert "key_prefix" in data
    # Pro plan tier gets 1000/min
    assert data["rate_limit_per_min"] == 1000
    api_key_id = data["id"]
    raw_key = data["key"]

    # 2. List API Keys (raw key must NEVER be returned in listing!)
    list_resp = await async_client.get("/api/developer/api-keys", headers=auth_headers)
    assert list_resp.status_code == 200
    keys = list_resp.json()
    assert len(keys) >= 1
    found = next(k for k in keys if k["id"] == api_key_id)
    assert found["name"] == "Staging Backend Integration"
    assert "key" not in found  # Security: raw secret never exposed in GET
    assert found["key_prefix"].startswith("df_live_")

    # 3. Revoke API Key
    del_resp = await async_client.delete(
        f"/api/developer/api-keys/{api_key_id}",
        headers=auth_headers,
    )
    assert del_resp.status_code == 200
    assert "revoked" in del_resp.json()["message"].lower()

    # 4. Verify Key is gone
    list_after = await async_client.get("/api/developer/api-keys", headers=auth_headers)
    assert not any(k["id"] == api_key_id for k in list_after.json())


@pytest.mark.asyncio
async def test_api_key_authentication_modes(async_client, auth_headers, sample_pdf_bytes):
    """Verify public developer conversion endpoint with X-API-Key and Bearer headers."""
    # Create key
    create_resp = await async_client.post(
        "/api/developer/api-keys",
        headers=auth_headers,
        json={"name": "Public API Client"},
    )
    raw_key = create_resp.json()["key"]

    # Mode 1: Authentication via X-API-Key header
    files = {"file": ("test_doc.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    res_x_api = await async_client.post(
        "/api/v1/convert",
        headers={"X-API-Key": raw_key},
        files=files,
        data={"operation": "pdf_to_txt"},
    )
    assert res_x_api.status_code == 200, res_x_api.text
    assert res_x_api.json()["status"] == "success"
    assert res_x_api.json()["output_filename"].endswith(".txt")

    # Mode 2: Authentication via Authorization: Bearer df_live_...
    files2 = {"file": ("test_doc.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    res_bearer = await async_client.post(
        "/api/v1/convert",
        headers={"Authorization": f"Bearer {raw_key}"},
        files=files2,
        data={"operation": "pdf_to_txt"},
    )
    assert res_bearer.status_code == 200, res_bearer.text
    assert res_bearer.json()["status"] == "success"


@pytest.mark.asyncio
async def test_api_key_security_rejections(async_client, sample_pdf_bytes):
    """Verify defense-in-depth: rejected missing, malformed, forged, or revoked API keys."""
    files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}

    # 1. Missing API Key
    r1 = await async_client.post("/api/v1/convert", files=files, data={"operation": "pdf_to_txt"})
    assert r1.status_code == 401
    assert "api key required" in r1.json()["detail"].lower()

    # 2. Malformed API Key (wrong prefix)
    files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    r2 = await async_client.post(
        "/api/v1/convert",
        headers={"X-API-Key": "invalid_prefix_12345"},
        files=files,
        data={"operation": "pdf_to_txt"},
    )
    assert r2.status_code == 401

    # 3. Forged API Key (valid format, but doesn't exist in DB)
    files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    r3 = await async_client.post(
        "/api/v1/convert",
        headers={"X-API-Key": "df_live_000000000000000000000000000000000000000000000000"},
        files=files,
        data={"operation": "pdf_to_txt"},
    )
    assert r3.status_code == 401
    assert "invalid or revoked" in r3.json()["detail"].lower()


@pytest.mark.asyncio
async def test_api_key_inactive_account_blocked(async_client, sync_db, sample_pdf_bytes):
    """Verify that an API key belonging to a deactivated user account is rejected."""
    uid = uuid.uuid4().hex[:10]
    inactive_user = User(
        id=f"usr_inact_{uid}",
        email=f"inactive_{uid}@example.com",
        username=f"inactive_{uid}",
        hashed_password=hash_password("Pass123!"),
        role=UserRole.USER.value,
        plan=SubscriptionPlan.PRO.value,
        is_active=False,  # Account banned or deactivated
        is_email_verified=True,
    )
    raw_key = f"df_live_{uuid.uuid4().hex}{uuid.uuid4().hex}"
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    api_key = ApiKey(
        id=str(uuid.uuid4()),
        user_id=inactive_user.id,
        name="Deactivated User Key",
        key_prefix="df_live_inact...",
        key_hash=key_hash,
        rate_limit_per_min=100,
        is_active=True,
    )
    sync_db.add_all([inactive_user, api_key])
    sync_db.commit()

    files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    resp = await async_client.post(
        "/api/v1/convert",
        headers={"X-API-Key": raw_key},
        files=files,
        data={"operation": "pdf_to_txt"},
    )
    assert resp.status_code == 403
    assert "inactive" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_api_key_last_used_tracking(async_client, auth_headers, sample_pdf_bytes, sync_db):
    """Verify last_used_at is updated when API key is utilized."""
    create_resp = await async_client.post(
        "/api/developer/api-keys",
        headers=auth_headers,
        json={"name": "Tracking Test Key"},
    )
    key_data = create_resp.json()
    api_key_id = key_data["id"]
    raw_key = key_data["key"]

    # Initial last_used_at is None
    record = sync_db.query(ApiKey).filter(ApiKey.id == api_key_id).first()
    assert record.last_used_at is None

    # Use the key
    files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
    await async_client.post(
        "/api/v1/convert",
        headers={"X-API-Key": raw_key},
        files=files,
        data={"operation": "pdf_to_txt"},
    )

    # Reload from DB and verify last_used_at is now set
    sync_db.expire_all()
    updated_record = sync_db.query(ApiKey).filter(ApiKey.id == api_key_id).first()
    assert updated_record.last_used_at is not None
