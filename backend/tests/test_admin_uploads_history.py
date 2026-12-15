"""Tests for Admin All-Tools Upload History and Individual User History endpoints."""

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from app.config import settings
from app.database import create_tables
from app.models.core import AIRequest, FileStatus, JobStatus, ProcessingJob
from app.models.core import File as FileModel
from app.models.social import DownloadStatus, SocialMediaDownload
from app.services.social.social_service import TEMP_SOCIAL_DIR


@pytest.mark.asyncio
async def test_admin_upload_history_and_individual_history(
    async_client,
    sync_db,
    mock_user,
    auth_headers,
    admin_auth_headers,
):
    await create_tables()

    # Non-admin must be forbidden
    for path in (
        "/api/admin/uploads/history",
        "/api/admin/uploads/users",
        f"/api/admin/uploads/users/{mock_user.id}",
    ):
        forbidden = await async_client.get(path, headers=auth_headers)
        assert forbidden.status_code == 403

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    tag = uuid.uuid4().hex[:8]
    in_file = FileModel(
        id=f"fin_{tag}",
        user_id=mock_user.id,
        original_filename=f"contract_{tag}.pdf",
        stored_filename=f"contract_{tag}.pdf",
        storage_path=f"uploads/{mock_user.id}/contract_{tag}.pdf",
        mime_type="application/pdf",
        file_size=2048,
        file_extension="pdf",
        status=FileStatus.COMPLETED.value,
        tool_type="pdf_compress",
        category="pdf",
        is_output=False,
        created_at=now - timedelta(minutes=3),
    )
    out_file = FileModel(
        id=f"fout_{tag}",
        user_id=mock_user.id,
        original_filename=f"compressed_{tag}.pdf",
        stored_filename=f"compressed_{tag}.pdf",
        storage_path=f"outputs/{mock_user.id}/compressed_{tag}.pdf",
        mime_type="application/pdf",
        file_size=1024,
        file_extension="pdf",
        status=FileStatus.COMPLETED.value,
        tool_type="pdf_compress",
        category="pdf",
        is_output=True,
        created_at=now - timedelta(minutes=2),
    )
    guest_file = FileModel(
        id=f"fgst_{tag}",
        user_id="guest_user_id",
        original_filename=f"guest_img_{tag}.png",
        stored_filename=f"guest_img_{tag}.png",
        storage_path=f"uploads/guest/guest_img_{tag}.png",
        mime_type="image/png",
        file_size=4096,
        file_extension="png",
        status=FileStatus.UPLOADED.value,
        tool_type="image_resize",
        category="image",
        is_output=False,
        created_at=now - timedelta(minutes=1),
    )
    social_row = SocialMediaDownload(
        id=f"soc_{tag}",
        user_id=mock_user.id,
        platform="instagram",
        source_url="https://www.instagram.com/reel/C8X9L0P1234/",
        media_type="reel",
        status=DownloadStatus.COMPLETED.value,
        file_size=8192,
        filename=f"reel_{tag}.mp4",
        storage_path=f"temp/reel_{tag}.mp4",
        title="Sample Reel",
        author="@creator",
        created_at=now,
        expires_at=now + timedelta(hours=1),
    )
    ai_row = AIRequest(
        id=f"aireq_{tag}",
        user_id=mock_user.id,
        request_type="summarize",
        prompt=f"Summarize quarterly report {tag}",
        response="Summary ready",
        created_at=now,
    )
    job_row = ProcessingJob(
        id=f"job_{tag}",
        user_id=mock_user.id,
        job_type="pdf_compress",
        category="pdf",
        status=JobStatus.COMPLETED.value,
        progress=100,
        processing_time_ms=420,
        created_at=now,
    )

    records = [in_file, out_file, guest_file, social_row, ai_row, job_row]
    for rec in records:
        sync_db.add(rec)
    sync_db.commit()

    try:
        # 1. Global all-tools upload history
        all_res = await async_client.get(
            "/api/admin/uploads/history",
            params={"search": tag},
            headers=admin_auth_headers,
        )
        assert all_res.status_code == 200
        all_data = all_res.json()
        assert all_data["total"] == 5  # 3 files + 1 social + 1 AI
        assert all_data["summary"]["input_uploads"] >= 2
        assert all_data["summary"]["output_files"] >= 1
        assert all_data["summary"]["social_downloads"] >= 1
        assert all_data["summary"]["ai_runs"] >= 1

        # Filter by category=social
        social_only = await async_client.get(
            "/api/admin/uploads/history",
            params={"search": tag, "category": "social"},
            headers=admin_auth_headers,
        )
        assert social_only.status_code == 200
        assert social_only.json()["total"] == 1
        assert social_only.json()["items"][0]["tool_type"] == "social_instagram"

        # 2. Users upload summary listing
        users_res = await async_client.get(
            "/api/admin/uploads/users",
            params={"search": mock_user.email},
            headers=admin_auth_headers,
        )
        assert users_res.status_code == 200
        user_entry = next((u for u in users_res.json()["items"] if u["id"] == mock_user.id), None)
        assert user_entry is not None
        assert user_entry["total_records"] >= 5  # includes job_row

        # 3. Individual user detail history
        ind_res = await async_client.get(
            f"/api/admin/uploads/users/{mock_user.id}",
            params={"search": tag},
            headers=admin_auth_headers,
        )
        assert ind_res.status_code == 200
        ind_data = ind_res.json()
        assert ind_data["user"]["id"] == mock_user.id
        assert ind_data["stats"]["input_uploads"] >= 1
        assert ind_data["stats"]["output_files"] >= 1
        assert ind_data["stats"]["jobs_count"] >= 1
        assert ind_data["stats"]["social_downloads"] >= 1
        assert ind_data["stats"]["ai_runs"] >= 1
        assert ind_data["total"] == 5  # 2 files + 1 social + 1 ai + 1 job for mock_user

        # Guest individual history works cleanly too
        guest_res = await async_client.get(
            "/api/admin/uploads/users/guest_user_id",
            params={"search": tag},
            headers=admin_auth_headers,
        )
        assert guest_res.status_code == 200
        assert guest_res.json()["user"]["is_guest"] is True
        assert guest_res.json()["total"] == 1

        # Unknown user returns 404
        missing_res = await async_client.get(
            "/api/admin/uploads/users/nonexistent_user_xyz",
            headers=admin_auth_headers,
        )
        assert missing_res.status_code == 404
    finally:
        for rec in records:
            sync_db.delete(rec)
        sync_db.commit()


