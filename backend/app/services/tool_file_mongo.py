"""
ConvertXAI — Unified MongoDB Tool File, GridFS & Safe Storage-Division Repository

Implements:
1. Two-tier safe data division between local storage/DB and MongoDB Atlas GridFS:
   - Relational metadata & large payloads (> mongo_max_file_bytes) stay local-safe without blocking conversions.
   - Normal tool files replicate to MongoDB `tool_files` + GridFS `tool_files_fs` under strict timeouts and a circuit breaker.
   - Budget-aware LRU GridFS eviction + local fallback prevent Atlas quota exhaustion.
2. Automatic 2-hour MongoDB expiration + orphan-safe GridFS garbage-collection algorithm:
   - Ephemeral tool files carry `expires_at` (+2h TTL index) and are purged together with their GridFS chunks.
"""

import asyncio
import hashlib
import logging
import mimetypes
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import settings
from app.database_mongo import get_mongo_db, get_sync_mongo_db

logger = logging.getLogger("convertxai.tool_files.mongo")

try:
    from motor.motor_asyncio import AsyncIOMotorGridFSBucket
except ImportError:
    AsyncIOMotorGridFSBucket = None  # type: ignore

try:
    from gridfs import GridFSBucket
except ImportError:
    GridFSBucket = None  # type: ignore

TOOL_FILES_COLLECTION = "tool_files"
TOOL_FILES_FS_BUCKET = "tool_files_fs"

_KNOWN_SUBFOLDERS = {
    "uploads",
    "outputs",
    "batches",
    "api_outputs",
    "rag_docs",
    "rag_bundles",
    "ai_docs",
    "invoices",
    "redact_sources",
    "previews",
    "student_ids",
    "social",
    "avatars",
}
_OUTPUT_SUBFOLDERS = {"outputs", "batches", "api_outputs", "social"}
_PERSISTENT_CATEGORIES = {"auth", "student_ids", "student_verification"}
_PERSISTENT_PATH_PREFIXES = ("avatars/", "student_ids/")

_PENDING_SYNC_TASKS: set[asyncio.Task] = set()
_HOOKS_REGISTERED = False


class _MongoCircuitBreaker:
    """Short-circuits MongoDB mirroring temporarily after consecutive failures so conversions never fail."""

    def __init__(self, failure_threshold: int = 3, recovery_seconds: float = 60.0):
        self.failure_threshold = failure_threshold
        self.recovery_seconds = recovery_seconds
        self.consecutive_failures = 0
        self.open_until = 0.0

    def is_open(self) -> bool:
        if self.open_until <= 0.0:
            return False
        if time.monotonic() >= self.open_until:
            self.open_until = 0.0
            self.consecutive_failures = max(0, self.failure_threshold - 1)
            return False
        return True

    def record_success(self) -> None:
        self.consecutive_failures = 0
        self.open_until = 0.0

    def record_failure(self) -> None:
        self.consecutive_failures += 1
        if self.consecutive_failures >= self.failure_threshold:
            self.open_until = time.monotonic() + self.recovery_seconds

    def reset(self) -> None:
        self.consecutive_failures = 0
        self.open_until = 0.0


_circuit_breaker = _MongoCircuitBreaker()
_gridfs_usage_cache: Dict[str, Any] = {"ts": 0.0, "bytes": 0}
_USAGE_CACHE_TTL_SECONDS = 30.0


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _mongo_timeout() -> float:
    return max(0.5, float(getattr(settings, "mongo_op_timeout_seconds", 6.0)))


def _ttl_seconds() -> int:
    return max(60, int(getattr(settings, "mongo_file_ttl_seconds", 7200)))


def _max_file_bytes() -> int:
    return max(0, int(getattr(settings, "mongo_max_file_bytes", 16 * 1024 * 1024)))


def _max_total_bytes() -> int:
    return max(0, int(getattr(settings, "mongo_max_total_bytes", 350 * 1024 * 1024)))


def _is_mongo_enabled() -> bool:
    mongo_url = getattr(settings, "mongodb_url", "")
    return bool(mongo_url and not mongo_url.startswith("REPLACE_WITH"))


def is_persistent_tool_file(norm_path: str, category: Optional[str] = None) -> bool:
    """Persistent account assets (avatars, student IDs) are exempt from the 2-hour tool purge."""
    if category and str(category).strip().lower() in _PERSISTENT_CATEGORIES:
        return True
    return norm_path.startswith(_PERSISTENT_PATH_PREFIXES)


def normalize_storage_path(path: str) -> str:
    """Normalize local/S3 storage paths into canonical forward-slash keys."""
    if not path:
        return ""
    raw = str(path).replace("\\", "/")
    local_root = str(Path(getattr(settings, "storage_local_path", "./uploads")).resolve()).replace("\\", "/")
    if raw.startswith(local_root + "/"):
        raw = raw[len(local_root) + 1 :]
    raw = raw.lstrip("./").lstrip("/")
    if raw.startswith("social_temp/"):
        raw = "social/" + raw[len("social_temp/") :]
    return raw


def _infer_path_metadata(norm_path: str) -> Dict[str, Any]:
    parts = [p for p in norm_path.split("/") if p]
    stored_filename = parts[-1] if parts else ""
    ext = Path(stored_filename).suffix.lower()
    subfolder = parts[0] if len(parts) >= 2 and parts[0] in _KNOWN_SUBFOLDERS else None
    user_id = parts[1] if (subfolder and len(parts) >= 3) else (parts[0] if len(parts) >= 2 else None)
    is_output = subfolder in _OUTPUT_SUBFOLDERS if subfolder else False
    return {
        "subfolder": subfolder,
        "user_id": user_id,
        "stored_filename": stored_filename,
        "file_extension": ext,
        "is_output": is_output,
    }


def _compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not doc:
        return None
    out = dict(doc)
    for k in ("_id", "gridfs_id"):
        if k in out and out[k] is not None:
            out[k] = str(out[k])
    return out


