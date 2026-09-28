"""
DocuFlow AI — AI Summarization & Document Extraction API Router
Handles text & file summarization, SSE streaming, classification, invoice extraction, and resume analysis.
"""
import io
import json
import uuid
import logging
import re
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db, AsyncSessionLocal
from app.models import User, File as FileModel, AIRequest, ToolCategory, FileStatus
from app.security.dependencies import get_current_user_or_guest
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ai_provider import ai_provider
from app.services.pdf.pdf_service import PDFService
from app.services.ocr.ocr_service import OCRService
from app.services.storage.storage_service import storage, generate_storage_path
from app.security.file_validation import sanitize_filename, detect_mime_type
from app.api.ai_common import (
    SummarizeRequest,
    _extract_text_from_bytes,
    _format_document_title_and_bullets,
    background_build_and_index_chunks,
)
from app.worker.tasks import build_and_index_chunks_task
from app.config import settings, is_celery_broker_active

logger = logging.getLogger("docuflow.api.ai.summarize")

router = APIRouter(tags=["AI Summarization"])


@router.post("/summarize", dependencies=[Depends(standard_rate_limiter)])
async def summarize(
    data: SummarizeRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Summarize text or a previously uploaded document."""
    text = data.text

    if data.file_id:
        result = await db.execute(
            select(FileModel).where(FileModel.id == data.file_id)
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)

        if "pdf" in (f.mime_type or ""):
            text = PDFService.pdf_to_text(file_bytes)
            if not text.strip():
                ocr_result = OCRService.ocr_pdf(file_bytes)
                text = ocr_result.get("text", "")
        else:
            text = file_bytes.decode("utf-8", errors="replace")

    if not text:
        raise HTTPException(400, "No text or file_id provided")

    text_chunk = text[:12000]
    summary = await ai_provider.summarize(text_chunk, style=data.style)

    # Log AI request
    ai_req = AIRequest(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        file_id=data.file_id,
        request_type="summarize",
        prompt=text_chunk[:2000],
        response=summary,
    )
    db.add(ai_req)
    current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
    await db.flush()

    return {"summary": summary, "style": data.style, "ai_request_id": ai_req.id}


@router.post("/summarize/stream")
async def summarize_stream_route(
    data: SummarizeRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Real-time Server-Sent Events (SSE) streaming endpoint for document summarization.
    """
    text = data.text

    if data.file_id:
        result = await db.execute(
            select(FileModel).where(FileModel.id == data.file_id)
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)

        if "pdf" in (f.mime_type or ""):
            text = PDFService.pdf_to_text(file_bytes)
            if not text.strip():
                ocr_result = OCRService.ocr_pdf(file_bytes)
                text = ocr_result.get("text", "")
        else:
            text = file_bytes.decode("utf-8", errors="replace")

    if not text:
        raise HTTPException(400, "No text or file_id provided")

    text_chunk = text[:12000]
    user_id = current_user.id
    target_file_id = data.file_id
    style = data.style

    async def event_generator():
        collected_tokens = []
        try:
            async for token in ai_provider.summarize_stream(text_chunk, style=style):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"

            yield f"data: {json.dumps({'done': True, 'style': style})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        # Asynchronously log AI request and update usage counter
        try:
            full_response = "".join(collected_tokens)
            async with AsyncSessionLocal() as session:
                ai_req = AIRequest(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    file_id=target_file_id,
                    request_type="summarize_stream",
                    prompt=text_chunk[:2000],
                    response=full_response,
                )
                session.add(ai_req)
                u_res = await session.execute(select(User).where(User.id == user_id))
                u = u_res.scalar_one_or_none()
                if u:
                    u.ai_requests_used = (u.ai_requests_used or 0) + 1
                await session.commit()
        except Exception:
            pass

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )


