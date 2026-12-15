"""
ConvertXAI — File Validation Security
"""

import hashlib
import mimetypes
from pathlib import Path
from typing import Optional

try:
    import magic
except ImportError:
    magic = None

from app.config import settings

# Allowed MIME types per category
ALLOWED_PDF = {"application/pdf"}
ALLOWED_DOCUMENT = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-powerpoint",
    "text/plain",
    "text/html",
    "text/markdown",
    "text/csv",
}
ALLOWED_IMAGE = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/tiff",
    "image/bmp",
}
ALLOWED_AUDIO = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/aac",
    "audio/ogg",
    "audio/flac",
    "audio/x-flac",
    "audio/mp4",
}
ALLOWED_VIDEO = {
    "video/mp4",
    "video/quicktime",
    "video/x-msvideo",
    "video/x-matroska",
    "video/webm",
    "video/mpeg",
    "video/x-ms-wmv",
}


def detect_mime_type(file_bytes: bytes, filename: str) -> str:
    """
    Detect MIME type from file content (not extension).
    Falls back to mimetypes if python-magic is unavailable.
    """
    if magic:
        try:
            mime = magic.from_buffer(file_bytes[:2048], mime=True)
            if mime:
                return mime
        except Exception:
            pass
    guessed, _ = mimetypes.guess_type(filename)
    return guessed or "application/octet-stream"


def is_safe_filename(filename: str) -> bool:
    """Check that the filename doesn't contain path traversal sequences."""
    return ".." not in filename and "/" not in filename and "\\" not in filename


def sanitize_filename(filename: str) -> str:
    """Return a safe version of the filename."""
    name = Path(filename).name
    safe = "".join(c for c in name if c.isalnum() or c in "._- ")
    return safe[:200] or "file"


def validate_file_size(size: int, category: str) -> bool:
    """Validate file size against configured limits."""
    limits = {
        "pdf": settings.max_pdf_size,
        "image": settings.max_image_size,
        "audio": settings.max_audio_size,
        "video": settings.max_video_size,
        "document": settings.max_doc_size,
    }
    limit = limits.get(category, settings.max_doc_size)
    return size <= limit


def get_file_hash(file_bytes: bytes) -> str:
    """Compute SHA-256 hash of file content."""
    return hashlib.sha256(file_bytes).hexdigest()


async def check_file_duplicate(file_hash: str, user_id: str, db) -> Optional[str]:
    """
    Check if a file with the same SHA-256 hash already exists for this user.
    Returns the existing file ID if found, None otherwise.
    Enables storage deduplication by reusing existing uploads.
    """
    if not file_hash:
        return None
    from sqlalchemy import select

    try:
        from app.models.core import File, FileStatus

        result = await db.execute(
            select(File.id)
            .where(
                File.user_id == user_id,
                File.file_hash == file_hash,
                File.status != FileStatus.DELETED.value,
            )
            .limit(1)
        )
        return result.scalar_one_or_none()
    except Exception:
        return None


_SAFE_INLINE_DOCUMENT_MIMES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
    }
)

_UNSAFE_INLINE_EXTENSIONS = (
    ".html",
    ".htm",
    ".xhtml",
    ".svg",
    ".svgz",
    ".xml",
    ".js",
    ".mjs",
    ".swf",
)


def build_safe_document_response(
    content: bytes,
    filename: Optional[str],
    media_type: Optional[str],
    *,
    default_filename: str = "document",
    inline: bool = True,
):
    """
    Build a hardened FastAPI Response for user/admin-uploaded documents.
    Forces attachment disposition and neutral media type for active HTML/SVG/JS types,
    sanitizes Content-Disposition filenames against header injection, and enforces nosniff.
    """
    from urllib.parse import quote

    from fastapi.responses import Response

    raw_name = Path(filename or default_filename).name or default_filename
    safe_name = sanitize_filename(raw_name.replace("\r", "").replace("\n", "").replace('"', "")) or default_filename
    safe_ascii = safe_name.encode("ascii", "ignore").decode("ascii").strip() or default_filename
    encoded_name = quote(safe_name)

    normalized_mime = (media_type or "application/octet-stream").split(";")[0].strip().lower()
    is_unsafe = normalized_mime not in _SAFE_INLINE_DOCUMENT_MIMES or safe_name.lower().endswith(
        _UNSAFE_INLINE_EXTENSIONS
    )

    disposition = "inline" if (inline and not is_unsafe) else "attachment"
    served_mime = "application/octet-stream" if is_unsafe else normalized_mime

    headers = {
        "Content-Disposition": f"{disposition}; filename=\"{safe_ascii}\"; filename*=UTF-8''{encoded_name}",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, private",
    }
    if is_unsafe or disposition == "attachment":
        headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    elif served_mime != "application/pdf":
        headers["Content-Security-Policy"] = "default-src 'none'"

    return Response(content=content, media_type=served_mime, headers=headers)