def _build_metadata_fields(
    norm_path: str,
    user_id: Optional[str] = None,
    file_id: Optional[str] = None,
    original_filename: Optional[str] = None,
    stored_filename: Optional[str] = None,
    mime_type: Optional[str] = None,
    file_size: Optional[int] = None,
    file_extension: Optional[str] = None,
    file_hash: Optional[str] = None,
    status: Optional[str] = None,
    tool_type: Optional[str] = None,
    category: Optional[str] = None,
    is_output: Optional[bool] = None,
    parent_file_id: Optional[str] = None,
    organization_id: Optional[str] = None,
    extra_metadata: Optional[Dict[str, Any]] = None,
    source: Optional[str] = None,
    storage_tier: Optional[str] = None,
) -> Dict[str, Any]:
    inferred = _infer_path_metadata(norm_path)
    resolved_stored = stored_filename or inferred["stored_filename"]
    resolved_orig = original_filename or resolved_stored
    resolved_ext = file_extension if file_extension is not None else inferred["file_extension"]
    if resolved_ext and not resolved_ext.startswith("."):
        resolved_ext = f".{resolved_ext.lower()}"
    resolved_mime = mime_type or mimetypes.guess_type(resolved_orig)[0] or "application/octet-stream"
    resolved_category = str(category or inferred.get("subfolder") or "general")
    now = _utc_now()
    ttl_exempt = is_persistent_tool_file(norm_path, resolved_category)

    fields: Dict[str, Any] = {
        "storage_path": norm_path,
        "stored_filename": resolved_stored,
        "original_filename": resolved_orig,
        "mime_type": resolved_mime,
        "file_extension": resolved_ext,
        "updated_at": now,
        "ttl_exempt": ttl_exempt,
        "expires_at": None if ttl_exempt else (now + timedelta(seconds=_ttl_seconds())),
    }
    optional_pairs = {
        "id": file_id,
        "user_id": user_id or inferred.get("user_id"),
        "file_size": file_size,
        "file_hash": file_hash,
        "status": status,
        "tool_type": tool_type,
        "category": resolved_category,
        "is_output": is_output if is_output is not None else inferred.get("is_output"),
        "parent_file_id": parent_file_id,
        "organization_id": organization_id,
        "extra_metadata": extra_metadata,
        "source": source,
        "storage_tier": storage_tier,
    }
    for k, v in optional_pairs.items():
        if v is not None:
            fields[k] = v
    return fields


def _merge_update_doc(
    existing: Optional[Dict[str, Any]],
    candidate: Dict[str, Any],
    gridfs_id: Any = None,
    clear_gridfs: bool = False,
) -> Dict[str, Any]:
    """Build $set dict without clobbering richer ORM fields when caller only has path-level info."""
    set_doc = dict(candidate)
    if clear_gridfs:
        set_doc["gridfs_id"] = None
    elif gridfs_id is not None:
        set_doc["gridfs_id"] = gridfs_id

    if existing:
        for rich_key in ("id", "tool_type", "parent_file_id", "organization_id", "user_id", "status"):
            if existing.get(rich_key) and not candidate.get(rich_key):
                set_doc[rich_key] = existing[rich_key]
        if (
            existing.get("original_filename")
            and candidate.get("original_filename") == candidate.get("stored_filename")
            and existing["original_filename"] != existing.get("stored_filename")
        ):
            set_doc["original_filename"] = existing["original_filename"]
        if existing.get("category") and candidate.get("source") == "storage":
            set_doc["category"] = existing["category"]
            if is_persistent_tool_file(candidate["storage_path"], existing["category"]):
                set_doc["ttl_exempt"] = True
                set_doc["expires_at"] = None
        if "is_output" in existing and existing["is_output"] is True:
            set_doc["is_output"] = True

    set_doc.setdefault("status", "completed")
    return set_doc


def _read_local_bytes_fallback(storage_path: str) -> Optional[bytes]:
    if not storage_path:
        return None
    norm = normalize_storage_path(storage_path)
    base = Path(getattr(settings, "storage_local_path", "./uploads")).resolve()
    candidates = [base / norm]
    if norm.startswith("social/"):
        candidates.append(base / "social_temp" / norm[len("social/") :])
    if Path(storage_path).is_absolute():
        candidates.append(Path(storage_path))

    for p in candidates:
        try:
            resolved = p.resolve()
            if resolved.is_file() and (resolved == base or base in resolved.parents):
                return resolved.read_bytes()
        except Exception:
            continue
    return None


def _invalidate_usage_cache(delta_bytes: int = 0) -> None:
    if delta_bytes == 0:
        _gridfs_usage_cache["ts"] = 0.0
    elif _gridfs_usage_cache["ts"] > 0.0:
        _gridfs_usage_cache["bytes"] = max(0, int(_gridfs_usage_cache["bytes"]) + delta_bytes)


