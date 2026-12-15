"""
ConvertXAI — Social Media Tools API Router
Exposes URL validation, metadata analysis, media download, and history endpoints.
"""

import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, Response, StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import DownloadStatus, SocialMediaDownload, User
from app.schemas.social import (
    AnalyzeURLRequest,
    AnalyzeURLResponse,
    DownloadMediaRequest,
    DownloadMediaResponse,
    MediaOptionSchema,
    SocialMediaHistoryItem,
    SocialMediaHistoryResponse,
    ValidateURLRequest,
    ValidateURLResponse,
)
from app.security.dependencies import get_current_user_or_guest, get_optional_user
from app.security.rate_limiter import social_rate_limiter
from app.services.social.social_service import TEMP_SOCIAL_DIR, social_service

router = APIRouter(prefix="/api/social", tags=["Social Media Tools"])

import json
import time
from typing import Any, Tuple

from app.security.rate_limiter import _get_redis_client

# Clustered cache: Redis with in-memory fallback and TTL cleanup
_IN_MEMORY_SOCIAL_CACHE: Dict[str, Tuple[float, Dict[str, Any]]] = {}


async def save_analyzed_item(item_id: str, item_data: dict, ttl_seconds: int = 900) -> None:
    """Cache analyzed media item in Redis (if available) with in-memory fallback."""
    serializable = dict(item_data)
    if "options" in serializable and serializable["options"]:
        serializable["options"] = [
            opt
            if isinstance(opt, dict)
            else {
                "id": getattr(opt, "id", ""),
                "label": getattr(opt, "label", ""),
                "format": getattr(opt, "format", ""),
                "quality": getattr(opt, "quality", ""),
                "media_type": getattr(opt, "media_type", ""),
                "download_url": getattr(opt, "download_url", None),
                "file_size_approx": getattr(opt, "file_size_approx", None),
                "downloadable": getattr(opt, "downloadable", True),
            }
            for opt in serializable["options"]
        ]

    client = await _get_redis_client()
    if client:
        try:
            await client.set(f"social:item:{item_id}", json.dumps(serializable), ex=ttl_seconds)
            return
        except Exception:
            pass

    now = time.time()
    expired = [k for k, (exp, _) in _IN_MEMORY_SOCIAL_CACHE.items() if exp < now]
    for k in expired:
        _IN_MEMORY_SOCIAL_CACHE.pop(k, None)
    _IN_MEMORY_SOCIAL_CACHE[item_id] = (now + ttl_seconds, serializable)


async def get_analyzed_item(item_id: str) -> Optional[dict]:
    """Retrieve analyzed media item from Redis or in-memory fallback."""
    client = await _get_redis_client()
    if client:
        try:
            raw = await client.get(f"social:item:{item_id}")
            if raw:
                return json.loads(raw)
        except Exception:
            pass

    now = time.time()
    if item_id in _IN_MEMORY_SOCIAL_CACHE:
        exp, data = _IN_MEMORY_SOCIAL_CACHE[item_id]
        if exp > now:
            return data
        _IN_MEMORY_SOCIAL_CACHE.pop(item_id, None)
    return None


@router.post("/validate", response_model=ValidateURLResponse, dependencies=[Depends(social_rate_limiter)])
async def validate_social_url(data: ValidateURLRequest):
    """
    Validate social media URL syntax and platform support.
    """
    url = data.url.strip() if data.url else ""
    is_valid, platform, message = social_service.validate_url(url)
    return ValidateURLResponse(
        valid=is_valid,
        platform=platform,
        message=message,
    )


