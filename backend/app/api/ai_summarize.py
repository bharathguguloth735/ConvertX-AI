"""
ConvertXAI — AI Summarization & Document Extraction API Router
Handles text & file summarization, SSE streaming, classification, invoice extraction, and resume analysis.
"""

import asyncio
import io
import json
import logging
import re
import uuid
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_common import (
    SummarizeRequest,
    _chunk_text,
    _extract_pdf_text_with_ocr_fallback,
    _extract_text_from_bytes,
    _format_document_title_and_bullets,
)
from app.config import settings
from app.database import get_db
from app.models import DocumentChunk, FileStatus, ToolCategory, User
from app.models import File as FileModel
from app.security.ai_safety import (
    sanitize_rag_context,
    sanitize_user_input_for_llm,
    scan_ai_output,
    validate_model,
)
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ai_provider import AIProvider, ai_provider
from app.services.ai_credits import (
    attach_streaming_credit_cookies,
    authorize_ai_process,
    record_ai_process_usage,
    record_ai_process_usage_detached,
)
from app.services.dependencies import get_ai_provider, get_pdf_service, get_storage_service
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import StorageProvider, generate_storage_path, storage

logger = logging.getLogger("convertxai.api.ai.summarize")

router = APIRouter(tags=["AI Summarization"])


@router.post("/summarize", dependencies=[Depends(standard_rate_limiter)])
async def summarize(
    data: SummarizeRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    ai: AIProvider = Depends(get_ai_provider),
    pdf_service: PDFService = Depends(get_pdf_service),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    """Summarize text or a previously uploaded document."""
    _, guest_state = authorize_ai_process(current_user, "summarize", request=request)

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
        file_bytes = await storage_service.download(f.storage_path)

        if "pdf" in (f.mime_type or ""):
            text = pdf_service.pdf_to_text(file_bytes)
        else:
            text = file_bytes.decode("utf-8", errors="replace")

    if not text:
        raise HTTPException(400, "No text or file_id provided")

    text_chunk = text[:12000]
    clean_text, n_inj = sanitize_rag_context(text_chunk)
    clean_text = sanitize_user_input_for_llm(clean_text)
    if n_inj > 0:
        logger.warning(f"[SECURITY] Prompt injection blocked in /summarize: user={current_user.id}")

    summary = await ai.summarize(clean_text, style=data.style, model=safe_model)
    summary = scan_ai_output(summary)

    # Deduct credit cost and log request
    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "summarize",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=data.file_id,
        prompt_preview=text_chunk[:2000],
        response_preview=summary,
    )

    return {
        "summary": summary,
        "style": data.style,
        "credits": credits_summary,
    }


@router.post("/summarize/stream")
async def summarize_stream_route(
    data: SummarizeRequest,
    request: Request,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Real-time Server-Sent Events (SSE) streaming endpoint for document summarization.
    """
    _, guest_state = authorize_ai_process(current_user, "summarize_stream", request=request)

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

            full_response = scan_ai_output("".join(collected_tokens))
            credits_summary = await record_ai_process_usage_detached(
                user_id,
                "summarize_stream",
                request=request,
                guest_state=guest_state,
                document_id=target_file_id,
                prompt_preview=text_chunk[:2000],
                response_preview=full_response,
            )
            yield f"data: {json.dumps({'done': True, 'style': style, 'credits': credits_summary})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    stream_res = StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
    attach_streaming_credit_cookies(stream_res, current_user, guest_state, request=request)
    return stream_res


@router.post("/summarize-file", dependencies=[Depends(standard_rate_limiter)])
async def summarize_file(
    background_tasks: BackgroundTasks,
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    style: str = Form("detailed"),
    model: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Upload a file (PDF, TXT, image) and generate an AI summary directly."""
    _, guest_state = authorize_ai_process(current_user, "summarize_file", request=request)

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

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "summarize_file",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=db_file.id,
        prompt_preview=text_chunk[:2000],
        response_preview=summary,
    )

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
        "credits": credits_summary,
    }