def evaluate_storage_division(
    file_size: int,
    norm_path: str,
    current_mongo_bytes: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Divide storage cleanly between local disk/DB and MongoDB GridFS:
    - Files > mongo_max_file_bytes remain local-only (lightweight metadata pointer in MongoDB).
    - If cluster circuit is open or soft quota cannot be freed, gracefully degrade to local-only.
    """
    if _circuit_breaker.is_open():
        return {
            "storage_tier": "local",
            "store_binary_in_mongo": False,
            "needs_reclaim": False,
            "reason": "circuit_open",
        }

    max_single = _max_file_bytes()
    if max_single > 0 and file_size > max_single:
        return {
            "storage_tier": "local",
            "store_binary_in_mongo": False,
            "needs_reclaim": False,
            "reason": "file_exceeds_mongo_limit",
        }

    max_total = _max_total_bytes()
    needs_reclaim = current_mongo_bytes is not None and max_total > 0 and (current_mongo_bytes + file_size) > max_total
    return {
        "storage_tier": "hybrid",
        "store_binary_in_mongo": True,
        "needs_reclaim": needs_reclaim,
        "reason": "quota_reclaim_required" if needs_reclaim else "within_budget",
    }


async def _get_gridfs_used_bytes_async(db: Any, force_refresh: bool = False) -> int:
    now = time.monotonic()
    if not force_refresh and (now - _gridfs_usage_cache["ts"]) < _USAGE_CACHE_TTL_SECONDS:
        return int(_gridfs_usage_cache["bytes"])
    pipeline = [{"$group": {"_id": None, "total": {"$sum": "$length"}}}]
    res = await db[f"{TOOL_FILES_FS_BUCKET}.files"].aggregate(pipeline).to_list(length=1)
    total = int(res[0]["total"]) if res else 0
    _gridfs_usage_cache["ts"] = now
    _gridfs_usage_cache["bytes"] = total
    return total


def _get_gridfs_used_bytes_sync(db: Any, force_refresh: bool = False) -> int:
    now = time.monotonic()
    if not force_refresh and (now - _gridfs_usage_cache["ts"]) < _USAGE_CACHE_TTL_SECONDS:
        return int(_gridfs_usage_cache["bytes"])
    pipeline = [{"$group": {"_id": None, "total": {"$sum": "$length"}}}]
    res = list(db[f"{TOOL_FILES_FS_BUCKET}.files"].aggregate(pipeline))
    total = int(res[0]["total"]) if res else 0
    _gridfs_usage_cache["ts"] = now
    _gridfs_usage_cache["bytes"] = total
    return total


async def _evict_oldest_blobs_async(db: Any, target_bytes: int) -> int:
    """Downgrade oldest ephemeral GridFS payloads to local-only to keep MongoDB within budget."""
    if target_bytes <= 0 or AsyncIOMotorGridFSBucket is None:
        return 0
    col = db[TOOL_FILES_COLLECTION]
    bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
    reclaimed = 0
    cursor = (
        col.find(
            {"ttl_exempt": {"$ne": True}, "gridfs_id": {"$ne": None}},
            {"_id": 1, "gridfs_id": 1, "file_size": 1},
        )
        .sort("updated_at", 1)
        .limit(200)
    )
    docs = await cursor.to_list(length=200)
    for d in docs:
        if reclaimed >= target_bytes:
            break
        gid = d.get("gridfs_id")
        if gid:
            try:
                await bucket.delete(gid)
            except Exception:
                pass
        sz = int(d.get("file_size") or 0)
        reclaimed += sz
        await col.update_one(
            {"_id": d["_id"]},
            {"$set": {"gridfs_id": None, "storage_tier": "local", "updated_at": _utc_now()}},
        )
    if reclaimed > 0:
        _invalidate_usage_cache(-reclaimed)
    return reclaimed


def _evict_oldest_blobs_sync(db: Any, target_bytes: int) -> int:
    """Sync version of LRU GridFS eviction for Celery workers."""
    if target_bytes <= 0 or GridFSBucket is None:
        return 0
    col = db[TOOL_FILES_COLLECTION]
    bucket = GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
    reclaimed = 0
    docs = list(
        col.find(
            {"ttl_exempt": {"$ne": True}, "gridfs_id": {"$ne": None}},
            {"_id": 1, "gridfs_id": 1, "file_size": 1},
        )
        .sort("updated_at", 1)
        .limit(200)
    )
    for d in docs:
        if reclaimed >= target_bytes:
            break
        gid = d.get("gridfs_id")
        if gid:
            try:
                bucket.delete(gid)
            except Exception:
                pass
        sz = int(d.get("file_size") or 0)
        reclaimed += sz
        col.update_one(
            {"_id": d["_id"]},
            {"$set": {"gridfs_id": None, "storage_tier": "local", "updated_at": _utc_now()}},
        )
    if reclaimed > 0:
        _invalidate_usage_cache(-reclaimed)
    return reclaimed


class ToolFileRepository:
    """Hybrid GridFS + `tool_files` repository with 2h auto-expiry and safe local/Mongo division."""

    @staticmethod
    async def save_tool_file(
        storage_path: str,
        file_bytes: bytes,
        user_id: Optional[str] = None,
        file_id: Optional[str] = None,
        original_filename: Optional[str] = None,
        stored_filename: Optional[str] = None,
        mime_type: Optional[str] = None,
        file_extension: Optional[str] = None,
        file_hash: Optional[str] = None,
        status: Optional[str] = None,
        tool_type: Optional[str] = None,
        category: Optional[str] = None,
        is_output: Optional[bool] = None,
        parent_file_id: Optional[str] = None,
        organization_id: Optional[str] = None,
        extra_metadata: Optional[Dict[str, Any]] = None,
        source: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        if not _is_mongo_enabled() or AsyncIOMotorGridFSBucket is None or _circuit_breaker.is_open():
            return None
        db = get_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return None

        async def _op() -> Optional[Dict[str, Any]]:
            digest = file_hash or _compute_sha256(file_bytes)
            size = len(file_bytes)
            col = db[TOOL_FILES_COLLECTION]
            fs_files = db[f"{TOOL_FILES_FS_BUCKET}.files"]

            existing = await col.find_one({"storage_path": norm_path})
            used_bytes = await _get_gridfs_used_bytes_async(db)
            decision = evaluate_storage_division(size, norm_path, current_mongo_bytes=used_bytes)

            if decision["store_binary_in_mongo"] and decision["needs_reclaim"]:
                await ToolFileRepository.prune_expired_files()
                used_bytes = await _get_gridfs_used_bytes_async(db, force_refresh=True)
                max_total = _max_total_bytes()
                if max_total > 0 and (used_bytes + size) > max_total:
                    await _evict_oldest_blobs_async(db, (used_bytes + size) - max_total)
                    used_bytes = await _get_gridfs_used_bytes_async(db, force_refresh=True)
                if max_total > 0 and (used_bytes + size) > max_total:
                    decision = {
                        "storage_tier": "local",
                        "store_binary_in_mongo": False,
                        "needs_reclaim": False,
                        "reason": "mongo_quota_full_fallback_local",
                    }

            gridfs_id = None
            reuse_existing_blob = False
            clear_gridfs = not decision["store_binary_in_mongo"]

            if decision["store_binary_in_mongo"]:
                if (
                    existing
                    and existing.get("gridfs_id") is not None
                    and existing.get("file_hash") == digest
                    and existing.get("file_size") == size
                ):
                    blob = await fs_files.find_one({"_id": existing["gridfs_id"]}, {"_id": 1})
                    if blob is not None:
                        gridfs_id = existing["gridfs_id"]
                        reuse_existing_blob = True

            candidate = _build_metadata_fields(
                norm_path=norm_path,
                user_id=user_id,
                file_id=file_id,
                original_filename=original_filename,
                stored_filename=stored_filename,
                mime_type=mime_type,
                file_size=size,
                file_extension=file_extension,
                file_hash=digest,
                status=status,
                tool_type=tool_type,
                category=category,
                is_output=is_output,
                parent_file_id=parent_file_id,
                organization_id=organization_id,
                extra_metadata=extra_metadata,
                source=source,
                storage_tier=decision["storage_tier"],
            )

            bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
            if decision["store_binary_in_mongo"] and not reuse_existing_blob:
                gridfs_id = await bucket.upload_from_stream(
                    candidate["original_filename"],
                    file_bytes,
                    metadata={
                        "storage_path": norm_path,
                        "user_id": candidate.get("user_id"),
                        "mime_type": candidate["mime_type"],
                        "tool_type": candidate.get("tool_type") or (existing or {}).get("tool_type"),
                        "category": candidate.get("category"),
                        "file_hash": digest,
                    },
                )
                _invalidate_usage_cache(size)
                if existing and existing.get("gridfs_id") and existing["gridfs_id"] != gridfs_id:
                    try:
                        await bucket.delete(existing["gridfs_id"])
                        _invalidate_usage_cache(-int(existing.get("file_size") or 0))
                    except Exception:
                        pass
            elif clear_gridfs and existing and existing.get("gridfs_id"):
                try:
                    await bucket.delete(existing["gridfs_id"])
                    _invalidate_usage_cache(-int(existing.get("file_size") or 0))
                except Exception:
                    pass

            set_doc = _merge_update_doc(
                existing,
                candidate,
                gridfs_id=gridfs_id,
                clear_gridfs=clear_gridfs,
            )
            now = _utc_now()
            await col.update_one(
                {"storage_path": norm_path},
                {"$set": set_doc, "$setOnInsert": {"created_at": now}},
                upsert=True,
            )
            saved = await col.find_one({"storage_path": norm_path})
            return _serialize_doc(saved)

        try:
            res = await asyncio.wait_for(_op(), timeout=_mongo_timeout())
            _circuit_breaker.record_success()
            return res
        except Exception as exc:
            _circuit_breaker.record_failure()
            logger.warning(f"MongoDB save_tool_file bypassed cleanly for '{norm_path}': {exc}")
            return None

    @staticmethod
    def save_tool_file_sync(
        storage_path: str,
        file_bytes: bytes,
        user_id: Optional[str] = None,
        file_id: Optional[str] = None,
        original_filename: Optional[str] = None,
        stored_filename: Optional[str] = None,
        mime_type: Optional[str] = None,
        file_extension: Optional[str] = None,
        file_hash: Optional[str] = None,
        status: Optional[str] = None,
        tool_type: Optional[str] = None,
        category: Optional[str] = None,
        is_output: Optional[bool] = None,
        parent_file_id: Optional[str] = None,
        organization_id: Optional[str] = None,
        extra_metadata: Optional[Dict[str, Any]] = None,
        source: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        if not _is_mongo_enabled() or GridFSBucket is None or _circuit_breaker.is_open():
            return None
        db = get_sync_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return None

        try:
            digest = file_hash or _compute_sha256(file_bytes)
            size = len(file_bytes)
            col = db[TOOL_FILES_COLLECTION]
            fs_files = db[f"{TOOL_FILES_FS_BUCKET}.files"]

            existing = col.find_one({"storage_path": norm_path})
            used_bytes = _get_gridfs_used_bytes_sync(db)
            decision = evaluate_storage_division(size, norm_path, current_mongo_bytes=used_bytes)

            if decision["store_binary_in_mongo"] and decision["needs_reclaim"]:
                ToolFileRepository.prune_expired_files_sync()
                used_bytes = _get_gridfs_used_bytes_sync(db, force_refresh=True)
                max_total = _max_total_bytes()
                if max_total > 0 and (used_bytes + size) > max_total:
                    _evict_oldest_blobs_sync(db, (used_bytes + size) - max_total)
                    used_bytes = _get_gridfs_used_bytes_sync(db, force_refresh=True)
                if max_total > 0 and (used_bytes + size) > max_total:
                    decision = {
                        "storage_tier": "local",
                        "store_binary_in_mongo": False,
                        "needs_reclaim": False,
                        "reason": "mongo_quota_full_fallback_local",
                    }

            gridfs_id = None
            reuse_existing_blob = False
            clear_gridfs = not decision["store_binary_in_mongo"]

            if decision["store_binary_in_mongo"]:
                if (
                    existing
                    and existing.get("gridfs_id") is not None
                    and existing.get("file_hash") == digest
                    and existing.get("file_size") == size
                    and fs_files.find_one({"_id": existing["gridfs_id"]}, {"_id": 1}) is not None
                ):
                    gridfs_id = existing["gridfs_id"]
                    reuse_existing_blob = True

            candidate = _build_metadata_fields(
                norm_path=norm_path,
                user_id=user_id,
                file_id=file_id,
                original_filename=original_filename,
                stored_filename=stored_filename,
                mime_type=mime_type,
                file_size=size,
                file_extension=file_extension,
                file_hash=digest,
                status=status,
                tool_type=tool_type,
                category=category,
                is_output=is_output,
                parent_file_id=parent_file_id,
                organization_id=organization_id,
                extra_metadata=extra_metadata,
                source=source,
                storage_tier=decision["storage_tier"],
            )

            bucket = GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
            if decision["store_binary_in_mongo"] and not reuse_existing_blob:
                gridfs_id = bucket.upload_from_stream(
                    candidate["original_filename"],
                    file_bytes,
                    metadata={
                        "storage_path": norm_path,
                        "user_id": candidate.get("user_id"),
                        "mime_type": candidate["mime_type"],
                        "tool_type": candidate.get("tool_type") or (existing or {}).get("tool_type"),
                        "category": candidate.get("category"),
                        "file_hash": digest,
                    },
                )
                _invalidate_usage_cache(size)
                if existing and existing.get("gridfs_id") and existing["gridfs_id"] != gridfs_id:
                    try:
                        bucket.delete(existing["gridfs_id"])
                        _invalidate_usage_cache(-int(existing.get("file_size") or 0))
                    except Exception:
                        pass
            elif clear_gridfs and existing and existing.get("gridfs_id"):
                try:
                    bucket.delete(existing["gridfs_id"])
                    _invalidate_usage_cache(-int(existing.get("file_size") or 0))
                except Exception:
                    pass

            set_doc = _merge_update_doc(
                existing,
                candidate,
                gridfs_id=gridfs_id,
                clear_gridfs=clear_gridfs,
            )
            now = _utc_now()
            col.update_one(
                {"storage_path": norm_path},
                {"$set": set_doc, "$setOnInsert": {"created_at": now}},
                upsert=True,
            )
            _circuit_breaker.record_success()
            return _serialize_doc(col.find_one({"storage_path": norm_path}))
        except Exception as exc:
            _circuit_breaker.record_failure()
            logger.warning(f"MongoDB save_tool_file_sync bypassed cleanly for '{norm_path}': {exc}")
            return None

    @staticmethod
    async def upsert_metadata(meta: Dict[str, Any], file_bytes: Optional[bytes] = None) -> Optional[Dict[str, Any]]:
        if not _is_mongo_enabled() or _circuit_breaker.is_open():
            return None
        db = get_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(meta.get("storage_path", ""))
        if not norm_path:
            return None

        try:
            col = db[TOOL_FILES_COLLECTION]
            existing = await asyncio.wait_for(col.find_one({"storage_path": norm_path}), timeout=_mongo_timeout())
            is_local_only = existing and existing.get("storage_tier") == "local"
            needs_blob = (not existing or not existing.get("gridfs_id")) and not is_local_only
            payload = (
                file_bytes
                if file_bytes is not None
                else (_read_local_bytes_fallback(norm_path) if needs_blob else None)
            )

            if payload is not None:
                return await ToolFileRepository.save_tool_file(
                    storage_path=norm_path,
                    file_bytes=payload,
                    user_id=meta.get("user_id"),
                    file_id=meta.get("id"),
                    original_filename=meta.get("original_filename"),
                    stored_filename=meta.get("stored_filename"),
                    mime_type=meta.get("mime_type"),
                    file_extension=meta.get("file_extension"),
                    file_hash=meta.get("file_hash"),
                    status=meta.get("status"),
                    tool_type=meta.get("tool_type"),
                    category=meta.get("category"),
                    is_output=meta.get("is_output"),
                    parent_file_id=meta.get("parent_file_id"),
                    organization_id=meta.get("organization_id"),
                    extra_metadata=meta.get("extra_metadata"),
                    source=meta.get("source") or "orm",
                )

            candidate = _build_metadata_fields(
                norm_path=norm_path,
                user_id=meta.get("user_id"),
                file_id=meta.get("id"),
                original_filename=meta.get("original_filename"),
                stored_filename=meta.get("stored_filename"),
                mime_type=meta.get("mime_type"),
                file_size=meta.get("file_size"),
                file_extension=meta.get("file_extension"),
                file_hash=meta.get("file_hash"),
                status=meta.get("status"),
                tool_type=meta.get("tool_type"),
                category=meta.get("category"),
                is_output=meta.get("is_output"),
                parent_file_id=meta.get("parent_file_id"),
                organization_id=meta.get("organization_id"),
                extra_metadata=meta.get("extra_metadata"),
                source=meta.get("source") or "orm",
                storage_tier=(existing or {}).get("storage_tier") or "local",
            )
            set_doc = _merge_update_doc(existing, candidate)
            await asyncio.wait_for(
                col.update_one(
                    {"storage_path": norm_path},
                    {"$set": set_doc, "$setOnInsert": {"created_at": meta.get("created_at") or _utc_now()}},
                    upsert=True,
                ),
                timeout=_mongo_timeout(),
            )
            _circuit_breaker.record_success()
            return _serialize_doc(await col.find_one({"storage_path": norm_path}))
        except Exception as exc:
            _circuit_breaker.record_failure()
            logger.warning(f"MongoDB upsert_metadata bypassed cleanly for '{norm_path}': {exc}")
            return None

    @staticmethod
    def upsert_metadata_sync(meta: Dict[str, Any], file_bytes: Optional[bytes] = None) -> Optional[Dict[str, Any]]:
        if not _is_mongo_enabled() or _circuit_breaker.is_open():
            return None
        db = get_sync_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(meta.get("storage_path", ""))
        if not norm_path:
            return None

        try:
            col = db[TOOL_FILES_COLLECTION]
            existing = col.find_one({"storage_path": norm_path})
            is_local_only = existing and existing.get("storage_tier") == "local"
            needs_blob = (not existing or not existing.get("gridfs_id")) and not is_local_only
            payload = (
                file_bytes
                if file_bytes is not None
                else (_read_local_bytes_fallback(norm_path) if needs_blob else None)
            )

            if payload is not None:
                return ToolFileRepository.save_tool_file_sync(
                    storage_path=norm_path,
                    file_bytes=payload,
                    user_id=meta.get("user_id"),
                    file_id=meta.get("id"),
                    original_filename=meta.get("original_filename"),
                    stored_filename=meta.get("stored_filename"),
                    mime_type=meta.get("mime_type"),
                    file_extension=meta.get("file_extension"),
                    file_hash=meta.get("file_hash"),
                    status=meta.get("status"),
                    tool_type=meta.get("tool_type"),
                    category=meta.get("category"),
                    is_output=meta.get("is_output"),
                    parent_file_id=meta.get("parent_file_id"),
                    organization_id=meta.get("organization_id"),
                    extra_metadata=meta.get("extra_metadata"),
                    source=meta.get("source") or "orm",
                )

            candidate = _build_metadata_fields(
                norm_path=norm_path,
                user_id=meta.get("user_id"),
                file_id=meta.get("id"),
                original_filename=meta.get("original_filename"),
                stored_filename=meta.get("stored_filename"),
                mime_type=meta.get("mime_type"),
                file_size=meta.get("file_size"),
                file_extension=meta.get("file_extension"),
                file_hash=meta.get("file_hash"),
                status=meta.get("status"),
                tool_type=meta.get("tool_type"),
                category=meta.get("category"),
                is_output=meta.get("is_output"),
                parent_file_id=meta.get("parent_file_id"),
                organization_id=meta.get("organization_id"),
                extra_metadata=meta.get("extra_metadata"),
                source=meta.get("source") or "orm",
                storage_tier=(existing or {}).get("storage_tier") or "local",
            )
            set_doc = _merge_update_doc(existing, candidate)
            col.update_one(
                {"storage_path": norm_path},
                {"$set": set_doc, "$setOnInsert": {"created_at": meta.get("created_at") or _utc_now()}},
                upsert=True,
            )
            _circuit_breaker.record_success()
            return _serialize_doc(col.find_one({"storage_path": norm_path}))
        except Exception as exc:
            _circuit_breaker.record_failure()
            logger.warning(f"MongoDB upsert_metadata_sync bypassed cleanly for '{norm_path}': {exc}")
            return None

    @staticmethod
    async def get_metadata(
        file_id: Optional[str] = None, storage_path: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        if not _is_mongo_enabled():
            return None
        db = get_mongo_db()
        if db is None:
            return None
        try:
            col = db[TOOL_FILES_COLLECTION]
            doc = None
            if storage_path:
                doc = await col.find_one({"storage_path": normalize_storage_path(storage_path)})
            if doc is None and file_id:
                doc = await col.find_one({"id": file_id})
            return _serialize_doc(doc)
        except Exception as exc:
            logger.warning(f"MongoDB get_metadata error: {exc}")
            return None

    @staticmethod
    async def get_file_bytes_by_path(storage_path: str) -> Optional[bytes]:
        if not _is_mongo_enabled() or AsyncIOMotorGridFSBucket is None or _circuit_breaker.is_open():
            return None
        db = get_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return None

        try:
            col = db[TOOL_FILES_COLLECTION]
            doc = await asyncio.wait_for(col.find_one({"storage_path": norm_path}), timeout=_mongo_timeout())
            if not doc or not doc.get("gridfs_id"):
                return None
            bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
            grid_out = await asyncio.wait_for(bucket.open_download_stream(doc["gridfs_id"]), timeout=_mongo_timeout())
            return await asyncio.wait_for(grid_out.read(), timeout=_mongo_timeout())
        except Exception as exc:
            logger.warning(f"MongoDB GridFS download failed for '{norm_path}': {exc}")
            return None

    @staticmethod
    def get_file_bytes_by_path_sync(storage_path: str) -> Optional[bytes]:
        if not _is_mongo_enabled() or GridFSBucket is None or _circuit_breaker.is_open():
            return None
        db = get_sync_mongo_db()
        if db is None:
            return None

        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return None

        try:
            doc = db[TOOL_FILES_COLLECTION].find_one({"storage_path": norm_path})
            if not doc or not doc.get("gridfs_id"):
                return None
            bucket = GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
            with bucket.open_download_stream(doc["gridfs_id"]) as stream:
                return stream.read()
        except Exception as exc:
            logger.warning(f"MongoDB GridFS sync download failed for '{norm_path}': {exc}")
            return None

    @staticmethod
    async def get_file_bytes_by_id(file_id: str) -> Optional[bytes]:
        if not _is_mongo_enabled() or AsyncIOMotorGridFSBucket is None or not file_id or _circuit_breaker.is_open():
            return None
        db = get_mongo_db()
        if db is None:
            return None

        try:
            doc = await asyncio.wait_for(db[TOOL_FILES_COLLECTION].find_one({"id": file_id}), timeout=_mongo_timeout())
            if not doc or not doc.get("gridfs_id"):
                return None
            bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
            grid_out = await asyncio.wait_for(bucket.open_download_stream(doc["gridfs_id"]), timeout=_mongo_timeout())
            return await asyncio.wait_for(grid_out.read(), timeout=_mongo_timeout())
        except Exception as exc:
            logger.warning(f"MongoDB GridFS download by id failed for '{file_id}': {exc}")
            return None

    @staticmethod
    async def exists_by_path(storage_path: str) -> bool:
        if not _is_mongo_enabled() or _circuit_breaker.is_open():
            return False
        db = get_mongo_db()
        if db is None:
            return False
        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return False
        try:
            doc = await db[TOOL_FILES_COLLECTION].find_one({"storage_path": norm_path}, {"gridfs_id": 1})
            if not doc or not doc.get("gridfs_id"):
                return False
            fs_doc = await db[f"{TOOL_FILES_FS_BUCKET}.files"].find_one({"_id": doc["gridfs_id"]}, {"_id": 1})
            return fs_doc is not None
        except Exception:
            return False

    @staticmethod
    async def list_user_files(
        user_id: str,
        limit: int = 100,
        tool_type: Optional[str] = None,
        category: Optional[str] = None,
        is_output: Optional[bool] = None,
    ) -> List[Dict[str, Any]]:
        if not _is_mongo_enabled():
            return []
        db = get_mongo_db()
        if db is None:
            return []

        query: Dict[str, Any] = {"user_id": user_id, "status": {"$ne": "deleted"}}
        if tool_type is not None:
            query["tool_type"] = tool_type
        if category is not None:
            query["category"] = category
        if is_output is not None:
            query["is_output"] = is_output

        try:
            cursor = db[TOOL_FILES_COLLECTION].find(query).sort("created_at", -1).limit(limit)
            docs = await cursor.to_list(length=limit)
            return [_serialize_doc(d) for d in docs if d]
        except Exception as exc:
            logger.warning(f"MongoDB list_user_files error: {exc}")
            return []

    @staticmethod
    async def delete_by_path(storage_path: str) -> bool:
        if not _is_mongo_enabled():
            return False
        db = get_mongo_db()
        if db is None:
            return False

        norm_path = normalize_storage_path(storage_path)
        if not norm_path:
            return False

        try:
            col = db[TOOL_FILES_COLLECTION]
            doc = await col.find_one({"storage_path": norm_path})
            if not doc:
                return False
            if doc.get("gridfs_id") and AsyncIOMotorGridFSBucket is not None:
                bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
                try:
                    await bucket.delete(doc["gridfs_id"])
                    _invalidate_usage_cache(-int(doc.get("file_size") or 0))
                except Exception:
                    pass
            res = await col.delete_one({"_id": doc["_id"]})
            return res.deleted_count > 0
        except Exception as exc:
            logger.warning(f"MongoDB delete_by_path error for '{norm_path}': {exc}")
            return False

    @staticmethod
    async def delete_by_id(file_id: str) -> bool:
        if not _is_mongo_enabled() or not file_id:
            return False
        db = get_mongo_db()
        if db is None:
            return False
        try:
            col = db[TOOL_FILES_COLLECTION]
            doc = await col.find_one({"id": file_id})
            if not doc:
                return False
            if doc.get("gridfs_id") and AsyncIOMotorGridFSBucket is not None:
                bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
                try:
                    await bucket.delete(doc["gridfs_id"])
                    _invalidate_usage_cache(-int(doc.get("file_size") or 0))
                except Exception:
                    pass
            res = await col.delete_one({"_id": doc["_id"]})
            return res.deleted_count > 0
        except Exception as exc:
            logger.warning(f"MongoDB delete_by_id error for '{file_id}': {exc}")
            return False

    @staticmethod
    async def delete_by_prefix(prefix: str) -> int:
        if not _is_mongo_enabled():
            return 0
        db = get_mongo_db()
        if db is None:
            return 0
        norm_prefix = normalize_storage_path(prefix).strip("/")
        if not norm_prefix:
            return 0
        try:
            col = db[TOOL_FILES_COLLECTION]
            pattern = f"^{re.escape(norm_prefix)}(/|$)"
            docs = await col.find({"storage_path": {"$regex": pattern}}).to_list(length=5000)
            if not docs:
                return 0
            reclaimed = 0
            if AsyncIOMotorGridFSBucket is not None:
                bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)
                for d in docs:
                    if d.get("gridfs_id"):
                        try:
                            await bucket.delete(d["gridfs_id"])
                            reclaimed += int(d.get("file_size") or 0)
                        except Exception:
                            pass
            ids = [d["_id"] for d in docs]
            res = await col.delete_many({"_id": {"$in": ids}})
            if reclaimed:
                _invalidate_usage_cache(-reclaimed)
            return int(res.deleted_count)
        except Exception as exc:
            logger.warning(f"MongoDB delete_by_prefix error for '{norm_prefix}': {exc}")
            return 0

    @staticmethod
    async def prune_expired_files(max_age_seconds: Optional[int] = None) -> Dict[str, int]:
        """
        2-Hour MongoDB Expiry & Orphan-Safe GridFS Sweeper Algorithm:
        1. Deletes all ephemeral `tool_files` records older than `max_age_seconds` (default 7200s / 2h)
           along with their GridFS `.files` + `.chunks`.
        2. Sweeps any orphaned or expired GridFS entries in `tool_files_fs.files` (e.g. if MongoDB's
           native TTL index already removed `tool_files` metadata while offline).
        """
        stats = {"expired_docs_deleted": 0, "gridfs_blobs_deleted": 0, "orphans_deleted": 0, "reclaimed_bytes": 0}
        if not _is_mongo_enabled() or AsyncIOMotorGridFSBucket is None:
            return stats
        db = get_mongo_db()
        if db is None:
            return stats

        ttl_sec = _ttl_seconds() if max_age_seconds is None else max(0, int(max_age_seconds))
        now = _utc_now()
        cutoff = now - timedelta(seconds=ttl_sec)
        cutoff_naive = cutoff.replace(tzinfo=None)

        try:
            col = db[TOOL_FILES_COLLECTION]
            fs_col = db[f"{TOOL_FILES_FS_BUCKET}.files"]
            bucket = AsyncIOMotorGridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)

            # Pass 1: Delete expired metadata records + their GridFS chunks
            query = {
                "ttl_exempt": {"$ne": True},
                "$or": [
                    {"expires_at": {"$lte": now}},
                    {"updated_at": {"$lt": cutoff}},
                ],
            }
            expired_docs = await col.find(query, {"_id": 1, "gridfs_id": 1, "file_size": 1}).to_list(length=5000)
            if expired_docs:
                expired_ids = [d["_id"] for d in expired_docs]
                for d in expired_docs:
                    gid = d.get("gridfs_id")
                    if gid:
                        try:
                            await bucket.delete(gid)
                            stats["gridfs_blobs_deleted"] += 1
                            stats["reclaimed_bytes"] += int(d.get("file_size") or 0)
                        except Exception:
                            pass
                res = await col.delete_many({"_id": {"$in": expired_ids}})
                stats["expired_docs_deleted"] = int(res.deleted_count)

            # Pass 2: Sweep aged or orphaned GridFS files left after TTL index deletes
            referenced_cursor = col.find({"gridfs_id": {"$ne": None}}, {"gridfs_id": 1, "ttl_exempt": 1})
            referenced_docs = await referenced_cursor.to_list(length=10000)
            active_gridfs_ids = {d["gridfs_id"] for d in referenced_docs}
            exempt_gridfs_ids = {d["gridfs_id"] for d in referenced_docs if d.get("ttl_exempt")}

            grace_cutoff = cutoff_naive if ttl_sec < 60 else (now - timedelta(seconds=60)).replace(tzinfo=None)
            fs_cursor = fs_col.find({}, {"_id": 1, "length": 1, "uploadDate": 1})
            async for fdoc in fs_cursor:
                fid = fdoc["_id"]
                upload_dt = fdoc.get("uploadDate")
                is_old = upload_dt is not None and upload_dt < cutoff_naive
                is_orphan = fid not in active_gridfs_ids and (upload_dt is None or upload_dt < grace_cutoff)
                if (is_old and fid not in exempt_gridfs_ids) or is_orphan:
                    try:
                        await bucket.delete(fid)
                        stats["orphans_deleted"] += 1
                        stats["reclaimed_bytes"] += int(fdoc.get("length") or 0)
                    except Exception:
                        pass

            _invalidate_usage_cache()
            return stats
        except Exception as exc:
            logger.warning(f"MongoDB 2h prune_expired_files error: {exc}")
            return stats

    @staticmethod
    def prune_expired_files_sync(max_age_seconds: Optional[int] = None) -> Dict[str, int]:
        """Synchronous version of 2-hour MongoDB + GridFS expiration pruning."""
        stats = {"expired_docs_deleted": 0, "gridfs_blobs_deleted": 0, "orphans_deleted": 0, "reclaimed_bytes": 0}
        if not _is_mongo_enabled() or GridFSBucket is None:
            return stats
        db = get_sync_mongo_db()
        if db is None:
            return stats

        ttl_sec = _ttl_seconds() if max_age_seconds is None else max(0, int(max_age_seconds))
        now = _utc_now()
        cutoff = now - timedelta(seconds=ttl_sec)
        cutoff_naive = cutoff.replace(tzinfo=None)

        try:
            col = db[TOOL_FILES_COLLECTION]
            fs_col = db[f"{TOOL_FILES_FS_BUCKET}.files"]
            bucket = GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET)

            query = {
                "ttl_exempt": {"$ne": True},
                "$or": [
                    {"expires_at": {"$lte": now}},
                    {"updated_at": {"$lt": cutoff}},
                ],
            }
            expired_docs = list(col.find(query, {"_id": 1, "gridfs_id": 1, "file_size": 1}))
            if expired_docs:
                expired_ids = [d["_id"] for d in expired_docs]
                for d in expired_docs:
                    gid = d.get("gridfs_id")
                    if gid:
                        try:
                            bucket.delete(gid)
                            stats["gridfs_blobs_deleted"] += 1
                            stats["reclaimed_bytes"] += int(d.get("file_size") or 0)
                        except Exception:
                            pass
                res = col.delete_many({"_id": {"$in": expired_ids}})
                stats["expired_docs_deleted"] = int(res.deleted_count)

            referenced_docs = list(col.find({"gridfs_id": {"$ne": None}}, {"gridfs_id": 1, "ttl_exempt": 1}))
            active_gridfs_ids = {d["gridfs_id"] for d in referenced_docs}
            exempt_gridfs_ids = {d["gridfs_id"] for d in referenced_docs if d.get("ttl_exempt")}

            grace_cutoff = cutoff_naive if ttl_sec < 60 else (now - timedelta(seconds=60)).replace(tzinfo=None)
            for fdoc in fs_col.find({}, {"_id": 1, "length": 1, "uploadDate": 1}):
                fid = fdoc["_id"]
                upload_dt = fdoc.get("uploadDate")
                is_old = upload_dt is not None and upload_dt < cutoff_naive
                is_orphan = fid not in active_gridfs_ids and (upload_dt is None or upload_dt < grace_cutoff)
                if (is_old and fid not in exempt_gridfs_ids) or is_orphan:
                    try:
                        bucket.delete(fid)
                        stats["orphans_deleted"] += 1
                        stats["reclaimed_bytes"] += int(fdoc.get("length") or 0)
                    except Exception:
                        pass

            _invalidate_usage_cache()
            return stats
        except Exception as exc:
            logger.warning(f"MongoDB sync 2h prune_expired_files error: {exc}")
            return stats

    @staticmethod
    async def get_storage_stats() -> Dict[str, Any]:
        """Inspect hybrid storage distribution across local-only and MongoDB GridFS tiers."""
        base_stats: Dict[str, Any] = {
            "mongodb_enabled": _is_mongo_enabled(),
            "circuit_open": _circuit_breaker.is_open(),
            "ttl_seconds": _ttl_seconds(),
            "max_file_bytes": _max_file_bytes(),
            "max_total_bytes": _max_total_bytes(),
            "hybrid_docs": 0,
            "local_only_docs": 0,
            "gridfs_used_bytes": 0,
        }
        if not base_stats["mongodb_enabled"]:
            return base_stats
        db = get_mongo_db()
        if db is None:
            return base_stats
        try:
            col = db[TOOL_FILES_COLLECTION]
            base_stats["hybrid_docs"] = await col.count_documents({"storage_tier": "hybrid"})
            base_stats["local_only_docs"] = await col.count_documents({"storage_tier": "local"})
            base_stats["gridfs_used_bytes"] = await _get_gridfs_used_bytes_async(db, force_refresh=True)
        except Exception:
            pass
        return base_stats


def snapshot_orm_file(obj: Any) -> Optional[Dict[str, Any]]:
    """Extract plain serializable metadata dict from an attached File or SocialMediaDownload ORM row."""
    from app.models.core import File as FileModel
    from app.models.social import SocialMediaDownload

    if isinstance(obj, FileModel):
        status_val = getattr(obj, "status", None)
        if hasattr(status_val, "value"):
            status_val = status_val.value
        cat_val = getattr(obj, "category", None)
        if hasattr(cat_val, "value"):
            cat_val = cat_val.value
        return {
            "kind": "file",
            "id": obj.id,
            "user_id": obj.user_id,
            "file_hash": obj.file_hash,
            "original_filename": obj.original_filename,
            "stored_filename": obj.stored_filename,
            "storage_path": normalize_storage_path(obj.storage_path or ""),
            "mime_type": obj.mime_type,
            "file_size": obj.file_size,
            "file_extension": obj.file_extension,
            "status": str(status_val) if status_val is not None else None,
            "tool_type": obj.tool_type,
            "category": str(cat_val) if cat_val is not None else None,
            "is_output": bool(obj.is_output),
            "parent_file_id": obj.parent_file_id,
            "organization_id": obj.organization_id,
            "created_at": obj.created_at,
            "source": "orm",
        }

    if isinstance(obj, SocialMediaDownload):
        safe_name = os.path.basename(obj.filename or obj.storage_path or "")
        return {
            "kind": "social",
            "id": obj.id,
            "user_id": obj.user_id or "guest",
            "original_filename": safe_name,
            "stored_filename": safe_name,
            "storage_path": f"social/{safe_name}" if safe_name else normalize_storage_path(obj.storage_path or ""),
            "file_size": obj.file_size,
            "status": str(obj.status) if obj.status is not None else "completed",
            "tool_type": "social_download",
            "category": "social",
            "is_output": True,
            "extra_metadata": {
                "platform": obj.platform,
                "source_url": obj.source_url,
                "media_type": obj.media_type,
                "title": obj.title,
                "author": obj.author,
            },
            "created_at": obj.created_at,
            "source": "orm_social",
        }

    return None


async def sync_orm_file_now(obj: Any, file_bytes: Optional[bytes] = None) -> Optional[Dict[str, Any]]:
    """Immediately sync a File/SocialMediaDownload ORM object + optional bytes into MongoDB."""
    snap = snapshot_orm_file(obj)
    if not snap or not _is_mongo_enabled():
        return None
    if snap.get("status") == "deleted":
        await ToolFileRepository.delete_by_path(snap["storage_path"])
        return None
    return await ToolFileRepository.upsert_metadata(snap, file_bytes=file_bytes)


async def _process_committed_orm_events(upserts: List[Dict[str, Any]], deletes: List[Dict[str, Any]]) -> None:
    for d in deletes:
        if d.get("storage_path"):
            await ToolFileRepository.delete_by_path(d["storage_path"])
        elif d.get("id"):
            await ToolFileRepository.delete_by_id(d["id"])
    for u in upserts:
        if u.get("status") == "deleted":
            await ToolFileRepository.delete_by_path(u.get("storage_path", ""))
        else:
            await ToolFileRepository.upsert_metadata(u)


def _process_committed_orm_events_sync(upserts: List[Dict[str, Any]], deletes: List[Dict[str, Any]]) -> None:
    for u in upserts:
        if u.get("status") == "deleted":
            db = get_sync_mongo_db()
            if db is not None and u.get("storage_path"):
                try:
                    col = db[TOOL_FILES_COLLECTION]
                    doc = col.find_one({"storage_path": u["storage_path"]})
                    if doc:
                        if doc.get("gridfs_id") and GridFSBucket is not None:
                            try:
                                GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET).delete(doc["gridfs_id"])
                            except Exception:
                                pass
                        col.delete_one({"_id": doc["_id"]})
                except Exception:
                    pass
        else:
            ToolFileRepository.upsert_metadata_sync(u)

    if deletes:
        db = get_sync_mongo_db()
        if db is not None:
            col = db[TOOL_FILES_COLLECTION]
            for d in deletes:
                try:
                    query = {"storage_path": d["storage_path"]} if d.get("storage_path") else {"id": d.get("id")}
                    doc = col.find_one(query)
                    if doc:
                        if doc.get("gridfs_id") and GridFSBucket is not None:
                            try:
                                GridFSBucket(db, bucket_name=TOOL_FILES_FS_BUCKET).delete(doc["gridfs_id"])
                            except Exception:
                                pass
                        col.delete_one({"_id": doc["_id"]})
                except Exception:
                    pass


async def flush_pending_mongo_syncs() -> None:
    """Await any queued post-commit MongoDB file sync tasks cleanly."""
    if not _PENDING_SYNC_TASKS:
        return
    tasks = list(_PENDING_SYNC_TASKS)
    await asyncio.gather(*tasks, return_exceptions=True)


def register_mongo_file_hooks() -> None:
    """Attach idempotent SQLAlchemy session listeners so committed tool files always sync to MongoDB."""
    global _HOOKS_REGISTERED
    if _HOOKS_REGISTERED:
        return
    _HOOKS_REGISTERED = True

    from sqlalchemy import event
    from sqlalchemy.orm import Session

    @event.listens_for(Session, "after_flush")
    def _after_flush(session: Session, flush_context: Any) -> None:
        if not _is_mongo_enabled():
            return
        upserts: Dict[str, Dict[str, Any]] = session.info.setdefault("_mongo_pending_upserts", {})
        deletes: Dict[str, Dict[str, Any]] = session.info.setdefault("_mongo_pending_deletes", {})

        for obj in list(session.new) + list(session.dirty):
            snap = snapshot_orm_file(obj)
            if snap and snap.get("storage_path"):
                key = snap["storage_path"]
                upserts[key] = snap
                deletes.pop(key, None)

        for obj in list(session.deleted):
            snap = snapshot_orm_file(obj)
            if snap and (snap.get("storage_path") or snap.get("id")):
                key = snap.get("storage_path") or snap["id"]
                deletes[key] = snap
                upserts.pop(key, None)

    @event.listens_for(Session, "after_rollback")
    def _after_rollback(session: Session) -> None:
        session.info.pop("_mongo_pending_upserts", None)
        session.info.pop("_mongo_pending_deletes", None)

    @event.listens_for(Session, "after_commit")
    def _after_commit(session: Session) -> None:
        upserts = list(session.info.pop("_mongo_pending_upserts", {}).values())
        deletes = list(session.info.pop("_mongo_pending_deletes", {}).values())
        if (not upserts and not deletes) or not _is_mongo_enabled():
            return

        try:
            loop = asyncio.get_running_loop()
            task = loop.create_task(_process_committed_orm_events(upserts, deletes))
            _PENDING_SYNC_TASKS.add(task)
            task.add_done_callback(_PENDING_SYNC_TASKS.discard)
        except RuntimeError:
            _process_committed_orm_events_sync(upserts, deletes)


register_mongo_file_hooks()
