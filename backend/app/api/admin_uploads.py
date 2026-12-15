"""
ConvertXAI — Admin All-Tools Upload History & Individual History API Router
Aggregates uploaded files, processed tool outputs, social downloads, processing jobs,
and AI tool runs across all platform tools globally and per individual user.
"""

import os
from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import AIRequest, FileStatus, ProcessingJob, User
from app.models import File as FileModel
from app.models.social import SocialMediaDownload
from app.security.dependencies import require_admin
from app.services.social.social_service import TEMP_SOCIAL_DIR
from app.services.storage.storage_service import generate_signed_download_token, storage

router = APIRouter(tags=["Admin Upload History"])

GUEST_USER_ID = "guest_user_id"


def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() if dt else None


def _enum_str(val: Any, default: str = "") -> str:
    if val is None:
        return default
    if hasattr(val, "value"):
        return str(val.value)
    return str(val)


def _infer_category(
    raw_category: Optional[str],
    tool_type: Optional[str],
    mime_type: Optional[str],
    ext: Optional[str],
) -> str:
    cat = _enum_str(raw_category).strip().lower()
    if cat:
        return cat

    tool = (tool_type or "").strip().lower()
    if tool.startswith("social_"):
        return "social"
    if any(
        k in tool
        for k in ("summarize", "ask", "translate", "transcribe", "invoice", "resume", "classify", "bundle", "ai")
    ):
        return "ai"
    if "pdf" in tool or tool in {"merge", "split", "compress", "rotate", "ocr", "watermark", "unlock", "protect"}:
        return "pdf"
    if any(k in tool for k in ("image", "img", "resize", "crop", "webp", "png", "jpg", "bg")):
        return "image"
    if any(k in tool for k in ("audio", "mp3", "wav", "stt")):
        return "audio"
    if any(k in tool for k in ("video", "mp4", "gif")):
        return "video"

    mime = (mime_type or "").lower()
    clean_ext = (ext or "").lstrip(".").lower()
    if mime == "application/pdf" or clean_ext == "pdf":
        return "pdf"
    if mime.startswith("image/") or clean_ext in {"png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "tiff"}:
        return "image"
    if mime.startswith("audio/") or clean_ext in {"mp3", "wav", "aac", "ogg", "flac", "m4a"}:
        return "audio"
    if mime.startswith("video/") or clean_ext in {"mp4", "mov", "avi", "webm", "mkv"}:
        return "video"
    return "document"


def _format_user_meta(user: Optional[User], user_id: str) -> Dict[str, Any]:
    is_guest = (not user) or user_id in {"", GUEST_USER_ID, "guest"}
    if user is not None:
        return {
            "user_id": user.id,
            "user_name": user.full_name or user.username or user.email,
            "username": user.username,
            "user_email": user.email,
            "user_plan": _enum_str(user.plan, "free"),
            "is_active": bool(user.is_active),
            "is_guest": False,
        }
    return {
        "user_id": GUEST_USER_ID if is_guest else user_id,
        "user_name": "Guest Session" if is_guest else user_id,
        "username": "guest" if is_guest else user_id[:12],
        "user_email": "guest@convertxai.local" if is_guest else "",
        "user_plan": "guest" if is_guest else "unknown",
        "is_active": True,
        "is_guest": is_guest,
    }


def _local_storage_file_exists(storage_path: Optional[str]) -> bool:
    if not storage_path:
        return False
    if settings.storage_provider != "local":
        return True
    try:
        base_dir = os.path.realpath(settings.storage_local_path)
        clean_rel = str(storage_path).lstrip("/\\")
        full_path = os.path.realpath(os.path.join(base_dir, clean_rel))
        if os.path.commonpath([full_path, base_dir]) != base_dir:
            return False
        return os.path.isfile(full_path)
    except Exception:
        return False


def _social_file_exists(filename: Optional[str]) -> bool:
    if not filename:
        return False
    try:
        safe_name = os.path.basename(str(filename))
        return bool(safe_name and os.path.isfile(os.path.join(TEMP_SOCIAL_DIR, safe_name)))
    except Exception:
        return False


def _file_row_to_item(f: FileModel, user: Optional[User]) -> Dict[str, Any]:
    uid = f.user_id or GUEST_USER_ID
    meta = _format_user_meta(user, uid)
    tool_name = (f.tool_type or "").strip() or ("converted_output" if f.is_output else "file_upload")
    category = _infer_category(f.category, f.tool_type, f.mime_type, f.file_extension)
    status = _enum_str(f.status, "completed").lower()
    download_url: Optional[str] = None
    file_exists = False
    if status != FileStatus.DELETED.value and f.storage_path:
        file_exists = _local_storage_file_exists(f.storage_path)
        try:
            download_url = storage.get_url(f.id, f.original_filename)
        except Exception:
            download_url = f"/api/files/download/{f.id}/{quote(f.original_filename or 'file')}"

    return {
        "id": f.id,
        **meta,
        "filename": f.original_filename,
        "tool_type": tool_name,
        "category": category,
        "record_kind": "output" if f.is_output else "input",
        "source": "files",
        "file_size": int(f.file_size or 0),
        "mime_type": f.mime_type or "application/octet-stream",
        "status": status,
        "download_url": download_url,
        "file_exists": file_exists,
        "created_at": _iso(f.created_at) or "",
        "_sort_ts": f.created_at.timestamp() if f.created_at else 0.0,
    }


def _social_row_to_item(s: SocialMediaDownload, user: Optional[User]) -> Dict[str, Any]:
    uid = s.user_id or GUEST_USER_ID
    meta = _format_user_meta(user, uid)
    platform = (s.platform or "social").strip().lower()
    filename = s.filename or s.title or s.source_url
    return {
        "id": f"social-{s.id}",
        **meta,
        "filename": filename,
        "tool_type": f"social_{platform}",
        "category": "social",
        "record_kind": "social",
        "source": "social",
        "file_size": int(s.file_size or 0),
        "mime_type": f"social/{s.media_type or 'media'}",
        "status": _enum_str(s.status, "completed").lower(),
        "download_url": f"/api/social/file/{quote(s.filename)}" if s.filename else None,
        "file_exists": _social_file_exists(s.filename),
        "subtitle": s.source_url,
        "created_at": _iso(s.created_at) or "",
        "_sort_ts": s.created_at.timestamp() if s.created_at else 0.0,
    }


def _ai_row_to_item(req: AIRequest, user: Optional[User]) -> Dict[str, Any]:
    uid = req.user_id or GUEST_USER_ID
    meta = _format_user_meta(user, uid)
    tool_name = (req.request_type or "ai_tool").strip()
    label = (req.prompt or "").strip()
    display_name = label[:100] + ("..." if len(label) > 100 else "") if label else f"AI {tool_name}"
    return {
        "id": f"ai-{req.id}",
        **meta,
        "filename": display_name,
        "tool_type": tool_name,
        "category": "ai",
        "record_kind": "ai",
        "source": "ai",
        "file_size": 0,
        "mime_type": "application/ai",
        "status": "completed",
        "download_url": None,
        "subtitle": (req.response or "")[:120] if req.response else None,
        "created_at": _iso(req.created_at) or "",
        "_sort_ts": req.created_at.timestamp() if req.created_at else 0.0,
    }


def _job_row_to_item(job: ProcessingJob, user: Optional[User]) -> Dict[str, Any]:
    uid = job.user_id or GUEST_USER_ID
    meta = _format_user_meta(user, uid)
    tool_name = (job.job_type or "processing_job").strip()
    return {
        "id": f"job-{job.id}",
        **meta,
        "filename": f"Job #{job.id[:8]} ({tool_name})",
        "tool_type": tool_name,
        "category": _infer_category(job.category, tool_name, None, None),
        "record_kind": "job",
        "source": "jobs",
        "file_size": 0,
        "mime_type": "application/x-job",
        "status": _enum_str(job.status, "pending").lower(),
        "download_url": None,
        "subtitle": job.error_message
        or (f"{job.progress}% • {job.processing_time_ms}ms" if job.processing_time_ms else f"{job.progress}%"),
        "created_at": _iso(job.created_at) or "",
        "_sort_ts": job.created_at.timestamp() if job.created_at else 0.0,
    }


async def _load_optional_mongo_items(
    seen_ids: set[str],
    seen_paths: set[str],
    user_map: Dict[str, User],
    db: AsyncSession,
    target_user_id: Optional[str] = None,
    binary_ids_out: Optional[set[str]] = None,
    binary_paths_out: Optional[set[str]] = None,
) -> List[Dict[str, Any]]:
    """Supplement with MongoDB ToolFileRepository entries when Mongo is enabled."""
    try:
        from app.database_mongo import get_mongo_db
        from app.services.tool_file_mongo import TOOL_FILES_COLLECTION, _is_mongo_enabled, _serialize_doc

        if not _is_mongo_enabled():
            return []
        mongo_db = get_mongo_db()
        if mongo_db is None:
            return []

        query: Dict[str, Any] = {"status": {"$ne": "deleted"}}
        if target_user_id is not None:
            query["user_id"] = target_user_id

        docs = await mongo_db[TOOL_FILES_COLLECTION].find(query).sort("created_at", -1).limit(500).to_list(length=500)
        extra_user_ids: set[str] = set()
        serialized: List[Dict[str, Any]] = []
        for raw_doc in docs:
            doc = _serialize_doc(raw_doc)
            if not doc:
                continue
            doc_id = str(doc.get("file_id") or doc.get("id") or "")
            storage_path = str(doc.get("storage_path") or "")
            has_gridfs = bool(raw_doc.get("gridfs_id") or doc.get("gridfs_id"))
            if has_gridfs:
                if binary_ids_out is not None and doc_id:
                    binary_ids_out.add(doc_id)
                if binary_paths_out is not None and storage_path:
                    binary_paths_out.add(storage_path.lstrip("/\\"))
            if (doc_id and doc_id in seen_ids) or (storage_path and storage_path in seen_paths):
                continue
            uid = str(doc.get("user_id") or GUEST_USER_ID)
            if uid not in user_map and uid not in {"", GUEST_USER_ID, "guest"}:
                extra_user_ids.add(uid)
            serialized.append(doc)

        if extra_user_ids:
            u_res = await db.execute(select(User).where(User.id.in_(extra_user_ids)))
            for u in u_res.scalars().all():
                user_map[u.id] = u

        items: List[Dict[str, Any]] = []
        for doc in serialized:
            uid = str(doc.get("user_id") or GUEST_USER_ID)
            user = user_map.get(uid)
            meta = _format_user_meta(user, uid)
            created_raw = doc.get("created_at")
            sort_ts = 0.0
            created_iso = ""
            if isinstance(created_raw, datetime):
                sort_ts = created_raw.timestamp()
                created_iso = created_raw.isoformat()
            elif isinstance(created_raw, str):
                created_iso = created_raw
                try:
                    sort_ts = datetime.fromisoformat(created_raw.replace("Z", "+00:00")).timestamp()
                except Exception:
                    sort_ts = 0.0

            tool_type = str(doc.get("tool_type") or "tool_upload")
            category = _infer_category(doc.get("category"), tool_type, doc.get("mime_type"), None)
            is_output = bool(doc.get("is_output"))
            raw_sp = str(doc.get("storage_path") or "").lstrip("/\\")
            mongo_dl_url: Optional[str] = None
            mongo_file_exists = False
            if raw_sp.startswith("social/") and doc.get("stored_filename"):
                mongo_dl_url = f"/api/social/file/{quote(str(doc['stored_filename']))}"
                mongo_file_exists = bool(doc.get("gridfs_id")) or _social_file_exists(str(doc["stored_filename"]))
            elif raw_sp and _local_storage_file_exists(raw_sp):
                token = generate_signed_download_token(raw_sp)
                mongo_dl_url = f"/api/files/raw/{quote(raw_sp, safe='/')}?token={token}"
                mongo_file_exists = True

            doc_key = doc.get("file_id") or doc.get("id") or doc.get("_id") or f"{uid}-{int(sort_ts * 1000)}"
            items.append(
                {
                    "id": f"mongo-{doc_key}",
                    **meta,
                    "filename": str(doc.get("original_filename") or doc.get("stored_filename") or "tool_file"),
                    "tool_type": tool_type,
                    "category": category,
                    "record_kind": "social" if category == "social" else ("output" if is_output else "input"),
                    "source": str(doc.get("source") or "mongo"),
                    "file_size": int(doc.get("file_size") or 0),
                    "mime_type": str(doc.get("mime_type") or "application/octet-stream"),
                    "status": str(doc.get("status") or "completed").lower(),
                    "download_url": mongo_dl_url,
                    "file_exists": mongo_file_exists,
                    "created_at": created_iso,
                    "_sort_ts": sort_ts,
                }
            )
        return items
    except Exception:
        return []


async def _fetch_all_records(
    db: AsyncSession,
    target_user_id: Optional[str] = None,
    include_jobs: bool = False,
) -> tuple[List[Dict[str, Any]], Dict[str, User]]:
    """Load unified upload and tool records across SQL tables and optional Mongo store."""
    file_stmt = select(FileModel).where(FileModel.status != FileStatus.DELETED.value)
    social_stmt = select(SocialMediaDownload)
    ai_stmt = select(AIRequest)
    job_stmt = select(ProcessingJob)

    if target_user_id is not None:
        if target_user_id == GUEST_USER_ID:
            file_stmt = file_stmt.where((FileModel.user_id == GUEST_USER_ID) | (FileModel.user_id.is_(None)))
            social_stmt = social_stmt.where(
                (SocialMediaDownload.user_id == GUEST_USER_ID) | (SocialMediaDownload.user_id.is_(None))
            )
            ai_stmt = ai_stmt.where(AIRequest.user_id == GUEST_USER_ID)
            job_stmt = job_stmt.where(ProcessingJob.user_id == GUEST_USER_ID)
        else:
            file_stmt = file_stmt.where(FileModel.user_id == target_user_id)
            social_stmt = social_stmt.where(SocialMediaDownload.user_id == target_user_id)
            ai_stmt = ai_stmt.where(AIRequest.user_id == target_user_id)
            job_stmt = job_stmt.where(ProcessingJob.user_id == target_user_id)

    files = (await db.execute(file_stmt.order_by(desc(FileModel.created_at)).limit(1000))).scalars().all()
    socials = (await db.execute(social_stmt.order_by(desc(SocialMediaDownload.created_at)).limit(500))).scalars().all()
    ai_reqs = (await db.execute(ai_stmt.order_by(desc(AIRequest.created_at)).limit(500))).scalars().all()
    jobs = (
        (await db.execute(job_stmt.order_by(desc(ProcessingJob.created_at)).limit(500))).scalars().all()
        if include_jobs
        else []
    )

    user_ids: set[str] = set()
    for r in files:
        if r.user_id and r.user_id != GUEST_USER_ID:
            user_ids.add(r.user_id)
    for s in socials:
        if s.user_id and s.user_id != GUEST_USER_ID:
            user_ids.add(s.user_id)
    for a in ai_reqs:
        if a.user_id and a.user_id != GUEST_USER_ID:
            user_ids.add(a.user_id)
    for j in jobs:
        if j.user_id and j.user_id != GUEST_USER_ID:
            user_ids.add(j.user_id)

    user_map: Dict[str, User] = {}
    if user_ids:
        u_rows = (await db.execute(select(User).where(User.id.in_(user_ids)))).scalars().all()
        user_map = {u.id: u for u in u_rows}

    items: List[Dict[str, Any]] = []
    seen_file_ids: set[str] = set()
    seen_paths: set[str] = set()
    item_path_by_id: Dict[str, str] = {}

    for f in files:
        seen_file_ids.add(f.id)
        if f.storage_path:
            seen_paths.add(f.storage_path)
            item_path_by_id[f.id] = str(f.storage_path).lstrip("/\\")
        items.append(_file_row_to_item(f, user_map.get(f.user_id)))

    for s in socials:
        seen_file_ids.add(s.id)
        if s.storage_path:
            seen_paths.add(s.storage_path)
            item_path_by_id[f"social-{s.id}"] = str(s.storage_path).lstrip("/\\")
        elif s.filename:
            item_path_by_id[f"social-{s.id}"] = f"social/{os.path.basename(str(s.filename))}"
        items.append(_social_row_to_item(s, user_map.get(s.user_id or "")))

    for req in ai_reqs:
        # Include AI tool run if it isn't strictly duplicating an attached FileModel already listed for same request
        items.append(_ai_row_to_item(req, user_map.get(req.user_id)))

    for job in jobs:
        items.append(_job_row_to_item(job, user_map.get(job.user_id)))

    mongo_binary_ids: set[str] = set()
    mongo_binary_paths: set[str] = set()
    mongo_items = await _load_optional_mongo_items(
        seen_file_ids,
        seen_paths,
        user_map,
        db,
        target_user_id=target_user_id,
        binary_ids_out=mongo_binary_ids,
        binary_paths_out=mongo_binary_paths,
    )
    if mongo_binary_ids or mongo_binary_paths:
        for item in items:
            if item.get("file_exists"):
                continue
            item_id = str(item.get("id") or "")
            item_path = item_path_by_id.get(item_id, "")
            if (item_id in mongo_binary_ids) or (item_path and item_path in mongo_binary_paths):
                item["file_exists"] = True
    items.extend(mongo_items)

    items.sort(key=lambda item: float(item.get("_sort_ts") or 0.0), reverse=True)
    return items, user_map


def _aggregate_facets(items: List[Dict[str, Any]]) -> tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    cat_map: Dict[str, Dict[str, Any]] = {}
    tool_map: Dict[str, Dict[str, Any]] = {}

    for item in items:
        cat = str(item.get("category") or "other")
        tool = str(item.get("tool_type") or "unknown")
        size = int(item.get("file_size") or 0)

        if cat not in cat_map:
            cat_map[cat] = {"category": cat, "count": 0, "total_bytes": 0}
        cat_map[cat]["count"] += 1
        cat_map[cat]["total_bytes"] += size

        if tool not in tool_map:
            tool_map[tool] = {"tool_type": tool, "category": cat, "count": 0, "total_bytes": 0}
        tool_map[tool]["count"] += 1
        tool_map[tool]["total_bytes"] += size

    categories = sorted(cat_map.values(), key=lambda x: x["count"], reverse=True)
    tools = sorted(tool_map.values(), key=lambda x: x["count"], reverse=True)
    return categories, tools


def _filter_items(
    items: List[Dict[str, Any]],
    *,
    search: Optional[str] = None,
    category: Optional[str] = None,
    tool_type: Optional[str] = None,
    record_kind: str = "all",
    status: Optional[str] = None,
    user_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    search_norm = search.strip().lower() if search and search.strip() else None
    cat_norm = category.strip().lower() if category and category.strip() and category.strip().lower() != "all" else None
    tool_norm = (
        tool_type.strip().lower() if tool_type and tool_type.strip() and tool_type.strip().lower() != "all" else None
    )
    status_norm = status.strip().lower() if status and status.strip() and status.strip().lower() != "all" else None
    kind_norm = (record_kind or "all").strip().lower()

    filtered: List[Dict[str, Any]] = []
    for item in items:
        if user_id and str(item.get("user_id")) != user_id:
            continue
        if cat_norm and str(item.get("category") or "").lower() != cat_norm:
            continue
        if tool_norm and str(item.get("tool_type") or "").lower() != tool_norm:
            continue
        if kind_norm != "all" and str(item.get("record_kind") or "").lower() != kind_norm:
            continue
        if status_norm and str(item.get("status") or "").lower() != status_norm:
            continue
        if search_norm:
            haystack = " ".join(
                [
                    str(item.get("id") or ""),
                    str(item.get("filename") or ""),
                    str(item.get("subtitle") or ""),
                    str(item.get("tool_type") or ""),
                    str(item.get("category") or ""),
                    str(item.get("user_name") or ""),
                    str(item.get("user_email") or ""),
                    str(item.get("username") or ""),
                    str(item.get("user_id") or ""),
                ]
            ).lower()
            if search_norm not in haystack:
                continue
        filtered.append(item)
    return filtered


def _strip_sort_key(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    return [{k: v for k, v in item.items() if k != "_sort_ts"} for item in items]


@router.get("/uploads/history")
async def get_all_tools_upload_history(
    search: Optional[str] = Query(None, max_length=120),
    category: Optional[str] = Query(None, max_length=32),
    tool_type: Optional[str] = Query(None, max_length=64),
    record_kind: str = Query("all", pattern="^(all|input|output|social|ai)$"),
    status: Optional[str] = Query(None, max_length=32),
    user_id: Optional[str] = Query(None, max_length=64),
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return unified platform-wide upload & tool execution history across all tools."""
    all_items, _ = await _fetch_all_records(db, target_user_id=None, include_jobs=False)

    categories, tools = _aggregate_facets(all_items)
    summary = {
        "total_records": len(all_items),
        "input_uploads": sum(1 for i in all_items if i["record_kind"] == "input"),
        "output_files": sum(1 for i in all_items if i["record_kind"] == "output"),
        "social_downloads": sum(1 for i in all_items if i["record_kind"] == "social"),
        "ai_runs": sum(1 for i in all_items if i["record_kind"] == "ai"),
        "total_storage_bytes": sum(int(i.get("file_size") or 0) for i in all_items),
        "unique_users": len({str(i["user_id"]) for i in all_items}),
        "unique_tools": len(tools),
    }

    filtered = _filter_items(
        all_items,
        search=search,
        category=category,
        tool_type=tool_type,
        record_kind=record_kind,
        status=status,
        user_id=user_id,
    )

    total = len(filtered)
    start = (page - 1) * per_page
    paged = _strip_sort_key(filtered[start : start + per_page])

    return {
        "summary": summary,
        "categories": categories,
        "tools": tools,
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": paged,
    }


@router.get("/uploads/users")
async def list_users_upload_history_summary(
    search: Optional[str] = Query(None, max_length=120),
    plan: Optional[str] = Query(None, max_length=32),
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List individual users (and guest sessions) ranked by upload and tool history."""
    all_items, _ = await _fetch_all_records(db, target_user_id=None, include_jobs=True)
    users = (await db.execute(select(User).order_by(desc(User.last_login_at), desc(User.created_at)))).scalars().all()

    per_user: Dict[str, Dict[str, Any]] = {}
    for u in users:
        per_user[u.id] = {
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "email": u.email,
            "plan": _enum_str(u.plan, "free"),
            "is_active": bool(u.is_active),
            "is_guest": False,
            "storage_used_bytes": int(u.storage_used_bytes or 0),
            "ai_requests_used": int(u.ai_requests_used or 0),
            "conversions_used": int(u.conversions_used or 0),
            "total_records": 0,
            "input_uploads": 0,
            "output_files": 0,
            "social_downloads": 0,
            "ai_runs": 0,
            "jobs_count": 0,
            "total_bytes": 0,
            "tools_used": [],
            "last_activity_at": _iso(u.last_login_at) or _iso(u.created_at),
            "_last_ts": (u.last_login_at or u.created_at).timestamp() if (u.last_login_at or u.created_at) else 0.0,
            "_tool_counts": {},
        }

    for item in all_items:
        uid = str(item.get("user_id") or GUEST_USER_ID)
        if uid not in per_user:
            is_guest = uid == GUEST_USER_ID
            per_user[uid] = {
                "id": uid,
                "username": "guest" if is_guest else uid,
                "full_name": "Guest Sessions" if is_guest else uid,
                "email": "guest@convertxai.local" if is_guest else "",
                "plan": "guest" if is_guest else "unknown",
                "is_active": True,
                "is_guest": is_guest,
                "storage_used_bytes": 0,
                "ai_requests_used": 0,
                "conversions_used": 0,
                "total_records": 0,
                "input_uploads": 0,
                "output_files": 0,
                "social_downloads": 0,
                "ai_runs": 0,
                "jobs_count": 0,
                "total_bytes": 0,
                "tools_used": [],
                "last_activity_at": None,
                "_last_ts": 0.0,
                "_tool_counts": {},
            }

        bucket = per_user[uid]
        bucket["total_records"] += 1
        kind = item.get("record_kind")
        if kind == "input":
            bucket["input_uploads"] += 1
        elif kind == "output":
            bucket["output_files"] += 1
        elif kind == "social":
            bucket["social_downloads"] += 1
        elif kind == "ai":
            bucket["ai_runs"] += 1
        elif kind == "job":
            bucket["jobs_count"] += 1

        bucket["total_bytes"] += int(item.get("file_size") or 0)
        tool = str(item.get("tool_type") or "unknown")
        tool_counts: Dict[str, int] = bucket["_tool_counts"]
        tool_counts[tool] = tool_counts.get(tool, 0) + 1

        ts = float(item.get("_sort_ts") or 0.0)
        if ts >= float(bucket["_last_ts"]):
            bucket["_last_ts"] = ts
            bucket["last_activity_at"] = item.get("created_at") or bucket["last_activity_at"]

    rows: List[Dict[str, Any]] = []
    search_norm = search.strip().lower() if search and search.strip() else None
    plan_norm = plan.strip().lower() if plan and plan.strip() and plan.strip().lower() != "all" else None

    for bucket in per_user.values():
        if plan_norm and str(bucket["plan"]).lower() != plan_norm:
            continue
        if search_norm:
            hay = f"{bucket['id']} {bucket['username']} {bucket['full_name'] or ''} {bucket['email']}".lower()
            if search_norm not in hay:
                continue
        top_tools = sorted(bucket["_tool_counts"].items(), key=lambda kv: kv[1], reverse=True)
        bucket["tools_used"] = [{"tool_type": k, "count": v} for k, v in top_tools[:6]]
        rows.append(bucket)

    rows.sort(key=lambda r: (int(r["total_records"]), float(r["_last_ts"])), reverse=True)
    total = len(rows)
    start = (page - 1) * per_page
    paged = [{k: v for k, v in row.items() if not k.startswith("_")} for row in rows[start : start + per_page]]

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": paged,
    }


@router.get("/uploads/users/{user_id}")
async def get_individual_user_upload_history(
    user_id: str,
    search: Optional[str] = Query(None, max_length=120),
    category: Optional[str] = Query(None, max_length=32),
    tool_type: Optional[str] = Query(None, max_length=64),
    record_kind: str = Query("all", pattern="^(all|input|output|social|ai|job)$"),
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return full individual user profile summary, per-tool breakdown, and upload/activity history."""
    target_user: Optional[User] = None
    if user_id != GUEST_USER_ID:
        target_user = await db.scalar(select(User).where(User.id == user_id))

    items, _ = await _fetch_all_records(db, target_user_id=user_id, include_jobs=True)
    if target_user is None and user_id != GUEST_USER_ID and not items:
        raise HTTPException(status_code=404, detail="User not found")

    categories, tools = _aggregate_facets(items)
    stats = {
        "total_records": len(items),
        "input_uploads": sum(1 for i in items if i["record_kind"] == "input"),
        "output_files": sum(1 for i in items if i["record_kind"] == "output"),
        "social_downloads": sum(1 for i in items if i["record_kind"] == "social"),
        "ai_runs": sum(1 for i in items if i["record_kind"] == "ai"),
        "jobs_count": sum(1 for i in items if i["record_kind"] == "job"),
        "total_storage_bytes": sum(int(i.get("file_size") or 0) for i in items),
        "unique_tools": len(tools),
    }

    user_info = _format_user_meta(target_user, user_id)
    if target_user is not None:
        user_info.update(
            {
                "id": target_user.id,
                "full_name": target_user.full_name,
                "storage_used_bytes": int(target_user.storage_used_bytes or 0),
                "ai_requests_used": int(target_user.ai_requests_used or 0),
                "conversions_used": int(target_user.conversions_used or 0),
                "created_at": _iso(target_user.created_at),
                "last_login_at": _iso(target_user.last_login_at),
            }
        )
    else:
        user_info.update(
            {
                "id": user_id,
                "full_name": "Guest Sessions" if user_id == GUEST_USER_ID else user_id,
                "storage_used_bytes": stats["total_storage_bytes"],
                "ai_requests_used": stats["ai_runs"],
                "conversions_used": stats["output_files"],
                "created_at": None,
                "last_login_at": items[0]["created_at"] if items else None,
            }
        )

    filtered = _filter_items(
        items,
        search=search,
        category=category,
        tool_type=tool_type,
        record_kind=record_kind,
    )
    total = len(filtered)
    start = (page - 1) * per_page
    paged = _strip_sort_key(filtered[start : start + per_page])

    return {
        "user": user_info,
        "stats": stats,
        "category_breakdown": categories,
        "tool_breakdown": tools,
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": paged,
    }
