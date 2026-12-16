"""
ConvertXAI — File Upload & Management API
"""

import logging
import mimetypes
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import quote, unquote

from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import case, desc, func, select
from sqlalchemy import update as sql_update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.dependencies import get_current_user, get_current_user_or_guest, get_optional_user
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.security.file_validation_hardening import validate_upload_magic_bytes
from app.services.storage.storage_service import check_storage_capacity, generate_storage_path, storage
from app.utils.observability import log_event

router = APIRouter(prefix="/api/files", tags=["Files"])
logger = logging.getLogger("convertxai.api.files")

_MAX_UPLOADS_PER_HOUR = 50  # Per-user upload frequency throttle
_GUEST_USER_ID = "guest_user_id"  # Sentinel ID for unauthenticated guest sessions

# Canonical MIME-type → file-extension map (module-level, not rebuilt per-request)
_MIME_EXT_MAP: dict[str, str] = {
    "application/zip": ".zip",
    "application/x-zip-compressed": ".zip",
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "text/plain": ".txt",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
}


class PresignUploadRequest(BaseModel):
    filename: str
    category: Optional[str] = "document"
    mime_type: Optional[str] = "application/octet-stream"
    file_size: Optional[int] = 0


class ShareLinkRequest(BaseModel):
    token: Optional[str] = None
    filename: Optional[str] = None


def _infer_upload_category(filename: str, explicit_category: Optional[str]) -> str:
    """Resolve explicit upload category or infer a safe category from filename extension."""
    cleaned = (explicit_category or "").strip().lower()
    if cleaned and cleaned != "auto":
        return cleaned
    ext = Path(filename or "").suffix.lower()
    if ext in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff", ".tif", ".ico"}:
        return "image"
    if ext in {".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac"}:
        return "audio"
    if ext in {".mp4", ".webm", ".mov", ".avi", ".mkv", ".flv", ".mpeg"}:
        return "video"
    return "document"


async def _validate_and_scan_upload(
    file: UploadFile,
    current_user: User,
    db: AsyncSession,
    category: Optional[str] = None,
) -> tuple[bytes, str, str, str, str]:
    """Read upload bytes and enforce tier quota, disk headroom, throttle, magic bytes, and AV scan."""
    from app.security.antivirus import enforce_clean_file
    from app.security.plan_limits import check_max_file_size, check_storage_quota

    file_bytes = await file.read()
    file_size = len(file_bytes)
    if file_size == 0:
        raise HTTPException(status_code=400, detail="File is empty")

    check_max_file_size(current_user, file_size)
    check_storage_quota(current_user, incoming_bytes=file_size)
    check_storage_capacity(incoming_bytes=file_size)

    one_hour_ago = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
    uploads_this_hour = (
        await db.scalar(
            select(func.count(FileModel.id)).where(
                FileModel.user_id == current_user.id,
                FileModel.created_at >= one_hour_ago,
            )
        )
        or 0
    )
    if uploads_this_hour >= _MAX_UPLOADS_PER_HOUR:
        raise HTTPException(
            status_code=429,
            detail=f"Upload limit reached: max {_MAX_UPLOADS_PER_HOUR} uploads per hour. Try again later.",
            headers={"Retry-After": "3600"},
        )

    resolved_cat = _infer_upload_category(file.filename or "", category)
    validation = validate_upload_magic_bytes(file_bytes, category=resolved_cat, filename=file.filename or "")
    if not validation["valid"]:
        if validation["is_dangerous"]:
            logger.warning(
                f"[SECURITY] Dangerous file upload blocked: user={current_user.id} "
                f"file='{file.filename}' detected_mime={validation['detected_mime']}"
            )
            raise HTTPException(
                status_code=415,
                detail="This file type is not permitted and has been blocked for security reasons.",
            )
        raise HTTPException(
            status_code=415,
            detail=f"File type not allowed for category '{resolved_cat}': {validation['reason']}",
        )

    await enforce_clean_file(file_bytes, file.filename or "")

    detected_mime = detect_mime_type(file_bytes, file.filename or "")
    safe_name = sanitize_filename(file.filename or "upload")
    ext = Path(safe_name).suffix.lower()
    return file_bytes, detected_mime, safe_name, ext, resolved_cat