@pytest.mark.asyncio
async def test_admin_file_download_and_inline_open_modes(async_client, sync_db, admin_auth_headers, mock_user):
    await create_tables()
    tag = uuid.uuid4().hex[:8]
    pdf_rel = f"outputs/{mock_user.id}/sample_{tag}.pdf"
    html_rel = f"outputs/{mock_user.id}/unsafe_{tag}.html"
    social_name = f"clip_{tag}.mp4"

    base_dir = os.path.abspath(settings.storage_local_path)
    pdf_abs = os.path.join(base_dir, pdf_rel)
    html_abs = os.path.join(base_dir, html_rel)
    social_abs = os.path.join(TEMP_SOCIAL_DIR, social_name)
    os.makedirs(os.path.dirname(pdf_abs), exist_ok=True)
    os.makedirs(TEMP_SOCIAL_DIR, exist_ok=True)

    with open(pdf_abs, "wb") as fp:
        fp.write(b"%PDF-1.4 sample content")
    with open(html_abs, "wb") as fp:
        fp.write(b"<html><body>alert</body></html>")
    with open(social_abs, "wb") as fp:
        fp.write(b"ftypmp42")

    f_pdf = FileModel(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        original_filename=f"scanned_{tag}.pdf",
        stored_filename=f"sample_{tag}.pdf",
        storage_path=pdf_rel,
        mime_type="application/pdf",
        file_size=23,
        file_extension=".pdf",
        status=FileStatus.COMPLETED,
        tool_type="images_to_pdf",
        category="pdf",
        is_output=True,
    )
    f_html = FileModel(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        original_filename=f"snippet_{tag}.html",
        stored_filename=f"unsafe_{tag}.html",
        storage_path=html_rel,
        mime_type="text/html",
        file_size=31,
        file_extension=".html",
        status=FileStatus.COMPLETED,
        tool_type="pdf_to_html",
        category="pdf",
        is_output=True,
    )
    f_missing = FileModel(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        original_filename=f"missing_{tag}.pdf",
        stored_filename=f"missing_{tag}.pdf",
        storage_path=f"outputs/{mock_user.id}/missing_{tag}.pdf",
        mime_type="application/pdf",
        file_size=100,
        file_extension=".pdf",
        status=FileStatus.COMPLETED,
        tool_type="compress",
        category="pdf",
        is_output=True,
    )
    sync_db.add_all([f_pdf, f_html, f_missing])
    sync_db.commit()

    try:
        ind_res = await async_client.get(
            f"/api/admin/uploads/users/{mock_user.id}",
            params={"search": tag},
            headers=admin_auth_headers,
        )
        assert ind_res.status_code == 200
        by_id = {it["id"]: it for it in ind_res.json()["items"]}
        assert by_id[f_pdf.id]["file_exists"] is True
        assert by_id[f_missing.id]["file_exists"] is False

        # Default download returns attachment
        dl_res = await async_client.get(
            by_id[f_pdf.id]["download_url"],
            headers=admin_auth_headers,
        )
        assert dl_res.status_code == 200
        assert dl_res.headers.get("content-disposition", "").startswith("attachment;")
        assert dl_res.content == b"%PDF-1.4 sample content"

        # Inline Open returns inline disposition and non-blocking object-src CSP
        inline_res = await async_client.get(
            by_id[f_pdf.id]["download_url"],
            params={"inline": "1"},
            headers=admin_auth_headers,
        )
        assert inline_res.status_code == 200
        assert inline_res.headers.get("content-disposition", "").startswith("inline;")
        csp = inline_res.headers.get("content-security-policy", "")
        assert "object-src 'self'" in csp
        assert "object-src 'none'" not in csp

        # HEAD check succeeds
        head_res = await async_client.head(
            by_id[f_pdf.id]["download_url"],
            headers=admin_auth_headers,
        )
        assert head_res.status_code == 200

        # Active HTML/SVG types still force attachment even if inline=1
        unsafe_res = await async_client.get(
            by_id[f_html.id]["download_url"],
            params={"inline": "1"},
            headers=admin_auth_headers,
        )
        assert unsafe_res.status_code == 200
        assert unsafe_res.headers.get("content-disposition", "").startswith("attachment;")

        # Social media endpoint supports both attachment and inline=1
        social_dl = await async_client.get(f"/api/social/file/{social_name}")
        assert social_dl.status_code == 200
        assert social_dl.headers.get("content-disposition", "").startswith("attachment;")

        social_inline = await async_client.get(f"/api/social/file/{social_name}", params={"inline": "1"})
        assert social_inline.status_code == 200
        assert social_inline.headers.get("content-disposition", "").startswith("inline;")
    finally:
        for path in (pdf_abs, html_abs, social_abs):
            if os.path.exists(path):
                os.remove(path)
        for rec in (f_pdf, f_html, f_missing):
            sync_db.delete(rec)
        sync_db.commit()
