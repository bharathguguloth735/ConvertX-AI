"""
ConvertXAI — Image & Audio & Video API Routers (combined for brevity)
"""

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, User
from app.security.dependencies import get_current_user, get_current_user_or_guest
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.services.audio.audio_service import AudioService
from app.services.dependencies import get_image_service, get_storage_service
from app.services.image.image_service import ImageService
from app.services.storage.storage_service import StorageProvider, generate_storage_path, storage
from app.services.video.video_service import VideoService

# ─── Image Router ─────────────────────────────────────────────────────────────
image_router = APIRouter(prefix="/api/image", tags=["Image Tools"])


async def _upload_and_get(file: UploadFile, user_id: str, db: AsyncSession, tool_cat: str) -> tuple:
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    safe_name = sanitize_filename(file.filename or "image.jpg")
    mime = detect_mime_type(data, safe_name)
    path = generate_storage_path(user_id, safe_name)
    await storage.upload(data, path, mime)
    from app.services.tool_file_mongo import ToolFileRepository

    await ToolFileRepository.save_tool_file(
        storage_path=path,
        file_bytes=data,
        user_id=user_id,
        original_filename=safe_name,
        mime_type=mime,
        category=tool_cat,
        is_output=False,
        source="media_upload",
    )
    return data, safe_name, mime, path


async def _save_tool_input(
    user_id: str,
    data: bytes,
    filename: str,
    category: str,
    tool_type: str,
    mime: Optional[str] = None,
) -> Optional[str]:
    """Persist tool input media bytes directly to MongoDB without touching local quota rows."""
    if not data:
        return None
    from app.services.tool_file_mongo import ToolFileRepository

    safe_name = sanitize_filename(filename or "input.bin")
    resolved_mime = mime or detect_mime_type(data, safe_name)
    path = generate_storage_path(user_id, safe_name, "uploads")
    await ToolFileRepository.save_tool_file(
        storage_path=path,
        file_bytes=data,
        user_id=user_id,
        original_filename=safe_name,
        mime_type=resolved_mime,
        tool_type=tool_type,
        category=category,
        is_output=False,
        source="media_input",
    )
    return path


async def _save_output(
    db: AsyncSession, user_id: str, data: bytes, name: str, mime: str, tool: str, category: str
) -> FileModel:
    path = generate_storage_path(user_id, name, "outputs")
    await storage.upload(data, path, mime)
    ext = name.rsplit(".", 1)[-1] if "." in name else ""
    f = FileModel(
        id=str(uuid.uuid4()),
        user_id=user_id,
        original_filename=name,
        stored_filename=name,
        storage_path=path,
        mime_type=mime,
        file_size=len(data),
        file_extension=f".{ext}",
        status=FileStatus.COMPLETED,
        tool_type=tool,
        category=category,
        is_output=True,
    )
    db.add(f)
    await db.flush()
    from app.services.tool_file_mongo import sync_orm_file_now

    await sync_orm_file_now(f, file_bytes=data)
    return f


