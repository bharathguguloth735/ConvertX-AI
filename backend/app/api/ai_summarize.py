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
from app.models import User, File as FileModel, DocumentChunk, AIRequest, ToolCategory, FileStatus
from app.security.dependencies import get_current_user_or_guest, require_verified_email
from app.security.rate_limiter import standard_rate_limiter, ai_rate_limiter
from app.security.ai_safety import (
    sanitize_rag_context,
    scan_ai_output,
    validate_model,
)
from app.services.ai.ai_provider import ai_provider
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import storage, generate_storage_path
from app.security.file_validation import sanitize_filename, detect_mime_type
from app.api.ai_common import (
    SummarizeRequest,
    _extract_text_from_bytes,
    _format_document_title_and_bullets,
    _chunk_text,
    background_build_and_index_chunks,
    generate_dynamic_sample_questions,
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
    # Enforce AI requests per month: Free plan has 0, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

    text = data.text

    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    if data.file_id:
        result = await db.execute(
            select(FileModel).where(
                FileModel.id == data.file_id,
                FileModel.user_id == current_user.id,  # ← IDOR fix
            )
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)

        if "pdf" in (f.mime_type or ""):
            text = PDFService.pdf_to_text(file_bytes)
        else:
            text = file_bytes.decode("utf-8", errors="replace")

    if not text:
        raise HTTPException(400, "No text or file_id provided")

    text_chunk = text[:12000]
    clean_text, n_inj = sanitize_rag_context(text_chunk)
    if n_inj > 0:
        logger.warning(f"[SECURITY] Prompt injection blocked in /summarize: user={current_user.id}")

    summary = await ai_provider.summarize(clean_text, style=data.style, model=safe_model)
    summary = scan_ai_output(summary)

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
    # Enforce AI requests per month: Free plan has 0, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

    text = data.text

    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    if data.file_id:
        result = await db.execute(
            select(FileModel).where(
                FileModel.id == data.file_id,
                FileModel.user_id == current_user.id,  # ← IDOR fix
            )
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")
        file_bytes = await storage.download(f.storage_path)

        if "pdf" in (f.mime_type or ""):
            text = PDFService.pdf_to_text(file_bytes)
        else:
            text = file_bytes.decode("utf-8", errors="replace")

    if not text:
        raise HTTPException(400, "No text or file_id provided")

    text_chunk = text[:12000]
    clean_text, n_inj = sanitize_rag_context(text_chunk)

    user_id = current_user.id
    target_file_id = data.file_id
    style = data.style

    async def event_generator():
        collected_tokens = []
        try:
            async for token in ai_provider.summarize_stream(clean_text, style=style, model=safe_model):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"

            yield f"data: {json.dumps({'done': True, 'style': style})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        # Asynchronously log AI request and update usage counter
        try:
            full_response = scan_ai_output("".join(collected_tokens))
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

    try:
        safe_model = validate_model(model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)
    if not text.strip():
        text = f"Document: {safe_name} (Uploaded successfully. Contains minimal or non-extractable text)."

    text_chunk = text[:8000]
    clean_text, _ = sanitize_rag_context(text_chunk)

    summary = await ai_provider.summarize(clean_text, style=style, model=safe_model)
    summary = scan_ai_output(summary)

    title, bullets = _format_document_title_and_bullets(text, safe_name, summary)

    # Build and persist chunks synchronously in the current database transaction
    # so that interactive Q&A (RAG) is immediately ready without any background task race condition
    new_chunks = _chunk_text(text, chunk_size=500, overlap=50)
    for i, (chunk_text, page_num) in enumerate(new_chunks):
        emb = await ai_provider.embed(chunk_text)
        chunk = DocumentChunk(
            id=str(uuid.uuid4()),
            file_id=db_file.id,
            chunk_index=i,
            content=chunk_text,
            page_number=page_num,
            embedding_json=json.dumps(emb),
        )
        db.add(chunk)
    await db.flush()

    # Sync chunks to MongoDB Atlas in the background if configured
    try:
        from app.services.mongo_service import DocumentChunkRepository
        mongo_chunks = [
            {
                "id": str(uuid.uuid4()),
                "chunk_index": i,
                "content": ct,
                "page_number": pn,
            }
            for i, (ct, pn) in enumerate(new_chunks)
        ]
        background_tasks.add_task(DocumentChunkRepository.save_chunks, db_file.id, mongo_chunks)
    except Exception:
        pass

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
    # Enforce AI requests per month: Free plan has 0, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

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
            select(FileModel).where(
                FileModel.id == file_id,
                FileModel.user_id == current_user.id  # ← IDOR fix
            )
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

    clean_text, _ = sanitize_rag_context(extracted_text[:5000])
    classification = await ai_provider.classify(clean_text)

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


from pydantic import BaseModel


class TranslateTranscriptRequest(BaseModel):
    text: str
    segments: List[dict] = []
    target_language: str = "es"


@router.post("/transcribe/translate-transcript")
async def translate_transcript_route(
    data: TranslateTranscriptRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Translate an existing transcript and its segments into any target language on the fly."""
    from app.services.audio.audio_transcriber import translate_existing_transcript
    try:
        res = await translate_existing_transcript(data.text, data.segments, data.target_language)
        return res
    except Exception as e:
        logger.error(f"Transcript translation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Transcript translation failed: {str(e)}")


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: Optional[str] = Form("auto"),
    target_language: Optional[str] = Form("en"),
    timestamps: bool = Form(True),
    task: Optional[str] = Form("transcribe"),
    model: Optional[str] = Form(None),
    speakers: bool = Form(True),
    generate_summary: bool = Form(True),
    prompt: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Transcribe or translate audio/video files with advanced speech intelligence,
    parallel chunking, speaker turn detection, subtitle generation (SRT/VTT), and AI executive summaries.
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

    try:
        from app.services.audio.audio_transcriber import transcribe_or_translate_audio
        result = await transcribe_or_translate_audio(
            file_bytes=file_bytes,
            filename=safe_name,
            task=task or "transcribe",
            source_language=language,
            target_language=target_language or "en",
            model=model,
            speakers=speakers,
            generate_summary=generate_summary,
            prompt=prompt,
            timestamps=timestamps,
        )
    except Exception as ex:
        logger.error(f"Whisper speech processing failed: {ex}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Speech recognition service error: {str(ex)}"
        )

    result["filename"] = safe_name

    # Log AI request
    try:
        ai_req = AIRequest(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            file_id=None,
            request_type="transcribe",
            prompt=f"{(task or 'transcribe').capitalize()}: {safe_name}",
            response=result.get("text", "")[:2000],
        )
        db.add(ai_req)
        current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
        await db.flush()
    except Exception as log_err:
        logger.debug(f"Failed to record AI request log: {log_err}")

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

    clean_text, n_inj = sanitize_rag_context(text)
    if n_inj > 0:
        logger.warning(f"[SECURITY] Prompt injection blocked in /analyze-resume: user={current_user.id}")

    extracted = await ai_provider.extract(clean_text, "resume", RESUME_SCHEMA)
    
    # Resumes are highly likely to contain PII (phone numbers, emails) but the extractor
    # schema explicitly asks for them. We will scan the summary/highlights for PII leaks, 
    # but be careful not to redact the explicitly requested email/phone fields if possible.
    # For now, we apply standard scanning to the whole JSON string and parse it back.
    import json
    safe_extracted_str = scan_ai_output(json.dumps(extracted))
    try:
        extracted = json.loads(safe_extracted_str)
    except json.JSONDecodeError:
        pass

    return {
        "extracted": extracted,
        "filename": file.filename,
    }
