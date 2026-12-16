"""
ConvertXAI — GDPR Erasure, Storage Pre-flight Guard & Single-Use Token Tests
Enterprise resilience testing for storage quotas, data rights compliance, and replay resistance.
"""

import uuid
from unittest.mock import MagicMock, patch

import pytest
from app.api.gdpr import _purge_user_data
from app.database import AsyncSessionLocal
from app.models import ApiKey, User
from app.security.auth import (
    create_password_reset_token,
    decode_password_reset_token,
    hash_password,
)
from app.services.storage.storage_service import (
    LocalStorageService,
    check_storage_capacity,
)
from fastapi import HTTPException
from httpx import AsyncClient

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
    other = "uploads/other_user/keep.pdf"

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
    assert user_after.email.endswith("@convertxai.deleted")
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


# ── 5. India DPDP Act 2023 Compliance Tests (All 8 Pillars) ──────────────────


@pytest.mark.asyncio
async def test_dpdp_notice_and_consent_withdrawal(async_client: AsyncClient, auth_headers: dict):
    """Verify DPDP itemized notice, privacy contact, and granular consent + withdrawal."""
    # 1. Public DPDP notice & privacy contact info
    notice_res = await async_client.get("/api/user/dpdp-notice")
    assert notice_res.status_code == 200
    notice = notice_res.json()
    assert "Digital Personal Data Protection Act" in notice["act"]
    assert notice["children_protection"]["minimum_self_consent_age"] == 18
    assert "grievance_officer" not in notice
    assert notice["privacy_contact"]["email"] == "support@ConvertXAI.com"
    assert notice["privacy_contact"]["escalation_authority"] == "Data Protection Board of India"

    # 2. Fetch active user consent
    get_res = await async_client.get("/api/user/consent", headers=auth_headers)
    assert get_res.status_code == 200
    assert get_res.json()["analytics_consent"] is False

    # 3. Grant granular consent
    put_res = await async_client.put(
        "/api/user/consent",
        headers=auth_headers,
        json={"analytics_consent": True, "marketing_consent": True, "ai_processing_consent": True},
    )
    assert put_res.status_code == 200
    assert put_res.json()["analytics_consent"] is True
    assert put_res.json()["marketing_consent"] is True

    # 4. Withdraw all optional consents ('Permission Wapas')
    withdraw_res = await async_client.post(
        "/api/user/withdraw-consent",
        headers=auth_headers,
        json={"withdraw_analytics": True, "withdraw_marketing": True, "withdraw_ai_processing": True},
    )
    assert withdraw_res.status_code == 200
    assert withdraw_res.json()["success"] is True
    c = withdraw_res.json()["consent"]
    assert c["analytics_consent"] is False
    assert c["marketing_consent"] is False
    assert c["ai_processing_consent"] is False
    assert c["consent_withdrawn_at"] is not None


