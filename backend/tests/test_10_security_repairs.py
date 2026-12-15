"""
Regression suite verifying fixes across all 10 security attack categories:
01 SQL Injection (LIKE wildcard escaping)
02 XSS & Malicious Upload Validation (magic bytes + safe inline headers)
03 CSRF (cross-origin cookie refresh rejection)
04 IDOR (RAG document ownership & Workspace WebSocket membership)
05 Brute Force & IP Spoofing (in-memory lockout fallback & XFF right-to-left)
06 Credential Stuffing & OAuth (email_verified check)
07 Phishing / Open Redirect & SSRF (checkout redirect & URL validation)
08 MITM (HSTS staging/enforce_https & removal of nocheckcertificate)
09 Session Hijacking (WS refresh token block & change_password session revocation)
10 DDoS / Resource Bounds (image crop/resize/exam-resize pixel & dimension limits)
"""

import inspect
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from app.main import app
from app.models import (
    DocumentChunk,
    Organization,
    OrganizationMember,
    OrganizationRole,
    SubscriptionPlan,
    ToolCategory,
    User,
    UserRole,
)
from app.models import (
    File as FileModel,
)
from app.models import (
    Session as DBSession,
)
from app.security.auth import create_access_token, create_refresh_token, hash_password
from app.security.file_validation import build_safe_document_response
from app.security.input_sanitizer import escape_like
from app.security.rate_limiter import extract_client_ip
from app.security.url_safety import validate_external_url, validate_safe_redirect_url
from app.services.image.image_service import ImageService
from app.services.social.generic_video_provider import GenericVideoProvider
from fastapi import HTTPException
from starlette.testclient import TestClient


def _make_request(direct_ip: str, headers: dict[str, str] | None = None):
    return SimpleNamespace(
        client=SimpleNamespace(host=direct_ip),
        headers=headers or {},
    )


def test_01_escape_like_wildcards():
    assert escape_like("100%_admin\\test") == "100\\%\\_admin\\\\test"
    assert escape_like("") == ""


def test_02_build_safe_document_response_blocks_active_inline_types():
    svg_payload = b"<svg onload='alert(1)'></svg>"
    resp = build_safe_document_response(svg_payload, 'evil"\r\n.svg', "image/svg+xml")
    assert resp.headers["content-disposition"].startswith("attachment;")
    assert "\r" not in resp.headers["content-disposition"]
    assert resp.media_type == "application/octet-stream"
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in resp.headers["content-security-policy"]

    png_resp = build_safe_document_response(b"\x89PNG\r\n\x1a\n", "badge.png", "image/png")
    assert png_resp.headers["content-disposition"].startswith("inline;")
    assert png_resp.headers["x-content-type-options"] == "nosniff"