@router.post("/analyze", response_model=AnalyzeURLResponse, dependencies=[Depends(social_rate_limiter)])
async def analyze_social_url(data: AnalyzeURLRequest):
    """
    Analyze public URL, verify permissions, retrieve metadata, thumbnail & available options.
    """
    url = data.url.strip() if data.url else ""
    if not url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This URL is not supported.",
        )

    try:
        metadata = await social_service.analyze_url(url, data.platform)

        options_schema = [
            MediaOptionSchema(
                id=opt.id,
                label=opt.label,
                format=opt.format,
                quality=opt.quality,
                media_type=opt.media_type,
                file_size_approx=opt.file_size_approx,
                downloadable=opt.downloadable,
            )
            for opt in metadata.options
        ]

        item_id = str(uuid.uuid4())
        item_data = {
            "id": item_id,
            "platform": metadata.platform,
            "source_url": metadata.source_url,
            "media_type": metadata.media_type,
            "status": DownloadStatus.AVAILABLE.value,
            "title": metadata.title,
            "author": metadata.author,
            "thumbnail_url": metadata.thumbnail_url,
            "video_preview_url": metadata.video_preview_url,
            "duration": metadata.duration,
            "is_public": metadata.is_public,
            "options": metadata.options,
        }

        # Cache item for download phase
        await save_analyzed_item(item_id, item_data)

        return AnalyzeURLResponse(
            id=item_id,
            platform=metadata.platform,
            source_url=metadata.source_url,
            media_type=metadata.media_type,
            status=DownloadStatus.AVAILABLE.value,
            title=metadata.title,
            author=metadata.author,
            thumbnail_url=metadata.thumbnail_url,
            video_preview_url=metadata.video_preview_url,
            duration=metadata.duration,
            is_public=metadata.is_public,
            options=options_schema,
            message="Media analyzed successfully.",
        )

    except ValueError as ve:
        error_str = str(ve)
        if "private" in error_str.lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This content is private and cannot be accessed.",
            )
        elif "not supported" in error_str.lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This URL is not supported.",
            )
        elif "not available" in error_str.lower():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="The requested media is not available for permitted download.",
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_str,
            )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't process this URL. Please verify the link and try again.",
        )


@router.get("/media/{id}", response_model=AnalyzeURLResponse)
async def get_analyzed_media(id: str):
    """
    Get metadata & options for an analyzed media item by ID.
    """
    item = await get_analyzed_item(id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media session expired or not found. Please analyze the URL again.",
        )

    raw_options = item.get("options", [])
    options_schema = []
    for opt in raw_options:
        if isinstance(opt, dict):
            options_schema.append(
                MediaOptionSchema(
                    id=opt.get("id", ""),
                    label=opt.get("label", ""),
                    format=opt.get("format", ""),
                    quality=opt.get("quality", ""),
                    media_type=opt.get("media_type", "video"),
                    file_size_approx=opt.get("file_size_approx"),
                    downloadable=opt.get("downloadable", True),
                )
            )
        else:
            options_schema.append(
                MediaOptionSchema(
                    id=opt.id,
                    label=opt.label,
                    format=opt.format,
                    quality=opt.quality,
                    media_type=opt.media_type,
                    file_size_approx=opt.file_size_approx,
                    downloadable=opt.downloadable,
                )
            )

    return AnalyzeURLResponse(
        id=item["id"],
        platform=item["platform"],
        source_url=item["source_url"],
        media_type=item["media_type"],
        status=item["status"],
        title=item["title"],
        author=item["author"],
        thumbnail_url=item["thumbnail_url"],
        video_preview_url=item.get("video_preview_url"),
        duration=item.get("duration"),
        is_public=item["is_public"],
        options=options_schema,
    )


