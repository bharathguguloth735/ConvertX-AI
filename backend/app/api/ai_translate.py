"""
ConvertXAI — AI Translation API Router
Handles text and document translation across multiple languages.
"""

import json
import logging
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_common import TranslateRequest, _extract_text_from_bytes
from app.database import get_db
from app.models import File as FileModel
from app.models import FileStatus, ToolCategory, User
from app.security.ai_safety import sanitize_user_input_for_llm, scan_ai_output
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.services.ai.ai_provider import AIProvider, ai_provider
from app.services.ai_credits import (
    attach_streaming_credit_cookies,
    authorize_ai_process,
    record_ai_process_usage,
    record_ai_process_usage_detached,
)
from app.services.dependencies import get_ai_provider
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.api.ai.translate")

router = APIRouter(tags=["AI Translation"])


@router.post("/translate")
async def translate_text(
    data: TranslateRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
    ai: AIProvider = Depends(get_ai_provider),
):
    """Translate text to a target language."""
    _, guest_state = authorize_ai_process(current_user, "translate", request=request)

    clean_prompt = sanitize_user_input_for_llm(data.text)
    if not clean_prompt:
        raise HTTPException(status_code=400, detail="Please enter valid text to translate.")

    try:
        translated = await ai.translate(clean_prompt, data.target_language, data.source_language)
        translated = scan_ai_output(translated)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Translation service encountered an error: {str(e)}")

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "translate",
        request=request,
        response=response,
        guest_state=guest_state,
        prompt_preview=data.text[:2000],
        response_preview=translated,
    )

    return {
        "translated_text": translated,
        "target_language": data.target_language,
        "credits": credits_summary,
    }


@router.post("/translate/stream")
async def translate_stream_route(
    data: TranslateRequest,
    request: Request,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Real-time Server-Sent Events (SSE) streaming endpoint for translation.
    """
    _, guest_state = authorize_ai_process(current_user, "translate_stream", request=request)

    clean_prompt = sanitize_user_input_for_llm(data.text)
    if not clean_prompt:
        raise HTTPException(status_code=400, detail="Please enter valid text to translate.")

    user_id = current_user.id
    target_language = data.target_language
    source_language = data.source_language

    async def event_generator():
        collected_tokens = []
        credits_summary = {}
        try:
            async for token in ai_provider.translate_stream(clean_prompt, target_language, source_language):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"
            full_response = scan_ai_output("".join(collected_tokens))
            credits_summary = await record_ai_process_usage_detached(
                user_id,
                "translate_stream",
                request=request,
                guest_state=guest_state,
                prompt_preview=clean_prompt[:2000],
                response_preview=full_response,
            )
            yield f"data: {json.dumps({'done': True, 'target_language': target_language, 'credits': credits_summary})}\n\n"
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


@router.post("/translate-file")
async def translate_file(
    request: Request,
    response: Response,
    file: UploadFile = File(...),
    target_language: str = Form("Spanish"),
    source_language: str = Form("auto"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Upload a document (PDF, TXT, DOCX) and translate its contents."""
    _, guest_state = authorize_ai_process(current_user, "translate_file", request=request)

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(400, "File is empty")

    safe_name = sanitize_filename(file.filename or "document.txt")
    detected_mime = detect_mime_type(file_bytes, safe_name)

    path = generate_storage_path(current_user.id, safe_name, "ai_docs")
    try:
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
            tool_type="translate",
            category=ToolCategory.AI,
        )
        db.add(db_file)
        await db.flush()
    except Exception as e:
        logger.warning(f"File storage failed during translation: {e}")

    text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)
    clean_extracted = sanitize_user_input_for_llm(text[:10000])
    if not clean_extracted:
        raise HTTPException(400, "Could not extract readable text from document.")

    try:
        translated = await ai_provider.translate(clean_extracted, target_language, source_language)
        translated = scan_ai_output(translated)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Translation failed: {str(e)}")

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "translate_file",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=db_file.id if "db_file" in locals() else None,
        prompt_preview=text[:2000],
        response_preview=translated,
    )

    return {
        "original_text": text[:10000],
        "translated_text": translated,
        "target_language": target_language,
        "source_language": source_language,
        "filename": safe_name,
        "credits": credits_summary,
    }
