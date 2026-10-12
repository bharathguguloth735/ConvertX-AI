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
from app.security.ai_safety import (
    sanitize_rag_context,
    scan_ai_output,
    validate_model,
    build_rag_system_prompt,
)
from app.services.ai.ai_provider import ai_provider
from app.services.storage.storage_service import storage, generate_storage_path
from app.security.file_validation import sanitize_filename, detect_mime_type
from app.api.ai_common import (
    AskDocumentRequest,
    _extract_text_from_bytes,
    _chunk_text,
    background_build_and_index_chunks,
    retrieve_top_chunks,
    generate_dynamic_sample_questions,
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
    Immediately parses, chunks, and indexes the document for guaranteed instant Q&A.
    """
    target_file_id = file_id
    text = ""
    safe_name = "document"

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
            select(FileModel).where(
                FileModel.id == file_id,
                (FileModel.user_id == current_user.id) | (FileModel.user_id == "guest_user_id"),
            )
        )
        f = result.scalar_one_or_none()
        if not f:
            raise HTTPException(404, "File not found")

        safe_name = f.original_filename or "document"

        # Check if already indexed
        existing = await db.execute(
            select(DocumentChunk).where(DocumentChunk.file_id == file_id).order_by(DocumentChunk.chunk_index)
        )
        existing_chunks = existing.scalars().all()
        if existing_chunks:
            full_text = "\n".join(c.content for c in existing_chunks[:8])
            suggested_qs = generate_dynamic_sample_questions(full_text, safe_name)
            total_pages = max([c.page_number for c in existing_chunks if c.page_number] or [1])
            return {
                "document_id": file_id,
                "file_id": file_id,
                "filename": safe_name,
                "total_chunks": len(existing_chunks),
                "total_pages": total_pages,
                "suggested_questions": suggested_qs,
                "message": "Document already indexed and ready",
            }

        file_bytes = await storage.download(f.storage_path)
        text = _extract_text_from_bytes(file_bytes, safe_name, f.mime_type or "")
    else:
        raise HTTPException(400, "Either file or file_id must be provided")

    if not text.strip():
        text = f"Document: {safe_name}"

    # Build and persist chunks synchronously so the index is guaranteed to be ready immediately!
    new_chunks = _chunk_text(text, chunk_size=500, overlap=50)
    for i, (chunk_text, page_num) in enumerate(new_chunks):
        emb = await ai_provider.embed(chunk_text)
        chunk = DocumentChunk(
            id=str(uuid.uuid4()),
            file_id=target_file_id,
            chunk_index=i,
            content=chunk_text,
            page_number=page_num,
            embedding_json=json.dumps(emb),
        )
        db.add(chunk)
    await db.flush()

    suggested_qs = generate_dynamic_sample_questions(text, safe_name)
    total_pages = max([p for _, p in new_chunks] or [1])

    # Sync chunks to MongoDB Atlas asynchronously if available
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
        background_tasks.add_task(DocumentChunkRepository.save_chunks, target_file_id, mongo_chunks)
    except Exception:
        pass

    return {
        "document_id": target_file_id,
        "file_id": target_file_id,
        "filename": safe_name,
        "total_chunks": len(new_chunks),
        "total_pages": total_pages,
        "suggested_questions": suggested_qs,
        "message": "Document indexed successfully and ready for interactive Q&A",
    }


@router.post("/ask-document", dependencies=[Depends(standard_rate_limiter)])
async def ask_document(
    data: AskDocumentRequest,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """Ask a question about an indexed document (Hybrid Dense Vector + Lexical RAG with Conversation Memory)."""
    # Enforce AI requests per month: Free plan has 20, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

    target_id = data.document_id or data.file_id
    if not target_id:
        raise HTTPException(400, "document_id or file_id required")

    # Validate user-supplied model name against allowlist (prevents cost abuse)
    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    # If no chunks exist yet, check if file exists and auto-index
    if not chunks:
        file_result = await db.execute(
            select(FileModel).where(
                FileModel.id == target_id,
                (FileModel.user_id == current_user.id) | (FileModel.user_id == "guest_user_id"),
            )
        )
        f = file_result.scalar_one_or_none()
        if not f:
            file_result = await db.execute(select(FileModel).where(FileModel.id == target_id))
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

    top_chunks = await retrieve_top_chunks(chunks, data.question, top_k=6) if chunks else []
    if not top_chunks and chunks:
        top_chunks = list(chunks[:6])

    # ── Prompt Injection Shield ──────────────────────────────────────────────
    sanitized_texts = []
    total_injections = 0
    for chunk_content in [c.content for c in top_chunks]:
        clean_text, n_injections = sanitize_rag_context(chunk_content)
        sanitized_texts.append(clean_text)
        total_injections += n_injections

    if not sanitized_texts and chunks:
        sanitized_texts = [c.content for c in chunks[:6]]

    if not sanitized_texts:
        return {
            "answer": "Document content could not be located. Please ensure the document is uploaded properly.",
            "sources": [],
            "question": data.question,
        }

    if total_injections > 0:
        logger.warning(
            f"[SECURITY] Prompt injection attempt detected in document '{target_id}' "
            f"({total_injections} pattern(s)) — context sanitized before AI call. "
            f"User: {current_user.id}"
        )

    page_refs = sorted(list(set(c.page_number for c in top_chunks if c.page_number)))
    sources = [{"page": p} for p in page_refs]

    # ── Multi-Turn Conversation Memory ───────────────────────────────────────
    history_context = ""
    if data.history:
        recent = data.history[-6:]
        lines = []
        for h in recent:
            content = h.content or h.text or ""
            if content.strip():
                role_label = "User" if h.role == "user" else "Assistant"
                lines.append(f"{role_label}: {content.strip()}")
        if lines:
            history_context = "Recent Conversation History:\n" + "\n".join(lines) + "\n\n"

    full_query = f"{history_context}User Question: {data.question}" if history_context else data.question

    answer = await ai_provider.answer_question(
        full_query,
        sanitized_texts,
        model=safe_model,
        system_prompt=build_rag_system_prompt(),
    )

    # ── AI Output PII Scanner ─────────────────────────────────────────────────
    answer = scan_ai_output(answer)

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
            sources=sources,
        )
    except Exception as e:
        logger.warning(f"MongoDB chat persistence warning: {e}")

    return {
        "answer": answer,
        "sources": sources,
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
    # Enforce AI requests per month: Free plan has 20, Student 50, Pro 500, Business/Enterprise Unlimited
    from app.security.plan_limits import check_ai_quota
    check_ai_quota(current_user)

    target_id = data.document_id or data.file_id
    if not target_id:
        raise HTTPException(400, "document_id or file_id required")

    # Validate model allowlist
    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id == target_id).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    if not chunks:
        # Fallback auto-index
        file_result = await db.execute(
            select(FileModel).where(
                FileModel.id == target_id,
                (FileModel.user_id == current_user.id) | (FileModel.user_id == "guest_user_id"),
            )
        )
        f = file_result.scalar_one_or_none()
        if not f:
            file_result = await db.execute(select(FileModel).where(FileModel.id == target_id))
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

    top_chunks = await retrieve_top_chunks(chunks, data.question, top_k=6) if chunks else []
    if not top_chunks and chunks:
        top_chunks = list(chunks[:6])

    # ── Prompt Injection Shield (streaming path) ─────────────────────────────
    sanitized_texts = []
    total_injections = 0
    for chunk_content in [c.content for c in top_chunks]:
        clean, n = sanitize_rag_context(chunk_content)
        sanitized_texts.append(clean)
        total_injections += n

    if not sanitized_texts and chunks:
        sanitized_texts = [c.content for c in chunks[:6]]

    if not sanitized_texts:
        async def empty_generator():
            yield f"data: {json.dumps({'token': 'Document details could not be loaded. Please ensure the document is uploaded.'})}\n\n"
            yield f"data: {json.dumps({'done': True, 'sources': [], 'question': data.question})}\n\n"
        return StreamingResponse(empty_generator(), media_type="text/event-stream")

    if total_injections > 0:
        logger.warning(
            f"[SECURITY] Prompt injection in stream path for doc '{target_id}' "
            f"({total_injections} pattern(s)), user={current_user.id}"
        )

    page_refs = sorted(list(set(c.page_number for c in top_chunks if c.page_number)))
    sources = [{"page": p} for p in page_refs]
    user_id = current_user.id

    # ── Multi-Turn Conversation Memory ───────────────────────────────────────
    history_context = ""
    if data.history:
        recent = data.history[-6:]
        lines = []
        for h in recent:
            content = h.content or h.text or ""
            if content.strip():
                role_label = "User" if h.role == "user" else "Assistant"
                lines.append(f"{role_label}: {content.strip()}")
        if lines:
            history_context = "Recent Conversation History:\n" + "\n".join(lines) + "\n\n"

    full_query = f"{history_context}User Question: {data.question}" if history_context else data.question

    async def event_generator():
        collected_tokens: list[str] = []
        try:
            async for token in ai_provider.answer_question_stream(
                full_query, sanitized_texts,
                model=safe_model,
                system_prompt=build_rag_system_prompt(),
            ):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"

            yield f"data: {json.dumps({'done': True, 'sources': sources, 'question': data.question})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        # Log AI request in SQL and apply PII scan to full streamed response
        full_response = scan_ai_output("".join(collected_tokens))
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