@router.post("/download", response_model=DownloadMediaResponse, dependencies=[Depends(social_rate_limiter)])
async def download_social_media(
    data: DownloadMediaRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Download user-selected option of permitted public media.
    Creates DB record in social_media_downloads and returns file link.
    """
    item = await get_analyzed_item(data.media_id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The requested media is not available for permitted download.",
        )

    try:
        content_bytes, filename, mime_type = await social_service.download_media(item["source_url"], data.option_id)

        temp_path = social_service.save_temp_file(content_bytes, filename)
        file_size = len(content_bytes)

        # Expiration after 1 hour
        created_at_dt = datetime.now(timezone.utc).replace(tzinfo=None)
        expires_at_dt = created_at_dt + timedelta(hours=1)

        download_id = str(uuid.uuid4())
        user_id = current_user.id if current_user else None

        # Save record in database
        db_record = SocialMediaDownload(
            id=download_id,
            user_id=user_id,
            platform=item["platform"],
            source_url=item["source_url"],
            media_type=item["media_type"],
            status=DownloadStatus.COMPLETED.value,
            file_size=file_size,
            filename=filename,
            storage_path=temp_path,
            title=item["title"],
            author=item["author"],
            thumbnail_url=item["thumbnail_url"],
            created_at=created_at_dt,
            expires_at=expires_at_dt,
        )

        db.add(db_record)
        await db.flush()

        from app.services.tool_file_mongo import ToolFileRepository

        await ToolFileRepository.save_tool_file(
            storage_path=f"social/{os.path.basename(filename)}",
            file_bytes=content_bytes,
            user_id=user_id or "guest",
            file_id=download_id,
            original_filename=os.path.basename(filename),
            stored_filename=os.path.basename(filename),
            mime_type=mime_type,
            tool_type="social_download",
            category="social",
            is_output=True,
            extra_metadata={
                "platform": item["platform"],
                "source_url": item["source_url"],
                "media_type": item["media_type"],
                "title": item["title"],
                "author": item["author"],
            },
            source="social",
        )

        download_url = f"/api/social/file/{filename}"

        return DownloadMediaResponse(
            download_id=download_id,
            download_url=download_url,
            filename=filename,
            file_size=file_size,
            expires_at=expires_at_dt.isoformat(),
            status=DownloadStatus.COMPLETED.value,
            message="Media download ready.",
        )

    except HTTPException:
        raise
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't process this URL. Please verify the link and try again.",
        )


@router.get("/file/{filename:path}")
@router.head("/file/{filename:path}")
async def serve_social_media_file(filename: str, inline: bool = Query(False)):
    """
    Serve temporary social media download file directly with proper Content-Disposition.
    """
    safe_name = os.path.basename(filename)
    file_path = os.path.join(TEMP_SOCIAL_DIR, safe_name)

    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else ""
    mime_map = {
        "mp4": "video/mp4",
        "mp3": "audio/mpeg",
        "m4a": "audio/mp4",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
        "webp": "image/webp",
    }
    media_type = mime_map.get(ext, "application/octet-stream")

    import re
    from urllib.parse import quote

    safe_ascii_name = re.sub(r'[\r\n",;/\\]', "_", safe_name).encode("ascii", "ignore").decode("ascii").strip()
    if not safe_ascii_name:
        safe_ascii_name = f"media.{ext}" if ext else "download"
    encoded_name = quote(safe_name, safe="")
    disposition = (
        "inline"
        if inline and media_type not in ("text/html", "image/svg+xml", "application/javascript")
        else "attachment"
    )
    dl_headers = {
        "Content-Disposition": f"{disposition}; filename=\"{safe_ascii_name}\"; filename*=UTF-8''{encoded_name}",
        "Access-Control-Expose-Headers": "Content-Disposition, Content-Length",
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
    }

    if not os.path.isfile(file_path):
        from app.services.tool_file_mongo import ToolFileRepository

        mongo_bytes = await ToolFileRepository.get_file_bytes_by_path(f"social/{safe_name}")
        if mongo_bytes is not None:
            return Response(content=mongo_bytes, media_type=media_type, headers=dl_headers)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The requested file has expired or was not found. Please initiate the download again.",
        )

    return FileResponse(
        path=file_path,
        filename=safe_ascii_name,
        media_type=media_type,
        headers=dl_headers,
        content_disposition_type=disposition,
    )


def _validate_preview_url(url: str) -> str:
    """Validate preview URL scheme and block private/loopback/DNS-rebound SSRF targets."""
    from urllib.parse import urlparse

    from app.security.url_safety import validate_external_url

    try:
        cleaned = validate_external_url(url, allow_http=True, resolve_dns=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid preview URL: {exc}")

    parsed = urlparse(cleaned)
    return f"{parsed.scheme}://{parsed.netloc}/"


def _infer_preview_referer(url: str, default_origin: str) -> str:
    lowered = url.lower()
    if any(d in lowered for d in ("instagram.com", "cdninstagram.com", "fbcdn.net", "facebook.com")):
        return "https://www.instagram.com/"
    if "tiktok" in lowered:
        return "https://www.tiktok.com/"
    if any(d in lowered for d in ("twimg.com", "twitter.com", "x.com")):
        return "https://x.com/"
    if any(d in lowered for d in ("youtube.com", "googlevideo.com", "ytimg.com")):
        return "https://www.youtube.com/"
    if "vimeo" in lowered:
        return "https://vimeo.com/"
    return default_origin


@router.get("/proxy-preview")
async def proxy_preview_media(request: Request, url: str):
    """
    Stream social media thumbnails and preview videos with HTTP Range support
    to bypass browser CORS, Referer, and Cross-Origin-Resource-Policy blocks.
    """
    from urllib.parse import urlparse

    import httpx

    default_origin = _validate_preview_url(url)
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Referer": _infer_preview_referer(url, default_origin),
    }
    range_header = request.headers.get("range")
    if range_header:
        headers["Range"] = range_header

    client = httpx.AsyncClient(
        timeout=httpx.Timeout(connect=10.0, read=60.0, write=10.0, pool=10.0),
        follow_redirects=False,
    )
    current_url = url
    upstream = None
    try:
        for _ in range(4):
            req = client.build_request("GET", current_url, headers=headers)
            upstream = await client.send(req, stream=True)
            if upstream.status_code in (301, 302, 303, 307, 308):
                location = upstream.headers.get("location")
                await upstream.aclose()
                upstream = None
                if not location:
                    await client.aclose()
                    raise HTTPException(status_code=502, detail="Invalid upstream redirect")
                from urllib.parse import urljoin

                next_url = urljoin(current_url, location)
                _validate_preview_url(next_url)
                current_url = next_url
                continue
            break
        if upstream is None:
            await client.aclose()
            raise HTTPException(status_code=502, detail="Too many upstream redirects")
    except HTTPException:
        await client.aclose()
        raise
    except Exception:
        if upstream is not None:
            await upstream.aclose()
        await client.aclose()
        raise HTTPException(status_code=502, detail="Failed to load preview media")

    if upstream.status_code not in (200, 206):
        status_code = upstream.status_code
        await upstream.aclose()
        await client.aclose()
        raise HTTPException(status_code=status_code, detail="Preview unavailable")

    path_lower = urlparse(url).path.lower()
    raw_ct = upstream.headers.get("content-type", "").split(";")[0].strip().lower()
    if not raw_ct or raw_ct == "application/octet-stream":
        if path_lower.endswith(".webm"):
            media_type = "video/webm"
        elif any(path_lower.endswith(ext) for ext in (".mp4", ".m4v", ".mov")):
            media_type = "video/mp4"
        elif path_lower.endswith(".mp3"):
            media_type = "audio/mpeg"
        else:
            media_type = "image/jpeg"
    else:
        media_type = raw_ct

    resp_headers: Dict[str, str] = {
        "Accept-Ranges": upstream.headers.get("accept-ranges", "bytes"),
        "Cache-Control": "public, max-age=3600",
    }
    for header_name, out_name in (
        ("content-length", "Content-Length"),
        ("content-range", "Content-Range"),
    ):
        val = upstream.headers.get(header_name)
        if val:
            resp_headers[out_name] = val

    async def _stream_chunks():
        try:
            async for chunk in upstream.aiter_bytes(chunk_size=65536):
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        _stream_chunks(),
        status_code=upstream.status_code,
        media_type=media_type,
        headers=resp_headers,
    )


@router.get("/history", response_model=SocialMediaHistoryResponse)
async def get_social_download_history(
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Get social media download history for current user or session.
    """
    if not current_user:
        return SocialMediaHistoryResponse(items=[])

    stmt = (
        select(SocialMediaDownload)
        .where(SocialMediaDownload.user_id == current_user.id)
        .order_by(SocialMediaDownload.created_at.desc())
        .limit(20)
    )
    result = await db.execute(stmt)
    records = result.scalars().all()

    items = [
        SocialMediaHistoryItem(
            id=r.id,
            platform=r.platform,
            source_url=r.source_url,
            media_type=r.media_type,
            status=r.status,
            title=r.title,
            author=r.author,
            filename=r.filename,
            file_size=r.file_size or 0,
            download_url=f"/api/social/file/{r.filename}" if r.filename else None,
            created_at=r.created_at.isoformat() if r.created_at else "",
            expires_at=r.expires_at.isoformat() if r.expires_at else None,
        )
        for r in records
    ]

    return SocialMediaHistoryResponse(items=items)