async def _lookup_active_file(db: AsyncSession, file_id: str) -> Optional[FileModel]:
    """Fetch a non-deleted FileModel by primary ID or fallback storage key."""
    result = await db.execute(
        select(FileModel).where(
            FileModel.id == file_id,
            FileModel.status != FileStatus.DELETED,
        )
    )
    found = result.scalar_one_or_none()
    if found:
        return found
    result = await db.execute(
        select(FileModel).where(
            (FileModel.storage_path == file_id) | (FileModel.stored_filename == file_id),
            FileModel.status != FileStatus.DELETED,
        )
    )
    return result.scalar_one_or_none()


async def _resolve_optional_download_user(
    current_user: Optional[User],
    auth_token: Optional[str],
    db: AsyncSession,
) -> Optional[User]:
    """Resolve optional user from Bearer/token OR fallback auth_token query parameter."""
    if current_user is not None:
        return current_user
    if auth_token and auth_token.strip():
        try:
            return await get_current_user(token=auth_token.strip(), db=db)
        except HTTPException:
            return None
    return None


def _verify_download_or_share_token(
    f: FileModel,
    url_file_id: str,
    token: Optional[str],
) -> tuple[bool, bool]:
    """Return (is_share_token, is_direct_token) for a signed download query token."""
    if not token:
        return False, False
    from app.services.storage.storage_service import verify_signed_download_token

    is_share_token = verify_signed_download_token(f"share:{f.id}", token) or (
        url_file_id != f.id and verify_signed_download_token(f"share:{url_file_id}", token)
    )
    is_direct_token = (
        verify_signed_download_token(url_file_id, token)
        or (f.id != url_file_id and verify_signed_download_token(f.id, token))
        or verify_signed_download_token(f.storage_path, token)
    )
    return is_share_token, is_direct_token


def _build_share_download_path(file_id: str, filename: str, share_token: str) -> str:
    """Build a canonical tokenized download URL path safe for cross-origin sharing."""
    safe_name = quote(filename or "download", safe="")
    return f"/api/files/download/{file_id}/{safe_name}?token={share_token}"