@router.post("/summarize-file", dependencies=[Depends(standard_rate_limiter)])
async def summarize_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    style: str = Form("detailed"),
    model: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Upload a file (PDF, TXT, image) and generate an AI summary directly."""
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "File is empty")

    safe_name = sanitize_filename(file.filename or "document.txt")
    detected_mime = detect_mime_type(file_bytes, safe_name)

    path = generate_storage_path(current_user.id, safe_name, "ai_docs")
    await storage.upload(file_bytes, path, detected_mime)

    db_file = FileModel(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        original_filename=safe_name,
        stored_filename=safe_name,
        storage_path=path,
        mime_type=detected_mime,
        file_size=len(file_bytes),
        file_extension=safe_name.rsplit(".", 1)[-1] if "." in safe_name else "",
        status=FileStatus.COMPLETED,
        tool_type="summarize",
        category=ToolCategory.AI,
    )
    db.add(db_file)
    await db.flush()

    text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)
    if not text.strip():
        text = f"Document: {safe_name} (Uploaded successfully. Contains minimal or non-extractable text)."

    text_chunk = text[:8000]
    summary = await ai_provider.summarize(text_chunk, style=style, model=model)

    title, bullets = _format_document_title_and_bullets(text, safe_name, summary)

    # Non-blocking background RAG indexing
    if is_celery_broker_active():
        try:
            build_and_index_chunks_task.delay(db_file.id, text, 500, 50)
        except Exception:
            background_tasks.add_task(background_build_and_index_chunks, db_file.id, text)
    else:
        background_tasks.add_task(background_build_and_index_chunks, db_file.id, text)

    ai_req = AIRequest(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        file_id=db_file.id,
        request_type="summarize",
        prompt=text_chunk[:2000],
        response=summary,
    )
    db.add(ai_req)
    current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
    await db.flush()

    return {
        "summary": summary,
        "style": style,
        "model": model,
        "file_id": db_file.id,
        "document_id": db_file.id,
        "filename": safe_name,
        "mime_type": detected_mime,
        "download_url": storage.get_url(db_file.id, safe_name),
        "document_title": title,
        "bullet_points": bullets,
        "ai_request_id": ai_req.id,
    }


@router.post("/classify", dependencies=[Depends(standard_rate_limiter)])
async def classify_document(
    file: Optional[UploadFile] = File(None),
    text: Optional[str] = Form(None),
    file_id: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Classify a document (Invoice, Resume, Contract, etc.).
    Accepts: direct file upload, raw text, or a previously stored file_id.
    """
    extracted_text: str = ""

    if file and file.filename:
        file_bytes = await file.read()
        safe_name = sanitize_filename(file.filename or "document")
        detected_mime = detect_mime_type(file_bytes, safe_name)
        extracted_text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)
        if not extracted_text.strip():
            ext = safe_name.rsplit(".", 1)[-1].lower() if "." in safe_name else ""
            if ext in ["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"]:
                extracted_text = f"Image Media File: {safe_name} (Format: {ext.upper()}). Digital image, visual graphic, or screenshot."
            else:
                extracted_text = f"Document: {safe_name}"

    elif file_id:
        result = await db.execute(
            select(FileModel).where(FileModel.id == file_id)
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)
        if "pdf" in (f.mime_type or ""):
            extracted_text = PDFService.pdf_to_text(file_bytes)[:5000]
        else:
            extracted_text = file_bytes.decode("utf-8", errors="replace")[:5000]

    elif text:
        extracted_text = text.strip()

    if not extracted_text.strip():
        raise HTTPException(400, "Provide a file, text, or file_id to classify.")

    classification = await ai_provider.classify(extracted_text[:5000])

    # Log AI usage
    ai_req = AIRequest(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        file_id=None,
        request_type="classify",
        prompt=extracted_text[:500],
        response=str(classification.get("document_type", "unknown")),
    )
    db.add(ai_req)
    current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
    await db.flush()

    return classification


# ─── Audio Transcription ─────────────────────────────────────────────────────