@router.post("/classify", dependencies=[Depends(standard_rate_limiter)])
async def classify_document(
    request: Request,
    response: Response,
    file: Optional[UploadFile] = File(None),
    text: Optional[str] = Form(None),
    file_id: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Classify a document (Invoice, Resume, Contract, etc.).
    Accepts: direct file upload, raw text, or a previously stored file_id.
    """
    _, guest_state = authorize_ai_process(current_user, "classify", request=request)

    extracted_text: str = ""

    if file and file.filename:
        file_bytes = await file.read()
        safe_name = sanitize_filename(file.filename or "document")
        detected_mime = detect_mime_type(file_bytes, safe_name)
        if file_bytes:
            from app.services.tool_file_mongo import ToolFileRepository

            await ToolFileRepository.save_tool_file(
                storage_path=generate_storage_path(current_user.id, safe_name, "uploads"),
                file_bytes=file_bytes,
                user_id=current_user.id,
                original_filename=safe_name,
                mime_type=detected_mime,
                tool_type="classify",
                category="ai",
                is_output=False,
                source="ai_classify",
            )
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
                FileModel.user_id == current_user.id,  # ← IDOR fix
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

    # Deduct credits and log AI usage
    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "classify",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=extracted_text[:500],
        response_preview=str(classification.get("document_type", "unknown")),
    )
    if isinstance(classification, dict):
        classification["credits"] = credits_summary

    return classification


# ─── Audio Transcription ─────────────────────────────────────────────────────

ALLOWED_AUDIO_EXTENSIONS = {
    "mp3",
    "wav",
    "mp4",
    "m4a",
    "mov",
    "webm",
    "ogg",
    "flac",
    "aac",
}


from pydantic import BaseModel


class TranslateTranscriptRequest(BaseModel):
    text: str
    segments: List[dict] = []
    target_language: str = "es"


@router.post("/transcribe/translate-transcript")
async def translate_transcript_route(
    data: TranslateTranscriptRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Translate an existing transcript and its segments into any target language on the fly."""
    _, guest_state = authorize_ai_process(current_user, "translate_transcript", request=request)

    from app.services.audio.audio_transcriber import translate_existing_transcript

    try:
        res = await translate_existing_transcript(data.text, data.segments, data.target_language)
        credits_summary = await record_ai_process_usage(
            db,
            current_user,
            "translate_transcript",
            request=request,
            response=response,
            guest_state=guest_state,
            prompt_preview=f"Translate transcript -> {data.target_language}",
            response_preview=(res.get("text") or "")[:500] if isinstance(res, dict) else "",
        )
        if isinstance(res, dict):
            res["credits"] = credits_summary
        return res
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Transcript translation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Transcript translation failed: {str(e)}")


@router.post("/transcribe")
async def transcribe_audio(
    request: Request,
    response: Response,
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
    _, guest_state = authorize_ai_process(current_user, "transcribe", request=request)

    filename = file.filename or "audio.mp3"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            400, f"Unsupported file type '{ext}'. Supported: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}."
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "Uploaded file is empty.")

    safe_name = sanitize_filename(filename)
    from app.services.storage.storage_service import generate_storage_path
    from app.services.tool_file_mongo import ToolFileRepository

    await ToolFileRepository.save_tool_file(
        storage_path=generate_storage_path(current_user.id, safe_name, "uploads"),
        file_bytes=file_bytes,
        user_id=current_user.id,
        original_filename=safe_name,
        mime_type=file.content_type or "audio/mpeg",
        tool_type="transcribe",
        category="ai",
        is_output=False,
        source="ai_transcribe",
    )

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
        raise HTTPException(status_code=500, detail=f"Speech recognition service error: {str(ex)}")

    result["filename"] = safe_name

    # Deduct credits and log AI request
    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "transcribe",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=f"{(task or 'transcribe').capitalize()}: {safe_name}",
        response_preview=result.get("text", "")[:2000],
    )
    if isinstance(result, dict):
        result["credits"] = credits_summary

    return result


