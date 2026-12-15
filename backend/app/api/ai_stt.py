"""
ConvertXAI — Speech-to-Text (STT) Audio Transcription & Subtitle API
"""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.security.dependencies import get_current_user_or_guest
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.stt_service import SpeechToTextService
from app.services.ai_credits import authorize_ai_process, record_ai_process_usage
from app.services.dependencies import get_stt_service

router = APIRouter(prefix="/transcribe", tags=["AI Speech-to-Text (STT)"])


@router.get("/supported-formats")
async def get_supported_audio_formats(stt: SpeechToTextService = Depends(get_stt_service)):
    """Lists supported audio codecs, input containers, and output formats."""
    return {
        "input_formats": ["mp3", "wav", "m4a", "ogg", "flac", "webm"],
        "max_file_size_mb": 25,
        "supported_tasks": ["transcribe", "translate"],
        "output_formats": ["json", "srt", "vtt", "text"],
        "provider": stt.provider,
    }


@router.post("", dependencies=[Depends(standard_rate_limiter)])
async def transcribe_audio_file(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    task: str = Form("transcribe"),
    language: Optional[str] = Form(None),
    output_format: str = Form("json"),
    prompt: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    stt: SpeechToTextService = Depends(get_stt_service),
):
    """
    Transcribes audio into text, timestamped segment cues, SubRip (SRT), or WebVTT subtitles.
    """
    _, guest_state = authorize_ai_process(current_user, "transcribe", request=request)

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(400, "Uploaded audio file is empty")

    safe_name = file.filename or "audio.mp3"
    from app.services.storage.storage_service import generate_storage_path
    from app.services.tool_file_mongo import ToolFileRepository

    in_path = generate_storage_path(current_user.id, safe_name, "uploads")
    await ToolFileRepository.save_tool_file(
        storage_path=in_path,
        file_bytes=audio_bytes,
        user_id=current_user.id,
        original_filename=safe_name,
        mime_type=file.content_type or "audio/mpeg",
        tool_type="transcribe",
        category="ai",
        is_output=False,
        source="ai_stt",
    )

    try:
        res = await stt.transcribe(
            audio_bytes=audio_bytes,
            filename=safe_name,
            language=language,
            task=task,
            prompt=prompt,
        )
    except Exception as e:
        raise HTTPException(500, f"Transcription error: {str(e)}")

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "transcribe",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=f"{task}: {safe_name}",
        response_preview=res.text[:1000] if getattr(res, "text", None) else "",
    )

    if output_format in ("srt", "vtt", "text"):
        ext_map = {
            "srt": ("srt", "application/x-subrip", res.srt),
            "vtt": ("vtt", "text/vtt", res.vtt),
            "text": ("txt", "text/plain", res.text),
        }
        out_ext, out_mime, content_str = ext_map[output_format]
        stem = safe_name.rsplit(".", 1)[0] if "." in safe_name else safe_name
        out_name = f"{stem}_transcript.{out_ext}"
        await ToolFileRepository.save_tool_file(
            storage_path=generate_storage_path(current_user.id, out_name, "outputs"),
            file_bytes=(content_str or "").encode("utf-8"),
            user_id=current_user.id,
            original_filename=out_name,
            mime_type=out_mime,
            tool_type=f"transcribe_{output_format}",
            category="ai",
            is_output=True,
            source="ai_stt",
        )
        return PlainTextResponse(content_str, media_type=out_mime)

    return {
        "text": res.text,
        "language": res.language,
        "duration_seconds": res.duration_seconds,
        "provider": res.provider,
        "task": res.task,
        "segments": [
            {
                "id": s.id,
                "start": s.start,
                "end": s.end,
                "text": s.text,
                "confidence": s.confidence,
            }
            for s in res.segments
        ],
        "srt": res.srt,
        "vtt": res.vtt,
        "credits": credits_summary,
    }