@pytest.mark.asyncio
async def test_dpdp_minor_registration_and_consent_protection(async_client: AsyncClient):
    """Verify <18 age gate requires verifiable guardian consent and strictly locks tracking off."""
    base_pwd = "StrongPass@2026!"

    # Unverified minor must be blocked
    unverified_res = await async_client.post(
        "/api/auth/register",
        json={
            "email": f"minor_bad_{uuid.uuid4().hex[:6]}@example.com",
            "username": f"minorbad_{uuid.uuid4().hex[:6]}",
            "password": base_pwd,
            "dpdp_consent": True,
            "age_group": "minor_unverified",
        },
    )
    assert unverified_res.status_code == 400
    assert "Data Protection Act Section 9" in unverified_res.json()["detail"]
    assert "DPDP" not in unverified_res.json()["detail"]

    # Explicit non-consent must be blocked
    noconsent_res = await async_client.post(
        "/api/auth/register",
        json={
            "email": f"noconsent_{uuid.uuid4().hex[:6]}@example.com",
            "username": f"noconsent_{uuid.uuid4().hex[:6]}",
            "password": base_pwd,
            "dpdp_consent": False,
            "age_group": "adult",
        },
    )
    assert noconsent_res.status_code == 400
    assert "Data Protection Act" in noconsent_res.json()["detail"]
    assert "DPDP" not in noconsent_res.json()["detail"]

    # Minor WITH guardian succeeds, and tracking/analytics stays strictly False even if requested True
    minor_email = f"minor_ok_{uuid.uuid4().hex[:6]}@example.com"
    minor_user = f"minorok_{uuid.uuid4().hex[:6]}"
    ok_res = await async_client.post(
        "/api/auth/register",
        json={
            "email": minor_email,
            "username": minor_user,
            "password": base_pwd,
            "dpdp_consent": True,
            "age_group": "minor_with_guardian",
            "guardian_name": "Parent Name",
            "guardian_email": f"guardian_{uuid.uuid4().hex[:6]}@example.com",
            "guardian_consent": True,
            "analytics_consent": True,
            "marketing_consent": True,
        },
    )
    assert ok_res.status_code == 201
    u_data = ok_res.json()
    assert u_data["is_minor_account"] is True
    assert u_data["guardian_consent_verified"] is True
    assert u_data["age_confirmed_18_plus"] is False
    assert u_data["analytics_consent"] is False
    assert u_data["marketing_consent"] is False

    # Minor cannot later enable analytics tracking
    login_res = await async_client.post(
        "/api/auth/login",
        data={"username": minor_email, "password": base_pwd},
    )
    assert login_res.status_code == 200
    minor_token = login_res.json()["access_token"]
    minor_headers = {"Authorization": f"Bearer {minor_token}"}

    enable_res = await async_client.put(
        "/api/user/consent",
        headers=minor_headers,
        json={"analytics_consent": True},
    )
    assert enable_res.status_code == 400
    assert "Data Protection Act Section 9(3)" in enable_res.json()["detail"]
    assert "DPDP" not in enable_res.json()["detail"]


@pytest.mark.asyncio
async def test_dpdp_ai_consent_withdrawal_blocks_ai_and_restores_on_re_enable(async_client, sync_db):
    """Withdrawing ai_processing_consent immediately blocks AI endpoints (403) until re-enabled."""
    import uuid

    from app.models.core import User

    uid = str(uuid.uuid4())
    email = f"dpdp_ai_{uid[:8]}@example.com"
    pwd = "StrongPassword@2026!"
    sync_db.add(
        User(
            id=uid,
            email=email,
            username=f"dpdp_ai_{uid[:8]}",
            hashed_password=hash_password(pwd),
            full_name="DPDP AI User",
            is_active=True,
            is_email_verified=True,
            ai_processing_consent=True,
        )
    )
    sync_db.commit()

    login_res = await async_client.post("/api/auth/login", data={"username": email, "password": pwd})
    assert login_res.status_code == 200
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    withdraw_res = await async_client.post(
        "/api/user/withdraw-consent",
        headers=headers,
        json={"withdraw_ai_processing": True, "withdraw_analytics": True, "withdraw_marketing": True},
    )
    assert withdraw_res.status_code == 200
    assert withdraw_res.json()["consent"]["ai_processing_consent"] is False

    blocked_res = await async_client.post(
        "/api/ai/chat",
        headers=headers,
        json={"messages": [{"role": "user", "content": "Hello"}]},
    )
    assert blocked_res.status_code == 403
    assert blocked_res.json()["error_code"] == "AI_CONSENT_WITHDRAWN"

    restore_res = await async_client.put(
        "/api/user/consent",
        headers=headers,
        json={"ai_processing_consent": True},
    )
    assert restore_res.status_code == 200
    assert restore_res.json()["ai_processing_consent"] is True