@router.post("/extract-invoice", dependencies=[Depends(standard_rate_limiter)])
async def extract_invoice_route(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Route for AI Invoice Extractor."""
    from app.api.invoice import analyze_invoice

    return await analyze_invoice(request=request, response=response, file=file, current_user=current_user, db=db)


RESUME_SCHEMA = {
    "candidate_name": "Full Name",
    "email": "email address",
    "phone": "phone number",
    "summary": "Professional summary in 2-3 sentences",
    "skills": ["Skill 1", "Skill 2"],
    "experience": [
        {"role": "Title", "company": "Company Name", "duration": "Years or Dates", "highlights": "Key achievements"}
    ],
    "education": [{"degree": "Degree", "institution": "University/School", "year": "Graduation Year"}],
    "strengths": ["Key strength 1", "Key strength 2"],
}


def _extract_resume_text_sync(file_bytes: bytes, filename: str) -> str:
    """Extract resume text from PDF (with OCR fallback for scans), DOCX, images, or plain text."""
    clean_text = ""
    low_name = (filename or "").lower()
    is_pdf = low_name.endswith(".pdf") or file_bytes.startswith(b"%PDF")
    is_image = low_name.endswith((".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"))

    if is_pdf:
        clean_text = _extract_pdf_text_with_ocr_fallback(file_bytes, filename, min_native_words=5)
    elif is_image:
        try:
            from app.api.ocr import _perform_ocr_on_image_bytes

            ocr_text, _, _, _ = _perform_ocr_on_image_bytes(file_bytes)
            clean_text = ocr_text.strip()
        except Exception as exc:
            logger.warning(f"OCR extraction failed for image resume '{filename}': {exc}")
    elif low_name.endswith(".docx"):
        try:
            import docx

            doc = docx.Document(io.BytesIO(file_bytes))
            parts = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    row_vals = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
                    if row_vals:
                        parts.append(" | ".join(row_vals))
            clean_text = "\n".join(parts)
        except Exception as exc:
            logger.warning(f"DOCX extraction failed for resume '{filename}': {exc}")
            raise HTTPException(
                400, "Could not read the uploaded DOCX file. Please upload a valid PDF, DOCX, or TXT file."
            )
    else:
        clean_text = file_bytes.decode("utf-8", errors="ignore")

    return clean_text.strip()


@router.post("/analyze-resume", dependencies=[Depends(standard_rate_limiter)])
async def analyze_resume_route(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    target_role: Optional[str] = Form(None),
    job_description: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    ai: AIProvider = Depends(get_ai_provider),
):
    """Route for AI Resume Analyzer & ATS Scorer (supports native PDFs, scanned PDFs via OCR, DOCX, images, and TXT)."""
    _, guest_state = authorize_ai_process(current_user, "analyze_resume", request=request)

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "Uploaded file is empty.")

    safe_name = sanitize_filename(file.filename or "resume")
    from app.services.storage.storage_service import generate_storage_path
    from app.services.tool_file_mongo import ToolFileRepository

    await ToolFileRepository.save_tool_file(
        storage_path=generate_storage_path(current_user.id, safe_name, "uploads"),
        file_bytes=file_bytes,
        user_id=current_user.id,
        original_filename=safe_name,
        mime_type=file.content_type or "application/pdf",
        tool_type="analyze_resume",
        category="ai",
        is_output=False,
        source="ai_resume",
    )
    text = await asyncio.to_thread(_extract_resume_text_sync, file_bytes, safe_name)

    meaningful_check = re.sub(r"---\s*Page\s*\d+\s*---", "", text).strip()
    if not meaningful_check:
        raise HTTPException(
            400,
            "No readable text was found in the uploaded file. Please upload a clearer scan, text PDF, DOCX, or TXT resume.",
        )

    clean_text, n_inj = sanitize_rag_context(text)
    if n_inj > 0:
        user_ref = getattr(current_user, "id", None) or "guest"
        logger.warning(f"[SECURITY] Prompt injection blocked in /analyze-resume: user={user_ref}")

    clean_role = sanitize_user_input_for_llm((target_role or "").strip())[:120]
    clean_jd = sanitize_user_input_for_llm((job_description or "").strip())[:4000]
    extract_input = f"Target Role: {clean_role}\n\n{clean_text}" if clean_role else clean_text

    extracted = await ai.extract(extract_input, "resume", RESUME_SCHEMA)
    if not isinstance(extracted, dict):
        extracted = {}

    from app.services.ai.resume_ats import compute_resume_ats_score, extract_verified_skills

    verified_skills = extract_verified_skills(clean_text, extracted.get("skills"))
    if verified_skills:
        extracted["skills"] = verified_skills

    ats_analysis = compute_resume_ats_score(
        raw_text=clean_text,
        extracted=extracted,
        target_role=clean_role,
        job_description=clean_jd,
    )

    import json as _json

    safe_extracted_str = scan_ai_output(_json.dumps(extracted))
    try:
        parsed = _json.loads(safe_extracted_str)
        if isinstance(parsed, dict):
            extracted = parsed
    except _json.JSONDecodeError:
        pass

    safe_ats_str = scan_ai_output(_json.dumps(ats_analysis))
    try:
        parsed_ats = _json.loads(safe_ats_str)
        if isinstance(parsed_ats, dict):
            ats_analysis = parsed_ats
    except _json.JSONDecodeError:
        pass

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "analyze_resume",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=f"Resume: {safe_name}",
        response_preview=safe_extracted_str[:2000],
    )

    return {
        "extracted": extracted,
        "ats_score": ats_analysis["score"],
        "ats_analysis": ats_analysis,
        "filename": file.filename or safe_name,
        "credits": credits_summary,
    }
