"""
ConvertXAI — Unified MongoDB GridFS Tool File Persistence Tests
Tests metadata + GridFS binary storage across storage wrapper, ORM hooks,
PDF/Image/OCR/Files tools, and GridFS download fallback.
"""

import io
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import fitz
import pytest
from app.config import settings
from app.database_mongo import AsyncIOMotorClient, check_mongo_health, get_mongo_db, init_mongo_indexes
from app.main import app
from app.models.core import File as FileModel
from app.models.core import FileStatus, ToolCategory
from app.services.storage.storage_service import generate_storage_path, storage
from app.services.tool_file_mongo import (
    TOOL_FILES_COLLECTION,
    TOOL_FILES_FS_BUCKET,
    ToolFileRepository,
    _circuit_breaker,
    flush_pending_mongo_syncs,
)
from httpx import ASGITransport, AsyncClient
from PIL import Image

pytestmark = pytest.mark.skipif(
    not settings.mongodb_url or settings.mongodb_url.startswith("REPLACE_WITH") or AsyncIOMotorClient is None,
    reason="Motor / MongoDB driver not installed or MONGODB_URL not configured",
)


def _sample_pdf_bytes(text: str = "ConvertX AI MongoDB GridFS Integration Test") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def _sample_png_bytes(width: int = 120, height: int = 80) -> bytes:
    img = Image.new("RGB", (width, height), color=(24, 118, 210))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(autouse=True)
async def _ensure_mongo_online():
    health = await check_mongo_health()
    if not health.get("connected"):
        pytest.skip(f"MongoDB Atlas unreachable: {health.get('error', 'offline')}")
    await init_mongo_indexes()


@pytest.mark.asyncio
async def test_tool_file_repository_gridfs_roundtrip_and_dedup():
    uid = f"mongo_test_{uuid.uuid4().hex[:8]}"
    path = f"outputs/{uid}/large_payload.bin"
    payload = os.urandom(600 * 1024)  # >512KB multi-chunk GridFS check

    try:
        saved = await ToolFileRepository.save_tool_file(
            storage_path=path,
            file_bytes=payload,
            user_id=uid,
            file_id=f"fid_{uid}",
            original_filename="report_output.pdf",
            mime_type="application/pdf",
            tool_type="compress",
            category="pdf",
            is_output=True,
        )
        assert saved is not None
        assert saved["user_id"] == uid
        assert saved["tool_type"] == "compress"
        assert saved["file_size"] == len(payload)
        first_gridfs_id = saved["gridfs_id"]
        assert first_gridfs_id

        # Re-saving identical bytes reuses existing GridFS blob
        saved_again = await ToolFileRepository.save_tool_file(
            storage_path=path,
            file_bytes=payload,
            mime_type="application/pdf",
            source="storage",
        )
        assert saved_again is not None
        assert saved_again["gridfs_id"] == first_gridfs_id
        # Storage-level call preserves enriched ORM metadata
        assert saved_again["tool_type"] == "compress"
        assert saved_again["original_filename"] == "report_output.pdf"

        fetched = await ToolFileRepository.get_file_bytes_by_path(path)
        assert fetched == payload

        listed = await ToolFileRepository.list_user_files(uid, tool_type="compress", is_output=True)
        assert len(listed) == 1
        assert listed[0]["id"] == f"fid_{uid}"
    finally:
        await ToolFileRepository.delete_by_prefix(f"outputs/{uid}")


@pytest.mark.asyncio
async def test_storage_wrapper_mirrors_and_falls_back_to_gridfs():
    uid = f"storage_fb_{uuid.uuid4().hex[:8]}"
    rel_path = generate_storage_path(uid, "fallback_check.txt", "outputs")
    content = b"MongoDB GridFS resilience test payload " * 20

    try:
        stored = await storage.upload(content, rel_path, "text/plain")
        assert stored == rel_path

        local_full = Path(settings.storage_local_path).resolve() / rel_path
        assert local_full.is_file()

        # Remove only the local disk copy to verify transparent GridFS fallback
        local_full.unlink()
        assert not local_full.is_file()

        assert await storage.exists(rel_path) is True
        downloaded = await storage.download(rel_path)
        assert downloaded == content

        deleted = await storage.delete(rel_path)
        assert deleted is True
        assert await ToolFileRepository.exists_by_path(rel_path) is False
    finally:
        await storage.delete(rel_path)


