"""
DocuFlow AI — AI Translation API Router
Handles text and document translation across multiple languages.
"""
import uuid
import logging
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User, File as FileModel, AIRequest, ToolCategory, FileStatus
from app.security.dependencies import get_current_user_or_guest
from app.services.ai.ai_provider import ai_provider
from app.services.storage.storage_service import storage, generate_storage_path
from app.security.file_validation import sanitize_filename, detect_mime_type
from app.api.ai_common import TranslateRequest, _extract_text_from_bytes

logger = logging.getLogger("docuflow.api.ai.translate")

router = APIRouter(tags=["AI Translation"])


@router.post("/translate")
async def translate_text(
    data: TranslateRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Translate text to a target language."""
    # Enforce AI requests per month: Free plan has 0, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

    if not data.text or not data.text.strip():
        raise HTTPException(status_code=400, detail="Please enter text to translate.")

    try:
        translated = await ai_provider.translate(data.text, data.target_language, data.source_language)
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Translation service encountered an error: {str(e)}"
        )

    try:
        ai_req = AIRequest(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            request_type="translate",
            prompt=data.text[:2000],
            response=translated,
        )
        db.add(ai_req)
        current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
        await db.flush()
    except Exception:
        pass

    return {"translated_text": translated, "target_language": data.target_language}


@router.post("/translate-file")
async def translate_file(
    file: UploadFile = File(...),
    target_language: str = Form("Spanish"),
    source_language: str = Form("auto"),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Upload a document (PDF, TXT, DOCX) and translate its contents."""
    # Enforce AI requests per month: Free plan has 0, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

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
    if not text.strip():
        raise HTTPException(400, "Could not extract readable text from document.")

    try:
        translated = await ai_provider.translate(text[:10000], target_language, source_language)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Translation failed: {str(e)}")

    try:
        ai_req = AIRequest(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            request_type="translate",
            prompt=text[:2000],
            response=translated,
        )
        db.add(ai_req)
        current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
        await db.flush()
    except Exception:
        pass

    return {
        "original_text": text[:10000],
        "translated_text": translated,
        "target_language": target_language,
        "source_language": source_language,
        "filename": safe_name,
    }