@router.post("/presign-upload")
async def presign_upload_endpoint(
    data: PresignUploadRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Generate a direct presigned upload URL for large files (>50MB).
    Bypasses API server proxy memory overhead.
    """
    # Pre-flight check: ensure server/storage has sufficient free disk space
    check_storage_capacity(incoming_bytes=data.file_size or 0)

    safe_name = sanitize_filename(data.filename or "upload.bin")
    storage_path = generate_storage_path(current_user.id, safe_name, data.category or "uploads")
    mime = data.mime_type or "application/octet-stream"

    presign_info = storage.generate_presigned_upload_url(storage_path, content_type=mime, expires_in=3600)

    file_id = str(uuid.uuid4())
    db_file = FileModel(
        id=file_id,
        user_id=current_user.id,
        original_filename=safe_name,
        stored_filename=os.path.basename(storage_path),
        storage_path=storage_path,
        mime_type=mime,
        file_size=data.file_size or 0,
        file_extension=Path(safe_name).suffix.lower(),
        status=FileStatus.PENDING.value,
        category=ToolCategory(data.category)
        if data.category in [c.value for c in ToolCategory]
        else ToolCategory.DOCUMENT,
    )
    db.add(db_file)
    await db.flush()
    await db.commit()
    await db.refresh(db_file)

    return {
        "file_id": file_id,
        "upload_url": presign_info["upload_url"],
        "storage_path": storage_path,
        "method": presign_info.get("method", "PUT"),
        "headers": presign_info.get("headers", {}),
        "expires_in": presign_info.get("expires_in", 3600),
    }


@router.post("/upload/direct")
async def upload_direct_local(
    path: str = Query(...),
    token: str = Query(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Direct upload receiver for local storage provider fallback."""
    from app.security.antivirus import enforce_clean_file
    from app.security.file_validation_hardening import detect_mime_from_magic_bytes
    from app.services.storage.storage_service import verify_signed_download_token

    if not verify_signed_download_token(path, token):
        raise HTTPException(403, "Invalid or expired upload token")

    # Pre-flight disk space headroom guard
    check_storage_capacity(incoming_bytes=file.size or 0)

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="File is empty")

    # Block dangerous magic-byte signatures & run antivirus scan before storing
    detected_sig, is_dangerous = detect_mime_from_magic_bytes(content[:512])
    if is_dangerous:
        logger.warning(f"[SECURITY] Dangerous direct upload blocked: path={path} sig={detected_sig}")
        raise HTTPException(
            status_code=415, detail="This file type is not permitted and has been blocked for security reasons."
        )
    await enforce_clean_file(content, file.filename or os.path.basename(path))

    await storage.upload(content, path, file.content_type or "application/octet-stream")

    result = await db.execute(select(FileModel).where(FileModel.storage_path == path))
    f = result.scalar_one_or_none()
    if f:
        f.status = FileStatus.COMPLETED.value
        f.file_size = len(content)
        await db.commit()
        from app.services.tool_file_mongo import sync_orm_file_now

        await sync_orm_file_now(f, file_bytes=content)

    return {"status": "uploaded", "storage_path": path, "size": len(content)}


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload a file and store it in the system."""
    file_bytes, detected_mime, safe_name, ext, _resolved_cat = await _validate_and_scan_upload(
        file, current_user, db, category=category
    )
    file_size = len(file_bytes)
    storage_path = generate_storage_path(current_user.id, safe_name)
    await storage.upload(file_bytes, storage_path, detected_mime)

    db_file = FileModel(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        original_filename=safe_name,
        stored_filename=os.path.basename(storage_path),
        storage_path=storage_path,
        mime_type=detected_mime,
        file_size=file_size,
        file_extension=ext,
        status=FileStatus.UPLOADED.value,
        category=category,
    )
    db.add(db_file)
    await db.flush()

    await db.execute(
        sql_update(User)
        .where(User.id == current_user.id)
        .values(storage_used_bytes=User.storage_used_bytes + file_size)
    )
    await db.flush()
    await db.commit()
    await db.refresh(db_file)

    log_event(
        "file.uploaded",
        user_id=current_user.id,
        file_id=db_file.id,
        file_size=file_size,
        mime_type=detected_mime,
    )

    return {
        "id": db_file.id,
        "filename": safe_name,
        "mime_type": detected_mime,
        "size": file_size,
        "status": "uploaded",
    }


@router.post("/share")
async def share_uploaded_file(
    file: UploadFile = File(...),
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Persist a client-generated or uploaded file briefly (2h) and return a shareable download link."""
    from app.services.storage.storage_service import generate_signed_download_token

    file_bytes, detected_mime, safe_name, ext, resolved_cat = await _validate_and_scan_upload(
        file, current_user, db, category=category
    )
    file_size = len(file_bytes)
    storage_path = generate_storage_path(current_user.id, safe_name, "outputs")
    await storage.upload(file_bytes, storage_path, detected_mime)

    db_file = FileModel(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        original_filename=safe_name,
        stored_filename=os.path.basename(storage_path),
        storage_path=storage_path,
        mime_type=detected_mime,
        file_size=file_size,
        file_extension=ext,
        status=FileStatus.COMPLETED.value,
        tool_type="shared_file",
        category=resolved_cat if resolved_cat in {c.value for c in ToolCategory} else ToolCategory.DOCUMENT.value,
        is_output=True,
    )
    db.add(db_file)
    await db.flush()
    await db.commit()
    await db.refresh(db_file)

    share_token = generate_signed_download_token(f"share:{db_file.id}", expires_in=7200)
    download_url = _build_share_download_path(db_file.id, safe_name, share_token)

    return {
        "file_id": db_file.id,
        "filename": safe_name,
        "size": file_size,
        "expires_in": 7200,
        "download_url": download_url,
        "share_url": download_url,
    }


