"""
DocuFlow AI — AI RAG & Interactive Document Q&A API Router
Handles document chunking/indexing, hybrid retrieval (dense embeddings + lexical), streaming Q&A, and conversation history.
"""
import json
import uuid
import logging
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db, AsyncSessionLocal
from app.models import User, File as FileModel, DocumentChunk, AIRequest, ToolCategory, FileStatus
from app.security.dependencies import get_current_user_or_guest
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ai_provider import ai_provider
from app.services.storage.storage_service import storage, generate_storage_path
from app.security.file_validation import sanitize_filename, detect_mime_type
from app.api.ai_common import (
    AskDocumentRequest,
    _extract_text_from_bytes,
    _extract_text_from_bytes,
    _chunk_text,
    background_build_and_index_chunks,
    background_build_and_index_chunks,
    retrieve_top_chunks,
)
from app.worker.tasks import build_and_index_chunks_task
from app.config import settings, is_celery_broker_active

logger = logging.getLogger("docuflow.api.ai.rag")

router = APIRouter(tags=["AI Document Q&A (RAG)"])


@router.post("/index-document", dependencies=[Depends(standard_rate_limiter)])
async def index_document_for_rag(
    background_tasks: BackgroundTasks,
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Index a document for Ask Your Document (RAG).
    Supports direct multipart file upload or existing file_id.
    """
    target_file_id = file_id
    text = ""

    if file:
        file_bytes = await file.read()
        if not file_bytes:
            raise HTTPException(400, "Uploaded file is empty")

        safe_name = sanitize_filename(file.filename or "indexed_doc.pdf")
        detected_mime = detect_mime_type(file_bytes, safe_name)
        path = generate_storage_path(current_user.id, safe_name, "rag_docs")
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
            tool_type="ask_document",
            category=ToolCategory.AI,
        )
        db.add(db_file)
        await db.flush()
        target_file_id = db_file.id

        text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)

    elif file_id:
        result = await db.execute(
            select(FileModel).where(FileModel.id == file_id)
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")

        # Check if already indexed
        existing = await db.execute(
            select(DocumentChunk).where(DocumentChunk.file_id == file_id).limit(1)
        )
        if existing.scalar_one_or_none():
            return {"document_id": file_id, "file_id": file_id, "message": "Document already indexed"}

        file_bytes = await storage.download(f.storage_path)
        text = _extract_text_from_bytes(file_bytes, f.original_filename or "document", f.mime_type or "")
    else:
        raise HTTPException(400, "Either file or file_id must be provided")

    if not text.strip():
        text = "Empty document content."

    # Start non-blocking indexing for RAG
    if is_celery_broker_active():
        try:
            build_and_index_chunks_task.delay(target_file_id, text, 500, 50)
        except Exception:
            background_tasks.add_task(background_build_and_index_chunks, target_file_id, text)
    else:
        background_tasks.add_task(background_build_and_index_chunks, target_file_id, text)

    return {
        "document_id": target_file_id,
        "file_id": target_file_id,
        "message": "Document is being indexed in the background",
    }


@router.post("/ask-document", dependencies=[Depends(standard_rate_limiter)])
async def ask_document(
    data: AskDocumentRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Ask a question about an indexed document (Hybrid Dense Vector + Lexical RAG)."""
    target_id = data.document_id or data.file_id
    if not target_id:
        raise HTTPException(400, "document_id or file_id required")

    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    # If no chunks exist yet, check if file exists and auto-index
    if not chunks:
        file_result = await db.execute(
            select(FileModel).where(FileModel.id == target_id)
        )
        f = file_result.scalar_one_or_none()
        if f:
            file_bytes = await storage.download(f.storage_path)
            text = _extract_text_from_bytes(file_bytes, f.original_filename or "document", f.mime_type or "")

            if not text.strip():
                text = f"Document: {f.original_filename}"
            new_chunks = _chunk_text(text, chunk_size=500, overlap=50)
            for i, (chunk_text, page_num) in enumerate(new_chunks):
                emb = await ai_provider.embed(chunk_text)
                chunk = DocumentChunk(
                    id=str(uuid.uuid4()),
                    file_id=target_id,
                    chunk_index=i,
                    content=chunk_text,
                    page_number=page_num,
                    embedding_json=json.dumps(emb),
                )
                db.add(chunk)
            await db.flush()
            chunks_result = await db.execute(
                select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
            )
            chunks = chunks_result.scalars().all()

    if not chunks:
        return {
            "answer": "I could not find information in this document.",
            "sources": [],
            "question": data.question,
        }

    top_chunks = await retrieve_top_chunks(chunks, data.question, top_k=6)
    context_texts = [c.content for c in top_chunks]
    page_refs = sorted(list(set(c.page_number for c in top_chunks if c.page_number)))

    answer = await ai_provider.answer_question(data.question, context_texts, model=data.model)

    # Log request in SQL
    ai_req = AIRequest(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        file_id=target_id,
        request_type="ask_document",
        prompt=data.question,
        response=answer,
    )
    db.add(ai_req)
    current_user.ai_requests_used = (current_user.ai_requests_used or 0) + 1
    await db.flush()

    # Persist chat interaction in MongoDB Atlas (Option A: Hybrid Architecture)
    try:
        from app.services.mongo_service import ChatHistoryRepository
        await ChatHistoryRepository.append_message(
            document_id=target_id,
            user_id=current_user.id,
            role="user",
            content=data.question,
        )
        await ChatHistoryRepository.append_message(
            document_id=target_id,
            user_id=current_user.id,
            role="assistant",
            content=answer,
            sources=[{"page": p} for p in page_refs],
        )
    except Exception as e:
        logger.warning(f"MongoDB chat persistence warning: {e}")

    return {
        "answer": answer,
        "sources": [{"page": p} for p in page_refs],
        "question": data.question,
    }


@router.post("/ask-document/stream")
async def ask_document_stream(
    data: AskDocumentRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Real-time Server-Sent Events (SSE) streaming endpoint for Ask Document (Hybrid RAG).
    Streams answer tokens as they are generated and persists conversations in MongoDB.
    """
    target_id = data.document_id or data.file_id
    if not target_id:
        raise HTTPException(400, "document_id or file_id required")

    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    if not chunks:
        file_result = await db.execute(
            select(FileModel).where(FileModel.id == target_id)
        )
        f = file_result.scalar_one_or_none()
        if f:
            file_bytes = await storage.download(f.storage_path)
            text = _extract_text_from_bytes(file_bytes, f.original_filename or "document", f.mime_type or "")
            if not text.strip():
                text = f"Document: {f.original_filename}"
            new_chunks = _chunk_text(text, chunk_size=500, overlap=50)
            for i, (chunk_text, page_num) in enumerate(new_chunks):
                emb = await ai_provider.embed(chunk_text)
                chunk = DocumentChunk(
                    id=str(uuid.uuid4()),
                    file_id=target_id,
                    chunk_index=i,
                    content=chunk_text,
                    page_number=page_num,
                    embedding_json=json.dumps(emb),
                )
                db.add(chunk)
            await db.flush()
            chunks_result = await db.execute(
                select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
            )
            chunks = chunks_result.scalars().all()

    if not chunks:
        async def empty_generator():
            yield f"data: {json.dumps({'token': 'I could not find information in this document.'})}\n\n"
            yield f"data: {json.dumps({'done': True, 'sources': [], 'question': data.question})}\n\n"
        return StreamingResponse(empty_generator(), media_type="text/event-stream")

    top_chunks = await retrieve_top_chunks(chunks, data.question, top_k=6)
    context_texts = [c.content for c in top_chunks]
    page_refs = sorted(list(set(c.page_number for c in top_chunks if c.page_number)))
    sources = [{"page": p} for p in page_refs]

    user_id = current_user.id

    async def event_generator():
        collected_tokens = []
        try:
            async for token in ai_provider.answer_question_stream(data.question, context_texts, model=data.model):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"

            yield f"data: {json.dumps({'done': True, 'sources': sources, 'question': data.question})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        # Log AI request in SQL
        full_response = "".join(collected_tokens)
        try:
            async with AsyncSessionLocal() as session:
                ai_req = AIRequest(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    file_id=target_id,
                    request_type="ask_document_stream",
                    prompt=data.question,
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

        # Persist conversation to MongoDB Atlas (Option A: Hybrid Architecture)
        try:
            from app.services.mongo_service import ChatHistoryRepository
            await ChatHistoryRepository.append_message(
                document_id=target_id,
                user_id=user_id,
                role="user",
                content=data.question,
            )
            await ChatHistoryRepository.append_message(
                document_id=target_id,
                user_id=user_id,
                role="assistant",
                content=full_response,
                sources=sources,
            )
        except Exception as e:
            logger.warning(f"MongoDB chat persistence warning: {e}")

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )


@router.get("/conversations/{document_id}")
async def get_document_conversation(
    document_id: str,
    current_user: User = Depends(get_current_user_or_guest),
):
    """Fetch stored conversation history for a document from MongoDB Atlas."""
    from app.services.mongo_service import ChatHistoryRepository
    conv = await ChatHistoryRepository.get_conversation(document_id, current_user.id)
    if not conv:
        return {"document_id": document_id, "messages": []}
    return {
        "document_id": document_id,
        "document_title": conv.get("document_title", ""),
        "messages": conv.get("messages", []),
        "created_at": conv.get("created_at"),
        "updated_at": conv.get("updated_at"),
    }


@router.delete("/conversations/{document_id}")
async def clear_document_conversation(
    document_id: str,
    current_user: User = Depends(get_current_user_or_guest),
):
    """Clear conversation history for a document from MongoDB Atlas."""
    from app.services.mongo_service import ChatHistoryRepository
    cleared = await ChatHistoryRepository.clear_conversation(document_id, current_user.id)
    return {"document_id": document_id, "cleared": cleared}