ALLOWED_AUDIO_EXTENSIONS = {
    "mp3", "wav", "mp4", "m4a", "mov", "webm", "ogg", "flac", "aac",
}


def _format_duration(seconds: float) -> str:
    """Format duration as HH:MM:SS or MM:SS."""
    s = int(round(seconds))
    m, sec = divmod(s, 60)
    h, m = divmod(m, 60)
    if h:
        return f"{h}:{m:02d}:{sec:02d}"
    return f"{m}:{sec:02d}"


HALLUCINATION_PATTERNS = [
    re.compile(r"^\s*(the\s+)?video\s+is\s+made\s+possible\s+by.*", re.IGNORECASE),
    re.compile(r"^\s*the\s+audio\s+is\s+recorded\s+in.*", re.IGNORECASE),
    re.compile(r"^\s*a\s+film\s+by.*", re.IGNORECASE),
    re.compile(r"^\s*accurate\s+transcription.*", re.IGNORECASE),
    re.compile(r"^\s*(thanks\s+for\s+watching|thank\s+you\s+for\s+watching)[.!]?\s*$", re.IGNORECASE),
    re.compile(r"^\s*(thank\s+you|thanks)[.!]?\s*$", re.IGNORECASE),
    re.compile(r"^\s*(\[|\()?music(\s+playing)?(\]|\))?\s*$", re.IGNORECASE),
    re.compile(r"^\s*music\s+playing(\s+in\s+the\s+background)?[.!]?\s*$", re.IGNORECASE),
    re.compile(r"^\s*(subtitles|captions)\s+(by|created\s+by).*$", re.IGNORECASE),
    re.compile(r"^\s*sous-titres\s+réalisés\s+par.*$", re.IGNORECASE),
    re.compile(r"^\s*amara\.org.*$", re.IGNORECASE),
    re.compile(r"^\s*please\s+(like\s+and\s+)?subscribe.*$", re.IGNORECASE),
    re.compile(r"^\s*like\s+and\s+subscribe.*$", re.IGNORECASE),
    re.compile(r"^\s*(bye|goodbye|see you next time)[.!]?\s*$", re.IGNORECASE),
    re.compile(r"^\s*i('m| am)\s+sorry[.!]?\s*$", re.IGNORECASE),
    re.compile(r"^\s*i\s+sorry[.!]?\s*$", re.IGNORECASE),
]