@router.post("/{file_id}/share-link")
async def create_file_share_link(
    file_id: str,
    body: Optional[ShareLinkRequest] = Body(default=None),
    token: Optional[str] = Query(None),
    filename: Optional[str] = Query(None),
    auth_token: Optional[str] = Query(None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Issue a signed 2-hour shareable download URL without exposing caller JWT credentials."""
    from app.services.storage.storage_service import generate_signed_download_token

    f = await _lookup_active_file(db, file_id)
    if not f:
        raise HTTPException(status_code=404, detail="File not found")

    caller = await _resolve_optional_download_user(current_user, auth_token, db)
    provided_token = (body.token if body and body.token else token) or None
    is_share_tok, is_direct_tok = _verify_download_or_share_token(f, file_id, provided_token)
    is_owner = bool(caller is not None and (f.user_id == caller.id or getattr(caller, "role", None) == "admin"))
    if not (is_owner or f.user_id == _GUEST_USER_ID or is_share_tok or is_direct_tok):
        raise HTTPException(status_code=404, detail="File not found")

    if getattr(f, "is_output", False) and getattr(f, "tool_type", None) and f.tool_type != "shared_file":
        from app.security.plan_limits import check_tool_access
        from app.services.tool_registry import resolve_tool_id, tool_registry

        mapped_tool_id = resolve_tool_id(str(f.tool_type), category=getattr(f, "category", None))
        if tool_registry.get_tool(mapped_tool_id, category=getattr(f, "category", None)):
            check_tool_access(caller, mapped_tool_id, category=getattr(f, "category", None))

    preferred_name = (body.filename if body and body.filename else filename) or f.original_filename or "download"
    share_token = generate_signed_download_token(f"share:{f.id}", expires_in=7200)
    download_url = _build_share_download_path(f.id, preferred_name, share_token)

    return {
        "file_id": f.id,
        "filename": preferred_name,
        "expires_in": 7200,
        "download_url": download_url,
        "share_url": download_url,
    }


@router.get("")
async def list_files(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    category: Optional[str] = None,
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List current user's files with pagination."""
    query = select(FileModel).where(
        FileModel.user_id == current_user.id,
        FileModel.status != FileStatus.DELETED,
    )
    if category:
        query = query.where(func.lower(FileModel.category) == category.strip().lower())
    if status:
        query = query.where(FileModel.status == status)

    query = query.order_by(desc(FileModel.created_at))

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total = await db.scalar(count_query) or 0

    # Paginate
    query = query.offset((page - 1) * per_page).limit(per_page)
    result = await db.execute(query)
    files = result.scalars().all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "items": [
            {
                "id": f.id,
                "filename": f.original_filename,
                "mime_type": f.mime_type,
                "size": f.file_size,
                "status": f.status,
                "category": f.category,
                "tool_type": f.tool_type,
                "is_output": f.is_output,
                "created_at": f.created_at.isoformat() if f.created_at else None,
                "download_url": storage.get_url(f.id, f.original_filename),
            }
            for f in files
        ],
    }


@router.get("/{file_id}")
async def get_file(
    file_id: str,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Get file details by ID."""
    result = await db.execute(
        select(FileModel).where(
            FileModel.id == file_id,
            FileModel.status != FileStatus.DELETED,
        )
    )
    f = result.scalar_one_or_none()
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    # Security Essential #10: IDOR protection - return 404 instead of 403 to prevent enumeration
    is_owner = f.user_id == current_user.id
    is_admin = getattr(current_user, "role", None) == "admin"
    is_guest_file = f.user_id == _GUEST_USER_ID
    if not (is_owner or is_admin or is_guest_file):
        raise HTTPException(status_code=404, detail="File not found")

    return {
        "id": f.id,
        "filename": f.original_filename,
        "mime_type": f.mime_type,
        "size": f.file_size,
        "status": f.status,
        "category": f.category,
        "tool_type": f.tool_type,
        "created_at": f.created_at.isoformat() if f.created_at else None,
        "download_url": storage.get_url(f.id, f.original_filename),
    }


@router.get("/download/{file_id}")
@router.get("/download/{file_id}/{filename:path}")
@router.head("/download/{file_id}")
@router.head("/download/{file_id}/{filename:path}")
async def download_file(
    file_id: str,
    filename: Optional[str] = None,
    token: Optional[str] = Query(None),
    auth_token: Optional[str] = Query(None),
    inline: bool = Query(False),
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Download a file by ID or path."""
    f = await _lookup_active_file(db, file_id)
    if not f:
        raise HTTPException(status_code=404, detail="File not found")

    caller = await _resolve_optional_download_user(current_user, auth_token, db)
    is_owner = bool(caller is not None and (f.user_id == caller.id or getattr(caller, "role", None) == "admin"))
    is_share_token, is_direct_token = _verify_download_or_share_token(f, file_id, token)
    has_access = is_owner or f.user_id == _GUEST_USER_ID or is_share_token or is_direct_token

    if not has_access:
        raise HTTPException(status_code=404, detail="File not found")

    # Enforce subscription & operational availability at download time; share tokens already passed owner check
    if getattr(f, "is_output", False) and getattr(f, "tool_type", None) and f.tool_type != "shared_file":
        from app.security.plan_limits import check_tool_access, check_tool_operational
        from app.services.tool_registry import resolve_tool_id, tool_registry

        mapped_tool_id = resolve_tool_id(str(f.tool_type), category=getattr(f, "category", None))
        tool_cfg = tool_registry.get_tool(mapped_tool_id, category=getattr(f, "category", None))
        if tool_cfg:
            if is_share_token:
                check_tool_operational(caller, mapped_tool_id, category=getattr(f, "category", None))
            else:
                check_tool_access(caller, mapped_tool_id, category=getattr(f, "category", None))

    try:
        file_bytes = await storage.download(f.storage_path)
    except FileNotFoundError:
        from app.services.tool_file_mongo import ToolFileRepository

        file_bytes = await ToolFileRepository.get_file_bytes_by_id(f.id)
        if file_bytes is None:
            raise HTTPException(status_code=404, detail="File payload not found")

    # Determine accurate download filename
    raw_name = unquote(filename) if filename else (f.original_filename or f.stored_filename or "download")
    dl_name = raw_name.strip()

    # Determine canonical extension using module-level _MIME_EXT_MAP
    canonical_ext = None
    if f.file_extension:
        ext = f.file_extension.strip()
        canonical_ext = ext if ext.startswith(".") else f".{ext}"
    elif f.mime_type and f.mime_type.lower() in _MIME_EXT_MAP:
        canonical_ext = _MIME_EXT_MAP[f.mime_type.lower()]
    elif f.stored_filename and "." in f.stored_filename:
        canonical_ext = Path(f.stored_filename).suffix.lower()

    # Ensure dl_name ends with canonical extension if present
    if canonical_ext and not dl_name.lower().endswith(canonical_ext.lower()):
        # Strip trailing partial or incorrect extension if it exists
        dl_name = f"{dl_name}{canonical_ext}"

    # RFC 6266 & RFC 5987 standard compliance:
    safe_ascii_name = re.sub(r'[\r\n",;/\\]', "_", dl_name).encode("ascii", "ignore").decode("ascii").strip()
    if not safe_ascii_name:
        safe_ascii_name = f"download{canonical_ext or ''}"
    encoded_name = quote(dl_name, safe="")

    media_type = f.mime_type
    if not media_type or media_type == "application/octet-stream":
        guessed, _ = mimetypes.guess_type(dl_name)
        media_type = guessed or "application/octet-stream"

    # Always provide both ASCII quoted filename and RFC 5987 UTF-8 encoded filename.
    # Force attachment for active markup/script types even when inline=1 is requested.
    normalized_mime = (media_type or "").lower()
    is_unsafe_inline = normalized_mime in (
        "text/html",
        "application/xhtml+xml",
        "image/svg+xml",
        "application/javascript",
        "text/javascript",
    ) or safe_ascii_name.lower().endswith((".html", ".htm", ".xhtml", ".svg", ".js", ".mjs"))
    disposition = "inline" if (inline and not is_unsafe_inline) else "attachment"
    content_disp = f"{disposition}; filename=\"{safe_ascii_name}\"; filename*=UTF-8''{encoded_name}"

    headers = {
        "Content-Disposition": content_disp,
        "Content-Length": str(len(file_bytes)),
        "Access-Control-Expose-Headers": "Content-Disposition, Content-Length",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
    }

    return Response(
        content=file_bytes,
        media_type=media_type or "application/octet-stream",
        headers=headers,
    )


@router.delete("/{file_id}")
async def delete_file(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Soft-delete a file."""
    result = await db.execute(
        select(FileModel).where(
            FileModel.id == file_id,
            FileModel.user_id == current_user.id,
            FileModel.status != FileStatus.DELETED,
        )
    )
    f = result.scalar_one_or_none()
    if not f:
        raise HTTPException(status_code=404, detail="File not found")

    # Delete from storage FIRST (idempotent) — prevents TOCTOU where the blob is
    # removed from disk/S3 but the DB soft-delete rolls back due to a later exception.
    try:
        await storage.delete(f.storage_path)
    except Exception as _storage_err:
        logger.warning(f"Storage delete non-fatal for file {file_id}: {_storage_err}")

    f.status = FileStatus.DELETED.value
    # Atomic decrement — prevents read-modify-write race on concurrent requests
    await db.execute(
        sql_update(User)
        .where(User.id == current_user.id)
        .values(
            storage_used_bytes=case(
                (User.storage_used_bytes > (f.file_size or 0), User.storage_used_bytes - (f.file_size or 0)),
                else_=0,
            )
        )
    )
    await db.flush()
    await db.commit()

    log_event(
        "file.deleted",
        user_id=current_user.id,
        file_id=file_id,
        file_size=f.file_size,
    )

    return {"message": "File deleted"}


# ── Static File Download Endpoint (Local Storage Fallback) ─────────────────────


@router.get("/raw/{path:path}")
@router.get("/static/{path:path}")
@router.head("/raw/{path:path}")
@router.head("/static/{path:path}")
async def serve_local_file(request: Request, path: str, token: str | None = None, inline: bool = Query(False)):
    """Serve files from local storage with path traversal protection, signed token authorization, and ETag caching."""
    from app.services.storage.storage_service import verify_signed_download_token

    clean_path = path.lstrip("/\\")
    base_dir = os.path.realpath(settings.storage_local_path)
    full_path = os.path.realpath(os.path.join(base_dir, clean_path))

    # Strict path traversal boundary check
    try:
        if os.path.commonpath([full_path, base_dir]) != base_dir:
            raise HTTPException(403, "Access denied: path traversal detected")
    except ValueError:
        raise HTTPException(403, "Access denied: path traversal detected")

    # Reject hidden or sensitive system files (.env, .git, etc.)
    if any(segment.startswith(".") for segment in Path(clean_path).parts):
        raise HTTPException(403, "Access denied: protected file")

    if not os.path.exists(full_path):
        raise HTTPException(404, "File not found")

    # Public folder check; otherwise require signed token
    is_public = clean_path.startswith("public/") or clean_path.startswith("avatars/")
    if not is_public:
        if not token or not verify_signed_download_token(clean_path, token):
            raise HTTPException(403, "Access denied: valid signed token required")

    # HTTP 304 Not Modified validation via ETag
    stat = os.stat(full_path)
    etag = f'W/"{int(stat.st_mtime)}-{stat.st_size}"'
    client_etag = request.headers.get("if-none-match")
    cache_control = "public, max-age=86400, stale-while-revalidate=3600" if is_public else "private, max-age=3600"

    if client_etag and client_etag.strip('"') == etag.strip('"'):
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": cache_control})

    safe_name = os.path.basename(path)
    guessed_mime, _ = mimetypes.guess_type(safe_name)
    is_unsafe_inline = (guessed_mime or "").lower() in (
        "text/html",
        "application/xhtml+xml",
        "image/svg+xml",
        "application/javascript",
        "text/javascript",
    ) or safe_name.lower().endswith((".html", ".htm", ".xhtml", ".svg", ".js", ".mjs"))
    disposition = "inline" if (inline and not is_unsafe_inline) else "attachment"
    response = FileResponse(full_path, filename=safe_name, content_disposition_type=disposition)
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = cache_control
    response.headers["Content-Security-Policy"] = (
        "default-src 'self' blob: data:; object-src 'self' blob: data:; frame-ancestors 'self'"
        if disposition == "inline"
        else "default-src 'none'; sandbox"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