@image_router.post("/crop")
async def crop_image(
    file: UploadFile = File(...),
    x: int = Form(0),
    y: int = Form(0),
    width: int = Form(500),
    height: int = Form(500),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    image_service: ImageService = Depends(get_image_service),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    data, safe_name, _, _ = await _upload_and_get(file, current_user.id, db, "image")
    try:
        ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "jpg"
        out = image_service.crop(data, x, y, width, height)
        name = f"{safe_name.rsplit('.', 1)[0]}_cropped.{ext}"
        mime = "image/png" if ext == "png" else ("image/webp" if ext == "webp" else "image/jpeg")
        f = await _save_output(db, current_user.id, out, name, mime, "crop", "image")
        return {
            "status": "completed",
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage_service.get_url(f.id, name),
        }
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(500, f"Crop failed: {str(e)[:200]}")


@image_router.post("/resize")
async def resize_image(
    file: UploadFile = File(...),
    width: int = Form(800),
    height: int = Form(600),
    keep_aspect: bool = Form(True),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    image_service: ImageService = Depends(get_image_service),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    data, safe_name, _, _ = await _upload_and_get(file, current_user.id, db, "image")
    try:
        ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "jpg"
        out = image_service.resize(data, width, height, keep_aspect)
        name = f"{safe_name.rsplit('.', 1)[0]}_resized.{ext}"
        mime = "image/png" if ext == "png" else ("image/webp" if ext == "webp" else "image/jpeg")
        f = await _save_output(db, current_user.id, out, name, mime, "resize", "image")
        return {
            "status": "completed",
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage_service.get_url(f.id, name),
        }
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(500, f"Resize failed: {str(e)[:200]}")


@image_router.post("/exam-resize")
async def exam_resize_image(
    file: UploadFile = File(...),
    mode: str = Form("photo"),
    width: int = Form(350),
    height: int = Form(450),
    crop_x: Optional[int] = Form(None),
    crop_y: Optional[int] = Form(None),
    crop_w: Optional[int] = Form(None),
    crop_h: Optional[int] = Form(None),
    target_min_kb: Optional[int] = Form(None),
    target_max_kb: Optional[int] = Form(None),
    enhance_signature: bool = Form(False),
    add_name_date: bool = Form(False),
    candidate_name: Optional[str] = Form(None),
    photo_date: Optional[str] = Form(None),
    dpi: int = Form(300),
    output_format: str = Form("jpeg"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Exam Photo & Signature Resize Studio.
    Resizes to exact portal dimensions, optimizes to target KB bracket,
    enhances signatures, and stamps name/date banners on photos.
    """
    if target_min_kb is not None and target_max_kb is not None and target_min_kb > target_max_kb:
        raise HTTPException(400, "Minimum target KB cannot exceed Maximum target KB.")
    if width < 1 or width > 10000 or height < 1 or height > 10000:
        raise HTTPException(400, "Target dimensions must be between 1 and 10000 pixels.")
    if dpi < 72 or dpi > 1200:
        raise HTTPException(400, "DPI must be between 72 and 1200.")

    data, safe_name, _, _ = await _upload_and_get(file, current_user.id, db, "image")
    try:
        crop_box = None
        if (
            crop_x is not None
            and crop_y is not None
            and crop_w is not None
            and crop_h is not None
            and crop_w > 0
            and crop_h > 0
        ):
            crop_box = (crop_x, crop_y, crop_w, crop_h)

        out_bytes, meta = ImageService.exam_resize(
            data,
            mode=mode,
            width=width,
            height=height,
            crop_box=crop_box,
            target_min_kb=target_min_kb,
            target_max_kb=target_max_kb,
            enhance_signature=enhance_signature,
            add_name_date=add_name_date,
            candidate_name=candidate_name,
            photo_date=photo_date,
            dpi=dpi,
            output_format=output_format,
        )

        stem = safe_name.rsplit(".", 1)[0] if "." in safe_name else safe_name
        ext = "jpg" if meta["format"] == "JPEG" else meta["format"].lower()
        mode_prefix = "exam_signature" if mode == "signature" else "exam_photo"
        name = f"{mode_prefix}_{stem}_{meta['width']}x{meta['height']}.{ext}"
        mime = f"image/{ext}" if ext in ("png", "webp") else "image/jpeg"

        f = await _save_output(db, current_user.id, out_bytes, name, mime, "exam-resize", "image")
        await db.commit()

        return {
            "status": "completed",
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage.get_url(f.id, name),
            "width": meta["width"],
            "height": meta["height"],
            "dpi": meta["dpi"],
            "size_kb": meta["file_size_kb"],
            "file_size_kb": meta["file_size_kb"],
            "quality": meta["quality"],
            "format": meta["format"],
            "mode": meta["mode"],
        }
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        err_msg = str(e)
        if "cannot identify image file" in err_msg.lower() or "unidentifiedimageerror" in type(e).__name__.lower():
            raise HTTPException(
                400, "Unsupported or corrupted image file. Please upload a valid JPG, PNG, WebP, or BMP image."
            )
        raise HTTPException(500, f"Exam resize failed: {err_msg[:200]}")


@image_router.post("/compress")
async def compress_image(
    file: UploadFile = File(...),
    quality: int = Form(70),
    target_kb: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data, safe_name, _, _ = await _upload_and_get(file, current_user.id, db, "image")
    original_size = len(data)
    try:
        out = ImageService.compress(data, quality=quality, target_kb=target_kb)
        name = f"{safe_name.rsplit('.', 1)[0]}_compressed.jpg"
        f = await _save_output(db, current_user.id, out, name, "image/jpeg", "compress", "image")
        reduction = round((1 - len(out) / original_size) * 100, 1)
        return {
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage.get_url(f.id, name),
            "original_size": original_size,
            "compressed_size": len(out),
            "reduction_percent": reduction,
        }
    except Exception as e:
        raise HTTPException(500, f"Compression failed: {str(e)[:200]}")


@image_router.post("/convert")
async def convert_image(
    file: UploadFile = File(...),
    target_format: str = Form("webp"),
    quality: int = Form(85),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data, safe_name, _, _ = await _upload_and_get(file, current_user.id, db, "image")
    try:
        norm_format = target_format.lower().strip()
        if norm_format == "jpeg":
            norm_format = "jpg"
        out = ImageService.convert_format(data, norm_format, quality)
        stem = safe_name.rsplit(".", 1)[0]
        name = f"{stem}_converted.{norm_format}"
        mime_map = {
            "jpeg": "image/jpeg",
            "jpg": "image/jpeg",
            "png": "image/png",
            "webp": "image/webp",
            "gif": "image/gif",
            "bmp": "image/bmp",
            "tiff": "image/tiff",
        }
        mime = mime_map.get(norm_format, "image/jpeg")
        f = await _save_output(db, current_user.id, out, name, mime, "convert", "image")
        return {
            "status": "completed",
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage.get_url(f.id, name),
        }
    except Exception as e:
        raise HTTPException(500, f"Conversion failed: {str(e)[:200]}")


@image_router.post("/rotate")
async def rotate_image(
    file: UploadFile = File(...),
    angle: float = Form(90),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data, safe_name, orig_mime, _ = await _upload_and_get(file, current_user.id, db, "image")
    try:
        out = ImageService.rotate(data, angle)
        ext = safe_name.rsplit(".", 1)[-1] if "." in safe_name else "jpg"
        name = f"{safe_name.rsplit('.', 1)[0]}_rotated.{ext}"
        f = await _save_output(db, current_user.id, out, name, orig_mime, "rotate", "image")
        return {
            "status": "completed",
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage.get_url(f.id, name),
        }
    except Exception as e:
        raise HTTPException(500, f"Rotation failed: {str(e)[:200]}")


@image_router.post("/info")
async def get_image_info(file: UploadFile = File(...), current_user: User = Depends(get_current_user)):
    data = await file.read()
    try:
        info = ImageService.get_image_info(data)
        return info
    except Exception as e:
        raise HTTPException(500, str(e)[:200])


# ─── Audio Router ─────────────────────────────────────────────────────────────
audio_router = APIRouter(prefix="/api/audio", tags=["Audio Tools"])


@audio_router.post("/cut")
async def cut_audio(
    file: UploadFile = File(...),
    start_seconds: float = Form(0),
    end_seconds: float = Form(30),
    output_format: str = Form("mp3"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "audio.mp3")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp3"
    await _save_tool_input(current_user.id, data, safe_name, "audio", "cut")
    try:
        out = AudioService.cut_audio(data, start_seconds, end_seconds, ext, output_format)
        name = f"{safe_name.rsplit('.', 1)[0]}_cut.{output_format}"
        f = await _save_output(db, current_user.id, out, name, f"audio/{output_format}", "cut", "audio")
        return {
            "output_file_id": f.id,
            "filename": name,
            "download_url": storage.get_url(f.id, name),
            "duration": end_seconds - start_seconds,
        }
    except Exception as e:
        raise HTTPException(500, f"Audio cut failed: {str(e)[:200]}")


@audio_router.post("/convert")
async def convert_audio(
    file: UploadFile = File(...),
    output_format: str = Form("mp3"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "audio.mp3")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp3"
    await _save_tool_input(current_user.id, data, safe_name, "audio", "convert")
    try:
        out = AudioService.convert_format(data, ext, output_format)
        name = f"{safe_name.rsplit('.', 1)[0]}.{output_format}"
        f = await _save_output(db, current_user.id, out, name, f"audio/{output_format}", "convert", "audio")
        return {"output_file_id": f.id, "filename": name, "download_url": storage.get_url(f.id, name)}
    except Exception as e:
        raise HTTPException(500, f"Audio conversion failed: {str(e)[:200]}")


@audio_router.post("/compress")
async def compress_audio(
    file: UploadFile = File(...),
    bitrate: str = Form("128k"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "audio.mp3")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp3"
    await _save_tool_input(current_user.id, data, safe_name, "audio", "compress")
    try:
        out = AudioService.compress_audio(data, ext, bitrate)
        name = f"{safe_name.rsplit('.', 1)[0]}_compressed.mp3"
        f = await _save_output(db, current_user.id, out, name, "audio/mpeg", "compress", "audio")
        return {"output_file_id": f.id, "filename": name, "download_url": storage.get_url(f.id, name)}
    except Exception as e:
        raise HTTPException(500, f"Compression failed: {str(e)[:200]}")


@audio_router.post("/info")
async def get_audio_info(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "audio.mp3")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp3"
    try:
        return AudioService.get_audio_info(data, ext)
    except Exception as e:
        raise HTTPException(500, str(e)[:200])


@audio_router.post("/merge")
async def merge_audio(
    files: List[UploadFile] = File(...),
    output_format: str = Form("mp3"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Merge multiple audio tracks into a unified audio file."""
    if len(files) < 2:
        raise HTTPException(400, "Please upload at least 2 audio files to merge")

    bytes_list = []
    formats = []
    for f in files:
        b = await f.read()
        if not b:
            continue
        safe = sanitize_filename(f.filename or "audio.mp3")
        ext = safe.rsplit(".", 1)[-1].lower() if "." in safe else "mp3"
        await _save_tool_input(current_user.id, b, safe, "audio", "merge")
        bytes_list.append(b)
        formats.append(ext)

    if len(bytes_list) < 2:
        raise HTTPException(400, "At least 2 valid audio files are required")

    out_fmt = output_format.lower().strip().lstrip(".")
    try:
        out = AudioService.merge_audio(bytes_list, formats, out_fmt)
        name = f"merged_audio_{uuid.uuid4().hex[:8]}.{out_fmt}"
        mime = f"audio/{'mpeg' if out_fmt == 'mp3' else out_fmt}"
        f_rec = await _save_output(db, current_user.id, out, name, mime, "merge", "audio")
        return {
            "status": "completed",
            "output_file_id": f_rec.id,
            "filename": name,
            "download_url": storage.get_url(f_rec.id, name),
        }
    except Exception as e:
        raise HTTPException(500, f"Audio merge failed: {str(e)[:250]}")


# ─── Video Router ─────────────────────────────────────────────────────────────
video_router = APIRouter(prefix="/api/video", tags=["Video Tools"])


@video_router.post("/cut")
async def cut_video(
    file: UploadFile = File(...),
    start_seconds: float = Form(0),
    end_seconds: float = Form(30),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "video.mp4")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp4"
    await _save_tool_input(current_user.id, data, safe_name, "video", "cut")
    try:
        out = VideoService.cut_video(data, start_seconds, end_seconds, ext)
        name = f"{safe_name.rsplit('.', 1)[0]}_cut.{ext}"
        f = await _save_output(db, current_user.id, out, name, "video/mp4", "cut", "video")
        return {"output_file_id": f.id, "filename": name, "download_url": storage.get_url(f.id, name)}
    except Exception as e:
        raise HTTPException(500, f"Video cut failed: {str(e)[:200]}")


@video_router.post("/extract-audio")
async def extract_audio_from_video(
    file: UploadFile = File(...),
    audio_format: str = Form("mp3"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "video.mp4")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp4"
    await _save_tool_input(current_user.id, data, safe_name, "video", "extract_audio")
    try:
        out = VideoService.extract_audio(data, ext, audio_format)
        name = f"{safe_name.rsplit('.', 1)[0]}.{audio_format}"
        f = await _save_output(db, current_user.id, out, name, f"audio/{audio_format}", "extract_audio", "video")
        return {"output_file_id": f.id, "filename": name, "download_url": storage.get_url(f.id, name)}
    except Exception as e:
        raise HTTPException(500, f"Audio extraction failed: {str(e)[:200]}")


@video_router.post("/compress")
async def compress_video(
    file: UploadFile = File(...),
    crf: int = Form(28),
    resolution: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "video.mp4")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp4"
    await _save_tool_input(current_user.id, data, safe_name, "video", "compress")
    try:
        out = VideoService.compress_video(data, crf, ext, resolution)
        name = f"{safe_name.rsplit('.', 1)[0]}_compressed.mp4"
        f = await _save_output(db, current_user.id, out, name, "video/mp4", "compress", "video")
        return {"output_file_id": f.id, "filename": name, "download_url": storage.get_url(f.id, name)}
    except Exception as e:
        raise HTTPException(500, f"Compression failed: {str(e)[:200]}")


@video_router.post("/info")
async def get_video_info(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
):
    data = await file.read()
    safe_name = sanitize_filename(file.filename or "video.mp4")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp4"
    try:
        return VideoService.get_video_info(data, ext)
    except Exception as e:
        raise HTTPException(500, str(e)[:200])


@video_router.post("/merge")
async def merge_video(
    files: List[UploadFile] = File(...),
    output_format: str = Form("mp4"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Merge multiple video clips into one cohesive video file."""
    if len(files) < 2:
        raise HTTPException(400, "Please upload at least 2 video files to merge")

    bytes_list = []
    for f in files:
        b = await f.read()
        if not b:
            continue
        await _save_tool_input(current_user.id, b, f.filename or "video.mp4", "video", "merge")
        bytes_list.append(b)

    if len(bytes_list) < 2:
        raise HTTPException(400, "At least 2 non-empty video files are required")

    out_fmt = output_format.lower().strip().lstrip(".")
    try:
        out = VideoService.merge_videos(bytes_list, out_fmt)
        name = f"merged_video_{uuid.uuid4().hex[:8]}.{out_fmt}"
        mime = f"video/{'mp4' if out_fmt == 'mp4' else out_fmt}"
        f_rec = await _save_output(db, current_user.id, out, name, mime, "merge", "video")
        return {
            "status": "completed",
            "output_file_id": f_rec.id,
            "filename": name,
            "download_url": storage.get_url(f_rec.id, name),
        }
    except Exception as e:
        raise HTTPException(500, f"Video merge failed: {str(e)[:250]}")


@video_router.post("/convert")
async def convert_video(
    file: UploadFile = File(...),
    output_format: str = Form("mp4"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Convert video between formats (MP4, WebM, AVI, MOV, MKV)."""
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty video file")

    safe_name = sanitize_filename(file.filename or "video.mp4")
    ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else "mp4"
    await _save_tool_input(current_user.id, data, safe_name, "video", "convert")
    out_fmt = output_format.lower().strip().lstrip(".")
    try:
        out = VideoService.convert_video(data, ext, out_fmt)
        stem = safe_name.rsplit(".", 1)[0]
        name = f"{stem}_converted.{out_fmt}"
        mime = f"video/{out_fmt}"
        f_rec = await _save_output(db, current_user.id, out, name, mime, "convert", "video")
        return {
            "status": "completed",
            "output_file_id": f_rec.id,
            "filename": name,
            "download_url": storage.get_url(f_rec.id, name),
        }
    except Exception as e:
        raise HTTPException(500, f"Video conversion failed: {str(e)[:250]}")