@pytest.mark.asyncio
async def test_dpdp_student_careers_stats_and_admin_overview(
    async_client, auth_headers, admin_auth_headers, sample_png_bytes
):
    """Verify DPDP rules across Student ID, Careers minor/erasure, DNT stats, and Admin privacy overview."""
    import io

    import fitz

    # Student ID rejects explicit non-consent and unconsented minor
    stu_rej = await async_client.post(
        "/api/student/verify-id",
        headers=auth_headers,
        data={
            "student_name": "Test Student",
            "college_name": "IIT Hyderabad",
            "student_id_number": "22CS101",
            "dpdp_consent": "false",
        },
        files={"file": ("id.png", sample_png_bytes, "image/png")},
    )
    assert stu_rej.status_code == 400

    stu_minor = await async_client.post(
        "/api/student/verify-id",
        headers=auth_headers,
        data={
            "student_name": "Minor Student",
            "college_name": "Junior College",
            "student_id_number": "JR2026",
            "dpdp_consent": "true",
            "is_under_18": "true",
        },
        files={"file": ("id.png", sample_png_bytes, "image/png")},
    )
    assert stu_minor.status_code == 400
    assert "Data Protection Act Section 9" in stu_minor.json()["detail"]
    assert "DPDP" not in stu_minor.json()["detail"]

    # Careers postings include itemized DPDP notice
    postings_res = await async_client.get("/api/careers/postings")
    assert postings_res.status_code == 200
    assert "grievance_officer_email" not in postings_res.json()["dpdp_notice"]
    assert postings_res.json()["dpdp_notice"]["privacy_contact_email"] == "support@ConvertXAI.com"
    posting_id = postings_res.json()["postings"][0]["id"]

    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(fitz.Point(50, 72), "Resume Candidate Experience Education Skills", fontsize=12)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    pdf_bytes = buf.getvalue()

    common_form = {
        "posting_id": posting_id,
        "full_name": "DPDP Applicant",
        "email": "dpdp.candidate@example.com",
        "phone": "+91 98765 00001",
        "city_location": "Hyderabad",
        "tenth_school": "High School",
        "tenth_year": "2020",
        "tenth_percentage": "90",
        "twelfth_college": "Junior College",
        "twelfth_year": "2022",
        "twelfth_percentage": "91",
        "current_program": "B.Tech / B.E.",
        "current_college_name": "JNTU Hyderabad",
        "graduation_year": "2026",
        "current_cgpa": "8.5",
        "id_type": "PAN Card",
        "id_number": "DPDPA1234F",
    }

    car_rej = await async_client.post(
        "/api/careers/apply",
        data={**common_form, "date_of_birth": "2003-05-14", "dpdp_consent": "false"},
        files={
            "resume": ("resume.pdf", pdf_bytes, "application/pdf"),
            "id_document": ("id.png", sample_png_bytes, "image/png"),
        },
    )
    assert car_rej.status_code == 400

    # Minor DOB without guardian consent rejected under DPDP Sec. 9
    car_minor = await async_client.post(
        "/api/careers/apply",
        data={**common_form, "date_of_birth": "2010-05-14", "dpdp_consent": "true"},
        files={
            "resume": ("resume.pdf", pdf_bytes, "application/pdf"),
            "id_document": ("id.png", sample_png_bytes, "image/png"),
        },
    )
    assert car_minor.status_code == 400
    assert "Data Protection Act Section 9" in car_minor.json()["detail"]
    assert "DPDP" not in car_minor.json()["detail"]

    # Valid adult application followed by DPDP self-service withdrawal & erasure
    car_ok = await async_client.post(
        "/api/careers/apply",
        data={**common_form, "date_of_birth": "2003-05-14", "dpdp_consent": "true"},
        files={
            "resume": ("resume.pdf", pdf_bytes, "application/pdf"),
            "id_document": ("id.png", sample_png_bytes, "image/png"),
        },
    )
    assert car_ok.status_code == 201
    app_code = car_ok.json()["application"]["application_code"]

    w_res = await async_client.post(
        "/api/careers/withdraw",
        json={"application_code": app_code, "email": "dpdp.candidate@example.com"},
    )
    assert w_res.status_code == 200
    assert w_res.json()["success"] is True

    track_after = await async_client.get(
        "/api/careers/track",
        params={"application_code": app_code, "email": "dpdp.candidate@example.com"},
    )
    assert track_after.status_code == 404

    # DNT signal honored on telemetry endpoint
    dnt_res = await async_client.post(
        "/api/stats/event",
        headers={"DNT": "1"},
        json={"event": "page_view", "session_id": "dnt-test-session"},
    )
    assert dnt_res.status_code == 200
    assert dnt_res.json()["status"] == "ignored_privacy_signal"

    # Admin DPDP compliance overview blocked for normal user, allowed for admin
    assert (await async_client.get("/api/admin/privacy/dpdp-overview", headers=auth_headers)).status_code == 403
    ov_res = await async_client.get("/api/admin/privacy/dpdp-overview", headers=admin_auth_headers)
    assert ov_res.status_code == 200
    assert "grievance_officer_email" not in ov_res.json()
    assert ov_res.json()["privacy_contact_email"] == "support@ConvertXAI.com"
    assert "summary" in ov_res.json()