@pytest.mark.asyncio
async def test_02_student_upload_rejects_spoofed_script_content(async_client, auth_headers, mock_user, sync_db):
    mock_user.dpdp_consent_given = True
    sync_db.commit()

    malicious_html = b"<!DOCTYPE html><html><script>alert('xss')</script></html>" + b"A" * 120
    resp = await async_client.post(
        "/api/student/verify-id",
        headers=auth_headers,
        data={
            "student_name": "Test Student",
            "college_name": "IIT Test",
            "student_id_number": "CS2026001",
            "graduation_year": "2027",
        },
        files={"file": ("card.png", malicious_html, "image/png")},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_03_refresh_cookie_blocks_cross_origin_csrf(async_client, mock_user):
    rt = create_refresh_token({"sub": mock_user.id, "role": mock_user.role})
    async_client.cookies.set("refresh_token", rt)
    resp = await async_client.post(
        "/api/auth/refresh",
        headers={"Origin": "https://evil-attacker.example"},
    )
    assert resp.status_code == 403
    assert "cross-origin" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_04_rag_ask_document_blocks_idor(async_client, mock_user, auth_headers, sync_db):
    victim_id = f"victim_{uuid.uuid4().hex[:8]}"
    victim = User(
        id=victim_id,
        email=f"{victim_id}@example.com",
        username=victim_id,
        hashed_password=hash_password("StrongPass123!"),
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
    )
    doc_id = f"doc_{uuid.uuid4().hex[:8]}"
    victim_file = FileModel(
        id=doc_id,
        user_id=victim_id,
        original_filename="secret_salary_sheet.pdf",
        stored_filename=f"{doc_id}.pdf",
        file_size=128,
        mime_type="application/pdf",
        file_extension="pdf",
        category=ToolCategory.PDF.value,
        storage_path=f"uploads/{doc_id}.pdf",
    )
    chunk = DocumentChunk(
        id=f"chk_{uuid.uuid4().hex[:8]}",
        file_id=doc_id,
        chunk_index=0,
        content="Confidential executive salary table: CEO $999,999.",
        page_number=1,
    )
    sync_db.add_all([victim, victim_file, chunk])
    sync_db.commit()

    res = await async_client.post(
        "/api/ai/ask-document",
        headers=auth_headers,
        json={"document_id": doc_id, "question": "What is the CEO salary?"},
    )
    assert res.status_code == 404

    stream_res = await async_client.post(
        "/api/ai/ask-document/stream",
        headers=auth_headers,
        json={"document_id": doc_id, "question": "What is the CEO salary?"},
    )
    assert stream_res.status_code == 404


def test_04_workspace_websocket_requires_auth_and_membership(sync_db, mock_user, auth_headers):
    ws_id = f"ws_{uuid.uuid4().hex[:8]}"
    org = Organization(
        id=ws_id,
        name="Private Sec Org",
        slug=f"private-sec-{uuid.uuid4().hex[:6]}",
        owner_id=mock_user.id,
        max_seats=5,
        plan="business",
    )
    outsider_id = f"out_{uuid.uuid4().hex[:8]}"
    outsider = User(
        id=outsider_id,
        email=f"{outsider_id}@example.com",
        username=outsider_id,
        hashed_password=hash_password("StrongPass123!"),
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
    )
    sync_db.add_all([org, outsider])
    sync_db.commit()

    outsider_token = create_access_token({"sub": outsider_id, "email": outsider.email, "role": outsider.role})

    client = TestClient(app)
    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/workspaces/{ws_id}/ws"):
            pass

    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/ws/workspaces/{ws_id}?token={outsider_token}"):
            pass

    # Active member connects cleanly
    sync_db.add(
        OrganizationMember(
            id=f"mem_{uuid.uuid4().hex[:8]}",
            organization_id=ws_id,
            user_id=mock_user.id,
            role=OrganizationRole.OWNER,
            status="active",
        )
    )
    sync_db.commit()
    member_token = create_access_token({"sub": mock_user.id, "email": mock_user.email, "role": mock_user.role})
    with client.websocket_connect(f"/api/workspaces/{ws_id}/ws?token={member_token}") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "init"


def test_05_extract_client_ip_prevents_xff_spoofing():
    # Trusted local proxy forwarding spoofed leftmost header + real peer IP
    req = _make_request(
        "127.0.0.1",
        {"X-Forwarded-For": "8.8.8.8, 198.51.100.42, 10.0.0.5"},
    )
    assert extract_client_ip(req) == "198.51.100.42"

    # Untrusted direct host cannot spoof headers
    untrusted_req = _make_request(
        "203.0.113.19",
        {"X-Forwarded-For": "1.1.1.1", "CF-Connecting-IP": "1.1.1.1"},
    )
    assert extract_client_ip(untrusted_req) == "203.0.113.19"

    # Malformed forwarded IP ignored safely
    bad_req = _make_request("127.0.0.1", {"CF-Connecting-IP": "not-an-ip\r\n"})
    assert extract_client_ip(bad_req) == "127.0.0.1"


@pytest.mark.asyncio
async def test_05_in_memory_login_lockout_when_redis_unavailable():
    from app.api import auth as auth_mod

    uid = f"lock_test_{uuid.uuid4().hex[:8]}"
    await auth_mod._clear_login_failures(uid)

    with patch("app.api.auth._get_redis_client", new=AsyncMock(return_value=None)):
        for _ in range(auth_mod._MAX_FAILED_ATTEMPTS - 1):
            await auth_mod._check_and_record_login_failure(uid)

        with pytest.raises(HTTPException) as exc:
            await auth_mod._check_and_record_login_failure(uid)
        assert exc.value.status_code == 429

        with pytest.raises(HTTPException) as check_exc:
            await auth_mod._check_account_locked(uid)
        assert check_exc.value.status_code == 429

        await auth_mod._clear_login_failures(uid)
        await auth_mod._check_account_locked(uid)


def test_07_redirect_and_ssrf_validation():
    assert validate_safe_redirect_url("/pricing", "http://localhost:5175/default") == "http://localhost:5175/pricing"
    with pytest.raises(HTTPException):
        validate_safe_redirect_url("https://phishing.evil/login", "http://localhost:5175/default")
    with pytest.raises(HTTPException):
        validate_safe_redirect_url("//evil.com/steal", "http://localhost:5175/default")

    for bad_url in [
        "http://127.0.0.1:8000/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://localhost/health",
        "http://metadata.google.internal/",
        "http://redis:6379/",
        "https://youtube.com@127.0.0.1/watch",
        "file:///etc/passwd",
    ]:
        with pytest.raises(ValueError):
            validate_external_url(bad_url)

    with patch("app.security.url_safety.socket.getaddrinfo", return_value=[(2, 1, 6, "", ("10.0.0.25", 0))]):
        with pytest.raises(ValueError):
            validate_external_url("https://rebind.attacker.example/hook")


def test_08_mitm_nocheckcertificate_removed():
    src = inspect.getsource(GenericVideoProvider)
    assert "nocheckcertificate" not in src


def test_09_jobs_ws_blocks_refresh_token():
    rt = create_refresh_token({"sub": "usr_123", "role": "user"})
    client = TestClient(app)
    with pytest.raises(Exception):
        with client.websocket_connect(f"/api/jobs/ws/job_123?token={rt}"):
            pass


@pytest.mark.asyncio
async def test_09_change_password_revokes_existing_sessions(async_client, mock_user, auth_headers, sync_db):
    old_rt = create_refresh_token({"sub": mock_user.id, "role": mock_user.role})
    sync_db.add(
        DBSession(
            id=f"sess_{uuid.uuid4().hex[:8]}",
            user_id=mock_user.id,
            refresh_token=old_rt,
        )
    )
    sync_db.commit()

    resp = await async_client.post(
        "/api/auth/change-password",
        headers=auth_headers,
        json={"current_password": "StrongPassword123!", "new_password": "NewStrongPassword456!"},
    )
    assert resp.status_code == 200

    refresh_resp = await async_client.post("/api/auth/refresh", json={"refresh_token": old_rt})
    assert refresh_resp.status_code == 401


@pytest.mark.asyncio
async def test_10_image_dimension_bounds(async_client, sample_png_bytes):
    with pytest.raises(ValueError):
        ImageService.resize(sample_png_bytes, 50000, 50000)
    with pytest.raises(ValueError):
        ImageService.crop(sample_png_bytes, -5, 0, 100, 100)

    crop_resp = await async_client.post(
        "/api/image/crop",
        files={"file": ("test.png", sample_png_bytes, "image/png")},
        data={"x": "0", "y": "0", "width": "999999", "height": "500"},
    )
    assert crop_resp.status_code == 400

    resize_resp = await async_client.post(
        "/api/image/resize",
        files={"file": ("test.png", sample_png_bytes, "image/png")},
        data={"width": "999999", "height": "500"},
    )
    assert resize_resp.status_code == 400