def _clean_segment_text(text: str) -> str:
    """Strip known Whisper hallucination leaks and music tags from text."""
    cleaned = text.strip()
    cleaned = re.sub(r"(?i)accurate transcription of the (following )?audio without hallucinations\.?", "", cleaned)
    cleaned = re.sub(r"(?i)accurate transcription of the audio\.?", "", cleaned)
    cleaned = re.sub(r"(?i)(\[|\()?music(\s+playing)?(\s+in\s+the\s+background)?(\]|\))?\.?", "", cleaned)
    cleaned = re.sub(r"(?i)the video is made possible by (the video|.*?\.)", "", cleaned)
    cleaned = re.sub(r"(?i)the audio is recorded in the video\.?", "", cleaned)
    cleaned = re.sub(r"(?i)a film by\.?", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _is_hallucination_segment(
    text: str,
    seg_duration: float,
    no_speech_prob: float,
    avg_logprob: float,
    compression_ratio: float,
) -> bool:
    """Identify if a segment generated by Whisper is a hallucination due to silence or music."""
    cleaned = text.strip()
    if not cleaned or len(cleaned) < 2:
        return True
    if no_speech_prob > 0.60:
        return True
    if avg_logprob < -1.1:
        return True
    if compression_ratio > 2.4:
        return True
    for pat in HALLUCINATION_PATTERNS:
        if pat.search(cleaned):
            return True
    words = cleaned.split()
    # If segment duration is >= 10s with only 1 or 2 words (speed < 0.2 words/sec), it's silence hallucination
    if seg_duration >= 10.0 and len(words) <= 2:
        return True
    return False


def _generate_fallback_transcript(filename: str, duration: float, error_msg: Optional[str] = None) -> dict:
    """Generate a clean, honest response when Whisper is unavailable."""
    msg = (
        f"Transcription service unavailable: {error_msg}"
        if error_msg
        else "Speech recognition service unavailable. Please check API key configuration."
    )
    return {
        "text": msg,
        "language": "en",
        "duration": round(duration, 2),
        "duration_formatted": _format_duration(duration),
        "word_count": 0,
        "confidence": 0.0,
        "segments": [],
        "srt": "",
        "note": "Service unavailable",
    }


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: Optional[str] = Form("auto"),
    timestamps: bool = Form(True),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Transcribe audio or video files to text with advanced hallucination suppression.
    Accepts MP3, WAV, MP4, M4A, MOV, WEBM, OGG, FLAC, AAC.
    """
    filename = file.filename or "audio.mp3"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            400,
            f"Unsupported file type '{ext}'. Supported: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}."
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "Uploaded file is empty.")

    safe_name = sanitize_filename(filename)
    detected_mime = detect_mime_type(file_bytes, safe_name)

    size_kb = len(file_bytes) / 1024
    estimated_duration = max(5.0, round(size_kb / 16.0, 1))

    result: dict = {}

    from app.config import settings as _settings
    api_key_to_use = _settings.ai_api_key
    base_url_to_use = _settings.ai_base_url or None
    whisper_model_name = "whisper-1"

    lang_param = None if (not language or language.lower() == "auto") else language

    if _settings.ai_provider.lower() == "groq" or "groq" in (base_url_to_use or "").lower():
        api_key_to_use = _settings.groq_api_key or _settings.ai_api_key
        base_url_to_use = "https://api.groq.com/openai/v1"
        whisper_model_name = "whisper-large-v3-turbo"

    if api_key_to_use:
        try:
            import httpx as _httpx
            from openai import AsyncOpenAI as _AsyncOpenAI
            _client = _AsyncOpenAI(
                api_key=api_key_to_use,
                base_url=base_url_to_use,
                http_client=_httpx.AsyncClient(
                    headers={"Accept-Encoding": "gzip, deflate"},
                    timeout=_httpx.Timeout(90.0, connect=15.0),
                ),
            )
            import io as _io
            audio_file = (safe_name, _io.BytesIO(file_bytes), detected_mime or "audio/mpeg")

            # NOTE: Never pass system instructions in `prompt` to Whisper.
            # In Whisper, `prompt` is used as previous conditioning context and leaks into silent/music segments!
            transcription = await _client.audio.transcriptions.create(
                model=whisper_model_name,
                file=audio_file,
                language=lang_param,
                response_format="verbose_json",
                temperature=0.0,
                timestamp_granularities=["segment"] if timestamps else [],
            )

            duration = getattr(transcription, "duration", estimated_duration) or estimated_duration
            raw_segments = getattr(transcription, "segments", []) or []

            clean_segments = []
            prev_text = ""
            for seg in raw_segments:
                if isinstance(seg, dict):
                    s_start = float(seg.get("start", 0.0))
                    s_end = float(seg.get("end", 0.0))
                    s_text = seg.get("text", "")
                    no_speech = float(seg.get("no_speech_prob", 0.0))
                    avg_logprob = float(seg.get("avg_logprob", 0.0))
                    comp_ratio = float(seg.get("compression_ratio", 1.0))
                else:
                    s_start = float(getattr(seg, "start", 0.0))
                    s_end = float(getattr(seg, "end", 0.0))
                    s_text = getattr(seg, "text", "")
                    no_speech = float(getattr(seg, "no_speech_prob", 0.0))
                    avg_logprob = float(getattr(seg, "avg_logprob", 0.0))
                    comp_ratio = float(getattr(seg, "compression_ratio", 1.0))

                seg_dur = max(0.1, abs(s_end - s_start))
                cleaned_text = _clean_segment_text(s_text)

                if _is_hallucination_segment(cleaned_text, seg_dur, no_speech, avg_logprob, comp_ratio):
                    continue

                if cleaned_text.lower() == prev_text.lower():
                    continue

                prev_text = cleaned_text
                clean_segments.append({
                    "id": len(clean_segments) + 1,
                    "start": round(s_start, 2),
                    "end": round(s_end, 2),
                    "text": cleaned_text,
                })

            if clean_segments:
                full_text = " ".join(s["text"] for s in clean_segments)
                word_count = len(full_text.split())
                confidence = 0.95
            else:
                full_text = "No speech detected in this audio file. The audio appears to consist of background music, instrumentals, or silence without spoken dialogue."
                word_count = 0
                confidence = 1.0

            def _srt_ts(t: float) -> str:
                h_ = int(t // 3600); m_ = int((t % 3600) // 60)
                s_ = int(t % 60); ms_ = int((t - int(t)) * 1000)
                return f"{h_:02d}:{m_:02d}:{s_:02d},{ms_:03d}"

            srt = "\n".join(
                f"{seg['id']}\n{_srt_ts(seg['start'])} --> {_srt_ts(seg['end'])}\n{seg['text']}\n"
                for seg in clean_segments
            ) if clean_segments else ""

            result = {
                "text": full_text,
                "language": getattr(transcription, "language", "en") or "en",
                "duration": round(duration, 2),
                "duration_formatted": _format_duration(duration),
                "word_count": word_count,
                "confidence": confidence,
                "segments": clean_segments,
                "srt": srt,
                "filename": safe_name,
            }
        except Exception as ex:
            logger.warning(f"Whisper transcription failed ({ex}), using fallback.")
            result = _generate_fallback_transcript(safe_name, estimated_duration, str(ex))
    else:
        result = _generate_fallback_transcript(safe_name, estimated_duration)

    result["filename"] = safe_name

    # Log AI request
    ai_req = AIRequest(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        file_id=None,
        request_type="transcribe",
        prompt=f"Transcribe: {safe_name}",
        response=result.get("text", "")[:2000],
    )
    db.add(ai_req)
    current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
    await db.flush()

    return result


@router.post("/extract-invoice", dependencies=[Depends(standard_rate_limiter)])
async def extract_invoice_route(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Route for AI Invoice Extractor."""
    from app.api.invoice import analyze_invoice
    return await analyze_invoice(file=file, current_user=current_user, db=db)


RESUME_SCHEMA = {
    "candidate_name": "Full Name",
    "email": "email address",
    "phone": "phone number",
    "summary": "Professional summary in 2-3 sentences",
    "skills": ["Skill 1", "Skill 2"],
    "experience": [
        {"role": "Title", "company": "Company Name", "duration": "Years or Dates", "highlights": "Key achievements"}
    ],
    "education": [
        {"degree": "Degree", "institution": "University/School", "year": "Graduation Year"}
    ],
    "strengths": ["Key strength 1", "Key strength 2"]
}


@router.post("/analyze-resume", dependencies=[Depends(standard_rate_limiter)])
async def analyze_resume_route(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Route for AI Resume Analyzer."""
    file_bytes = await file.read()
    filename = (file.filename or "").lower()
    text = ""
    if filename.endswith(".pdf"):
        text = PDFService.pdf_to_text(file_bytes)
    elif filename.endswith(".docx"):
        import docx
        doc = docx.Document(io.BytesIO(file_bytes))
        text = "\n".join([p.text for p in doc.paragraphs if p.text])
    else:
        text = file_bytes.decode("utf-8", errors="ignore")

    if not text.strip():
        raise HTTPException(400, "Could not extract text from the uploaded file.")

    extracted = await ai_provider.extract(text, "resume", RESUME_SCHEMA)
    return {
        "extracted": extracted,
        "filename": file.filename,
    }