def test_sync_storage_and_orm_commit_persist_to_mongo(sync_db, mock_user):
    rel_path = generate_storage_path(mock_user.id, "worker_sync_out.pdf", "outputs")
    payload = _sample_pdf_bytes("Worker Sync Output")
    local_full = Path(settings.storage_local_path).resolve() / rel_path

    try:
        storage.upload_sync(payload, rel_path, "application/pdf")
        assert ToolFileRepository.get_file_bytes_by_path_sync(rel_path) == payload

        file_row = FileModel(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            original_filename="worker_sync_out.pdf",
            stored_filename="worker_sync_out.pdf",
            storage_path=rel_path,
            mime_type="application/pdf",
            file_size=len(payload),
            file_extension=".pdf",
            status=FileStatus.COMPLETED.value,
            tool_type="worker_compress",
            category=ToolCategory.PDF.value,
            is_output=True,
        )
        sync_db.add(file_row)
        sync_db.commit()

        from app.database_mongo import get_sync_mongo_db

        sync_mdb = get_sync_mongo_db()
        assert sync_mdb is not None
        doc = sync_mdb[TOOL_FILES_COLLECTION].find_one({"storage_path": rel_path})
        assert doc is not None
        assert doc["id"] == file_row.id
        assert doc["tool_type"] == "worker_compress"
        assert doc["is_output"] is True
        assert sync_mdb[f"{TOOL_FILES_FS_BUCKET}.files"].find_one({"_id": doc["gridfs_id"]}) is not None
    finally:
        if local_full.is_file():
            local_full.unlink()
        from app.database_mongo import get_sync_mongo_db

        sync_mdb = get_sync_mongo_db()
        if sync_mdb is not None:
            doc = sync_mdb[TOOL_FILES_COLLECTION].find_one({"storage_path": rel_path})
            if doc:
                sync_mdb[TOOL_FILES_COLLECTION].delete_one({"_id": doc["_id"]})
                sync_mdb[f"{TOOL_FILES_FS_BUCKET}.files"].delete_one({"_id": doc["gridfs_id"]})
                sync_mdb[f"{TOOL_FILES_FS_BUCKET}.chunks"].delete_many({"files_id": doc["gridfs_id"]})


@pytest.mark.asyncio
async def test_api_upload_download_fallback_and_delete(mock_user, user_token):
    pdf_bytes = _sample_pdf_bytes("Uploaded Vault File Test")
    headers = {"Authorization": f"Bearer {user_token}"}
    uploaded_id = None

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/files/upload",
                headers=headers,
                files={"file": ("vault_doc.pdf", pdf_bytes, "application/pdf")},
            )
            assert resp.status_code == 200, resp.text
            body = resp.json()
            uploaded_id = body["id"]
            await flush_pending_mongo_syncs()

            meta = await ToolFileRepository.get_metadata(file_id=uploaded_id)
            assert meta is not None
            assert meta["original_filename"] == "vault_doc.pdf"
            assert meta["user_id"] == mock_user.id

            # Delete local disk copy and confirm GET /download streams from MongoDB GridFS
            local_path = Path(settings.storage_local_path).resolve() / meta["storage_path"]
            if local_path.is_file():
                local_path.unlink()

            dl_resp = await client.get(f"/api/files/download/{uploaded_id}", headers=headers)
            assert dl_resp.status_code == 200
            assert dl_resp.content == pdf_bytes

            # Delete via API and ensure MongoDB metadata + GridFS are purged
            del_resp = await client.delete(f"/api/files/{uploaded_id}", headers=headers)
            assert del_resp.status_code == 200
            await flush_pending_mongo_syncs()
            assert await ToolFileRepository.get_metadata(file_id=uploaded_id) is None
    finally:
        await ToolFileRepository.delete_by_prefix(f"uploads/{mock_user.id}")


@pytest.mark.asyncio
async def test_pdf_image_and_ocr_tools_save_files_to_mongo(mock_user, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    pdf_bytes = _sample_pdf_bytes("Compress & OCR Tool MongoDB Test")
    png_bytes = _sample_png_bytes(160, 120)

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # 1. PDF Compress tool
            pdf_resp = await client.post(
                "/api/pdf/compress",
                headers=headers,
                files={"file": ("sample_tool.pdf", pdf_bytes, "application/pdf")},
                data={"quality": "75"},
            )
            assert pdf_resp.status_code == 200, pdf_resp.text
            await flush_pending_mongo_syncs()
            pdf_out_id = pdf_resp.json()["output_file_id"]
            pdf_meta = await ToolFileRepository.get_metadata(file_id=pdf_out_id)
            assert pdf_meta is not None
            assert pdf_meta["tool_type"] == "compress"
            assert pdf_meta["is_output"] is True
            assert (await ToolFileRepository.get_file_bytes_by_id(pdf_out_id) or b"").startswith(b"%PDF")

            # 2. Image Crop tool
            img_resp = await client.post(
                "/api/image/crop",
                headers=headers,
                files={"file": ("sample_crop.png", png_bytes, "image/png")},
                data={"x": "0", "y": "0", "width": "80", "height": "60"},
            )
            assert img_resp.status_code == 200, img_resp.text
            await flush_pending_mongo_syncs()
            img_out_id = img_resp.json()["output_file_id"]
            img_meta = await ToolFileRepository.get_metadata(file_id=img_out_id)
            assert img_meta is not None
            assert img_meta["tool_type"] == "crop"
            assert img_meta["category"] == "image"
            assert await ToolFileRepository.get_file_bytes_by_id(img_out_id) is not None
            user_images = await ToolFileRepository.list_user_files(mock_user.id, category="image")
            assert any(
                item.get("original_filename") == "sample_crop.png" and not item.get("is_output") for item in user_images
            )

            # 3. OCR DOCX Export tool
            ocr_resp = await client.post(
                "/api/ocr/extract",
                headers=headers,
                files={"file": ("ocr_input.pdf", pdf_bytes, "application/pdf")},
                data={"language": "eng", "output_format": "docx"},
            )
            assert ocr_resp.status_code == 200, ocr_resp.text
            await flush_pending_mongo_syncs()
            ocr_storage_path = ocr_resp.headers.get("x-storage-path")
            assert ocr_storage_path
            ocr_meta = await ToolFileRepository.get_metadata(storage_path=ocr_storage_path)
            assert ocr_meta is not None
            assert ocr_meta["tool_type"] == "ocr_docx"
            assert ocr_meta["category"] == "ocr"
            assert await ToolFileRepository.get_file_bytes_by_path(ocr_storage_path) == ocr_resp.content

            # 4. AI Classify file tool
            ai_resp = await client.post(
                "/api/ai/classify",
                headers=headers,
                files={
                    "file": ("contract_sample.txt", b"Service Agreement between Alpha Corp and Beta LLC.", "text/plain")
                },
            )
            assert ai_resp.status_code == 200, ai_resp.text
            ai_files = await ToolFileRepository.list_user_files(mock_user.id, tool_type="classify")
            assert len(ai_files) >= 1
            assert ai_files[0]["original_filename"] == "contract_sample.txt"
    finally:
        for prefix in (f"uploads/{mock_user.id}", f"outputs/{mock_user.id}"):
            await ToolFileRepository.delete_by_prefix(prefix)
            local_dir = Path(settings.storage_local_path).resolve() / prefix
            if local_dir.is_dir():
                for item in local_dir.rglob("*"):
                    if item.is_file():
                        item.unlink(missing_ok=True)


@pytest.mark.asyncio
async def test_storage_division_oversized_file_stays_local_without_failing(monkeypatch):
    """Files exceeding mongo_max_file_bytes stay local-only while saving metadata cleanly."""
    uid = f"div_size_{uuid.uuid4().hex[:8]}"
    rel_path = generate_storage_path(uid, "big_video_clip.mp4", "outputs")
    payload = b"V" * 2048  # 2 KB > temporary 1 KB Mongo threshold

    monkeypatch.setattr(settings, "mongo_max_file_bytes", 1024)
    try:
        stored = await storage.upload(payload, rel_path, "video/mp4")
        assert stored == rel_path
        assert await storage.download(rel_path) == payload

        meta = await ToolFileRepository.get_metadata(storage_path=rel_path)
        assert meta is not None
        assert meta["storage_tier"] == "local"
        assert meta.get("gridfs_id") is None
        assert meta["ttl_exempt"] is False
        assert meta.get("expires_at") is not None
    finally:
        await storage.delete(rel_path)


@pytest.mark.asyncio
async def test_storage_division_quota_reclaim_and_lru_eviction(monkeypatch):
    """When MongoDB total GridFS budget is tight, LRU eviction frees space or degrades cleanly to local."""
    uid = f"div_lru_{uuid.uuid4().hex[:8]}"
    p1 = generate_storage_path(uid, "old_item.bin", "outputs")
    p2 = generate_storage_path(uid, "new_item.bin", "outputs")
    data1 = b"A" * 1200
    data2 = b"B" * 1200

    try:
        # Store first item in hybrid GridFS
        d1 = await ToolFileRepository.save_tool_file(p1, data1, user_id=uid, category="pdf")
        assert d1 is not None and d1.get("gridfs_id") is not None

        # Backdate p1 so LRU targets it first; force tight total cap below 2400 bytes
        mdb = get_mongo_db()
        assert mdb is not None
        await mdb[TOOL_FILES_COLLECTION].update_one(
            {"storage_path": p1},
            {"$set": {"updated_at": datetime.now(timezone.utc) - timedelta(minutes=30)}},
        )
        monkeypatch.setattr(settings, "mongo_max_total_bytes", 1500)

        stored = await storage.upload(data2, p2, "application/octet-stream")
        assert stored == p2
        assert await storage.download(p2) == data2

        d1_after = await ToolFileRepository.get_metadata(storage_path=p1)
        d2_after = await ToolFileRepository.get_metadata(storage_path=p2)
        assert d1_after is not None and d2_after is not None
        # Either p1's GridFS blob was evicted to local-only or p2 degraded gracefully to local-only
        assert d1_after["storage_tier"] == "local" or d2_after["storage_tier"] == "local"
    finally:
        await storage.delete(p1)
        await storage.delete(p2)


@pytest.mark.asyncio
async def test_circuit_breaker_keeps_pdf_convert_working_if_mongo_fails(mock_user, user_token, monkeypatch):
    """Even when MongoDB raises timeouts/failures, tool conversions never fail."""
    from motor.motor_asyncio import AsyncIOMotorGridFSBucket

    _circuit_breaker.reset()

    async def _failing_upload(*args, **kwargs):
        raise RuntimeError("Simulated MongoDB Atlas outage")

    monkeypatch.setattr(AsyncIOMotorGridFSBucket, "upload_from_stream", _failing_upload)

    uid = f"cb_{uuid.uuid4().hex[:8]}"
    # 3 consecutive failures open the circuit breaker
    for i in range(3):
        res = await ToolFileRepository.save_tool_file(
            f"uploads/{uid}/fail_{i}.txt",
            b"payload",
            user_id=uid,
            category="pdf",
        )
        assert res is None
    assert _circuit_breaker.is_open() is True

    # Real PDF compress endpoint must still succeed cleanly using local storage
    pdf_bytes = _sample_pdf_bytes("Resilience During Mongo Outage")
    headers = {"Authorization": f"Bearer {user_token}"}
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp = await client.post(
                "/api/pdf/compress",
                headers=headers,
                files={"file": ("resilient.pdf", pdf_bytes, "application/pdf")},
                data={"quality": "75"},
            )
            assert resp.status_code == 200, resp.text
            out_id = resp.json()["output_file_id"]
            dl = await client.get(f"/api/files/download/{out_id}", headers=headers)
            assert dl.status_code == 200
            assert dl.content.startswith(b"%PDF")
    finally:
        _circuit_breaker.reset()
        for prefix in (f"uploads/{mock_user.id}", f"outputs/{mock_user.id}"):
            local_dir = Path(settings.storage_local_path).resolve() / prefix
            if local_dir.is_dir():
                for item in local_dir.rglob("*"):
                    if item.is_file():
                        item.unlink(missing_ok=True)


@pytest.mark.asyncio
async def test_two_hour_expiry_pruner_and_orphan_gridfs_cleanup():
    """Verify >2h files + GridFS chunks + TTL-orphaned GridFS blobs purge cleanly while avatars remain."""
    uid = f"ttl_{uuid.uuid4().hex[:8]}"
    ephemeral_path = f"outputs/{uid}/expired_doc.pdf"
    orphan_path = f"outputs/{uid}/ttl_orphan.pdf"
    avatar_path = f"avatars/{uid}_profile.png"
    pdf_payload = _sample_pdf_bytes("Expired 2h Document")
    png_payload = _sample_png_bytes(64, 64)

    try:
        d_exp = await ToolFileRepository.save_tool_file(
            ephemeral_path, pdf_payload, user_id=uid, tool_type="compress", category="pdf", is_output=True
        )
        d_orp = await ToolFileRepository.save_tool_file(
            orphan_path, pdf_payload, user_id=uid, tool_type="compress", category="pdf", is_output=True
        )
        d_ava = await ToolFileRepository.save_tool_file(
            avatar_path, png_payload, user_id=uid, tool_type="avatar", category="auth", is_output=False
        )
        assert d_exp and d_orp and d_ava

        mdb = get_mongo_db()
        assert mdb is not None
        from bson import ObjectId

        exp_gid = ObjectId(d_exp["gridfs_id"])
        orp_gid = ObjectId(d_orp["gridfs_id"])
        ava_gid = ObjectId(d_ava["gridfs_id"])

        past_dt = datetime.now(timezone.utc) - timedelta(hours=3)
        # Age ephemeral doc past 2h expiry
        await mdb[TOOL_FILES_COLLECTION].update_one(
            {"storage_path": ephemeral_path},
            {"$set": {"expires_at": past_dt, "updated_at": past_dt}},
        )
        # Simulate MongoDB TTL deleting only the metadata row while leaving GridFS blob behind
        await mdb[TOOL_FILES_COLLECTION].delete_one({"storage_path": orphan_path})
        await mdb[f"{TOOL_FILES_FS_BUCKET}.files"].update_one(
            {"_id": orp_gid},
            {"$set": {"uploadDate": past_dt}},
        )

        stats = await ToolFileRepository.prune_expired_files(max_age_seconds=7200)
        assert stats["expired_docs_deleted"] >= 1
        assert stats["gridfs_blobs_deleted"] >= 1
        assert stats["orphans_deleted"] >= 1

        # Expired doc & its GridFS chunks + orphan GridFS chunks are gone
        assert await ToolFileRepository.get_metadata(storage_path=ephemeral_path) is None
        assert await mdb[f"{TOOL_FILES_FS_BUCKET}.files"].find_one({"_id": exp_gid}) is None
        assert await mdb[f"{TOOL_FILES_FS_BUCKET}.chunks"].find_one({"files_id": exp_gid}) is None
        assert await mdb[f"{TOOL_FILES_FS_BUCKET}.files"].find_one({"_id": orp_gid}) is None
        assert await mdb[f"{TOOL_FILES_FS_BUCKET}.chunks"].find_one({"files_id": orp_gid}) is None

        # Persistent avatar stays intact
        assert await ToolFileRepository.get_metadata(storage_path=avatar_path) is not None
        assert await mdb[f"{TOOL_FILES_FS_BUCKET}.files"].find_one({"_id": ava_gid}) is not None
    finally:
        await ToolFileRepository.delete_by_prefix(f"outputs/{uid}")
        await ToolFileRepository.delete_by_path(avatar_path)
