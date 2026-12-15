"""
ConvertXAI — AI RAG & Interactive Document Q&A API Router
Handles document chunking/indexing, hybrid retrieval (dense embeddings + lexical), streaming Q&A, and conversation history.
"""

import json
import logging
import uuid
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_common import (
    AskDocumentRequest,
    _chunk_text,
    _extract_text_from_bytes,
    generate_bundle_sample_questions,
    generate_dynamic_sample_questions,
    retrieve_top_chunks,
)
from app.config import settings
from app.database import get_db
from app.models import DocumentChunk, FileStatus, ToolCategory, User
from app.models import File as FileModel
from app.security.ai_safety import (
    build_rag_system_prompt,
    sanitize_rag_context,
    sanitize_user_input_for_llm,
    scan_ai_output,
    validate_model,
)
from app.security.dependencies import get_current_user_or_guest
from app.security.file_validation import detect_mime_type, sanitize_filename
from app.security.rate_limiter import standard_rate_limiter
from app.services.ai.ai_provider import ai_provider
from app.services.ai_credits import (
    attach_streaming_credit_cookies,
    authorize_ai_process,
    record_ai_process_usage,
    record_ai_process_usage_detached,
)
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.api.ai.rag")

router = APIRouter(tags=["AI Document Q&A (RAG)"])


@router.post("/index-document", dependencies=[Depends(standard_rate_limiter)])
async def index_document_for_rag(
    background_tasks: BackgroundTasks,
    request: Request,
    response: Response,
    file: Optional[UploadFile] = File(None),
    file_id: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Index a document for Ask Your Document (RAG).
    Immediately parses, chunks, and indexes the document for guaranteed instant Q&A.
    """
    _, guest_state = authorize_ai_process(current_user, "index_document", request=request)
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

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "index_document",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=target_file_id,
        prompt_preview=f"Indexed document: {safe_name}",
        response_preview=f"{len(new_chunks)} chunks indexed",
    )

    return {
        "document_id": target_file_id,
        "file_id": target_file_id,
        "filename": safe_name,
        "total_chunks": len(new_chunks),
        "total_pages": total_pages,
        "suggested_questions": suggested_qs,
        "message": "Document indexed successfully and ready for interactive Q&A",
        "credits": credits_summary,
    }


@router.post("/index-bundle", dependencies=[Depends(standard_rate_limiter)])
async def index_bundle_for_rag(
    background_tasks: BackgroundTasks,
    request: Request,
    response: Response,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Index multiple documents simultaneously into a unified Cross-Modal AI RAG Workspace Bundle.
    Extracts text and visual tables across PDF, DOCX, XLSX, PPTX, CSV, and TXT files,
    indexing all chunks with document attribution for multi-document querying.
    """
    if not files:
        raise HTTPException(400, "At least one file must be provided")
    if len(files) > 20:
        raise HTTPException(400, "Maximum 20 files allowed per RAG indexing bundle")

    _, guest_state = authorize_ai_process(current_user, "index_bundle", request=request)

    bundle_id = f"bundle_{uuid.uuid4().hex[:12]}"
    indexed_docs = []
    total_chunks_created = 0

    for file in files:
        file_bytes = await file.read()
        if not file_bytes:
            continue

        safe_name = sanitize_filename(file.filename or "bundle_doc.pdf")
        detected_mime = detect_mime_type(file_bytes, safe_name)
        storage_path = generate_storage_path(current_user.id, safe_name, "rag_bundles")
        await storage.upload(file_bytes, storage_path, detected_mime)

        db_file = FileModel(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            original_filename=safe_name,
            stored_filename=safe_name,
            storage_path=storage_path,
            mime_type=detected_mime,
            file_size=len(file_bytes),
            file_extension=safe_name.rsplit(".", 1)[-1] if "." in safe_name else "",
            status=FileStatus.COMPLETED,
            tool_type="ask_document_bundle",
            category=ToolCategory.AI,
        )
        db.add(db_file)
        await db.flush()

        # Multi-modal extraction across PDF, Office docs, CSV, spreadsheets
        text = _extract_text_from_bytes(file_bytes, safe_name, detected_mime)
        if not text.strip():
            text = f"Document: {safe_name}"

        # Hierarchical chunking with document title tagging
        new_chunks = _chunk_text(text, chunk_size=500, overlap=50, doc_title=safe_name)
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

        total_chunks_created += len(new_chunks)
        max_pages = max([p for _, p in new_chunks] or [1])
        indexed_docs.append(
            {
                "document_id": db_file.id,
                "filename": safe_name,
                "file_size": len(file_bytes),
                "mime_type": detected_mime,
                "total_chunks": len(new_chunks),
                "total_pages": max_pages,
            }
        )

    await db.flush()

    # Generate cross-document comparative questions
    bundle_questions = generate_bundle_sample_questions(indexed_docs)
    primary_doc_id = indexed_docs[0]["document_id"] if indexed_docs else None

    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "index_bundle",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=primary_doc_id,
        prompt_preview=f"Indexed {len(indexed_docs)} documents",
        response_preview=f"{total_chunks_created} chunks indexed",
    )

    return {
        "bundle_id": bundle_id,
        "total_documents": len(indexed_docs),
        "total_chunks": total_chunks_created,
        "documents": indexed_docs,
        "document_ids": [d["document_id"] for d in indexed_docs],
        "suggested_questions": bundle_questions,
        "message": f"Successfully indexed {len(indexed_docs)} documents into cross-modal workspace bundle.",
        "credits": credits_summary,
    }


def _resolve_target_document_ids(data: AskDocumentRequest) -> List[str]:
    """Extract and deduplicate target document IDs from single or multi-document payload."""
    target_ids: List[str] = []
    if data.document_ids:
        target_ids.extend([d for d in data.document_ids if d])
    if data.file_ids:
        target_ids.extend([f for f in data.file_ids if f])
    if data.document_id:
        if "," in data.document_id:
            target_ids.extend([d.strip() for d in data.document_id.split(",") if d.strip()])
        else:
            target_ids.append(data.document_id.strip())
    elif data.file_id:
        target_ids.append(data.file_id.strip())

    return list(dict.fromkeys(target_ids))


@router.post("/ask-document", dependencies=[Depends(standard_rate_limiter)])
async def ask_document(
    data: AskDocumentRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Ask a question across one or multiple documents (Cross-Modal Multi-Doc RAG with Memory).
    Synthesizes facts across PDF, DOCX, XLSX, and TXT files with attributed citations.
    """
    _, guest_state = authorize_ai_process(current_user, "ask_document", request=request)

    target_ids = _resolve_target_document_ids(data)
    if not target_ids:
        raise HTTPException(400, "document_id, file_id, or document_ids required")

    data.question = sanitize_user_input_for_llm(data.question or "")
    if not data.question:
        raise HTTPException(400, "Please provide a valid question.")

    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    # Verify caller ownership before reading chunks or file bytes (prevents IDOR)
    from app.security.ownership import verify_rag_documents_access

    files_by_id = await verify_rag_documents_access(db, target_ids, current_user, guest_state)

    # Fetch chunks across all target documents
    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id.in_(target_ids)).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    # Auto-index fallback if no chunks found for single doc
    if not chunks and len(target_ids) == 1:
        target_id = target_ids[0]
        f = files_by_id.get(target_id)
        if f:
            file_bytes = await storage.download(f.storage_path)
            text = _extract_text_from_bytes(file_bytes, f.original_filename or "document", f.mime_type or "")
            if not text.strip():
                text = f"Document: {f.original_filename}"
            new_chunks = _chunk_text(text, chunk_size=500, overlap=50, doc_title=f.original_filename or "document")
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

    # Map file IDs to original file names for clear attribution
    files_result = await db.execute(select(FileModel).where(FileModel.id.in_(target_ids)))
    db_files = files_result.scalars().all()
    file_map = {f.id: (f.original_filename or "Document") for f in db_files}

    top_chunks = (
        await retrieve_top_chunks(chunks, data.question, top_k=8 if len(target_ids) > 1 else 6) if chunks else []
    )
    if not top_chunks and chunks:
        top_chunks = list(chunks[:6])

    # ── Prompt Injection Shield ──────────────────────────────────────────────
    sanitized_texts = []
    total_injections = 0
    for c in top_chunks:
        clean_text, n_injections = sanitize_rag_context(c.content)
        doc_name = file_map.get(c.file_id, "Document")
        attributed = f"[{doc_name} | Page {c.page_number or 1}]:\n{clean_text}"
        sanitized_texts.append(attributed)
        total_injections += n_injections

    if not sanitized_texts and chunks:
        sanitized_texts = [c.content for c in chunks[:6]]

    if not sanitized_texts:
        return {
            "answer": "Document content could not be located. Please ensure the documents are uploaded properly.",
            "sources": [],
            "question": data.question,
        }

    if total_injections > 0:
        logger.warning(
            f"[SECURITY] Prompt injection attempt detected in documents {target_ids} "
            f"({total_injections} pattern(s)) — context sanitized. User: {current_user.id}"
        )

    # Detailed multi-document sources
    sources = [
        {
            "document_id": c.file_id,
            "filename": file_map.get(c.file_id, "Document"),
            "page": c.page_number or 1,
        }
        for c in top_chunks
    ]
    # Deduplicate sources
    seen_sources = set()
    unique_sources = []
    for s in sources:
        key = (s["document_id"], s["page"])
        if key not in seen_sources:
            seen_sources.add(key)
            unique_sources.append(s)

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

    system_prompt = build_rag_system_prompt()
    if len(target_ids) > 1:
        doc_names_str = ", ".join(file_map.values())
        system_prompt += (
            f"\n\nCRITICAL MULTI-DOCUMENT CROSS-MODAL INSTRUCTION:\n"
            f"The user has loaded {len(target_ids)} documents into this workspace: {doc_names_str}.\n"
            "Compare, synthesize, and contrast information across all files. "
            "Always cite the source document name and page number for every key point or metric."
        )

    answer = await ai_provider.answer_question(
        full_query,
        sanitized_texts,
        model=safe_model,
        system_prompt=system_prompt,
    )

    # ── AI Output PII Scanner ─────────────────────────────────────────────────
    answer = scan_ai_output(answer)

    # Log request and deduct credit cost
    primary_file_id = target_ids[0] if target_ids else None
    credits_summary = await record_ai_process_usage(
        db,
        current_user,
        "ask_document",
        request=request,
        response=response,
        guest_state=guest_state,
        document_id=primary_file_id,
        prompt_preview=data.question,
        response_preview=answer,
    )

    # Persist in MongoDB
    try:
        from app.services.mongo_service import ChatHistoryRepository

        await ChatHistoryRepository.append_message(
            document_id=primary_file_id,
            user_id=current_user.id,
            role="user",
            content=data.question,
        )
        await ChatHistoryRepository.append_message(
            document_id=primary_file_id,
            user_id=current_user.id,
            role="assistant",
            content=answer,
            sources=unique_sources,
        )
    except Exception as e:
        logger.warning(f"MongoDB chat persistence warning: {e}")

    return {
        "answer": answer,
        "sources": unique_sources,
        "question": data.question,
        "documents_queried": len(target_ids),
        "credits": credits_summary,
    }


@router.post("/ask-document/stream")
async def ask_document_stream(
    data: AskDocumentRequest,
    request: Request,
    current_user: User = Depends(get_current_user_or_guest),
    db: AsyncSession = Depends(get_db),
):
    """
    Real-time Server-Sent Events (SSE) streaming endpoint for Multi-Document Cross-Modal RAG.
    Streams answer tokens with cross-document citations and persists conversations.
    """
    _, guest_state = authorize_ai_process(current_user, "ask_document_stream", request=request)

    target_ids = _resolve_target_document_ids(data)
    if not target_ids:
        raise HTTPException(400, "document_id, file_id, or document_ids required")

    data.question = sanitize_user_input_for_llm(data.question or "")
    if not data.question:
        raise HTTPException(400, "Please provide a valid question.")

    try:
        safe_model = validate_model(data.model, default=settings.ai_model)
    except ValueError as e:
        raise HTTPException(400, str(e))

    # Verify caller ownership before reading chunks or file bytes (prevents IDOR)
    from app.security.ownership import verify_rag_documents_access

    files_by_id = await verify_rag_documents_access(db, target_ids, current_user, guest_state)

    chunks_result = await db.execute(
        select(DocumentChunk).where(DocumentChunk.file_id.in_(target_ids)).order_by(DocumentChunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    if not chunks and len(target_ids) == 1:
        target_id = target_ids[0]
        f = files_by_id.get(target_id)
        if f:
            file_bytes = await storage.download(f.storage_path)
            text = _extract_text_from_bytes(file_bytes, f.original_filename or "document", f.mime_type or "")
            if not text.strip():
                text = f"Document: {f.original_filename}"
            new_chunks = _chunk_text(text, chunk_size=500, overlap=50, doc_title=f.original_filename or "document")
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

    files_result = await db.execute(select(FileModel).where(FileModel.id.in_(target_ids)))
    db_files = files_result.scalars().all()
    file_map = {f.id: (f.original_filename or "Document") for f in db_files}

    top_chunks = (
        await retrieve_top_chunks(chunks, data.question, top_k=8 if len(target_ids) > 1 else 6) if chunks else []
    )
    if not top_chunks and chunks:
        top_chunks = list(chunks[:6])

    sanitized_texts = []
    total_injections = 0
    for c in top_chunks:
        clean, n = sanitize_rag_context(c.content)
        doc_name = file_map.get(c.file_id, "Document")
        attributed = f"[{doc_name} | Page {c.page_number or 1}]:\n{clean}"
        sanitized_texts.append(attributed)
        total_injections += n

    if not sanitized_texts and chunks:
        sanitized_texts = [c.content for c in chunks[:6]]

    if not sanitized_texts:

        async def empty_generator():
            yield f"data: {json.dumps({'token': 'Document details could not be loaded. Please ensure the documents are uploaded.'})}\n\n"
            yield f"data: {json.dumps({'done': True, 'sources': [], 'question': data.question})}\n\n"

        return StreamingResponse(empty_generator(), media_type="text/event-stream")

    if total_injections > 0:
        logger.warning(
            f"[SECURITY] Prompt injection in stream path for docs {target_ids} "
            f"({total_injections} pattern(s)), user={current_user.id}"
        )

    sources = [
        {
            "document_id": c.file_id,
            "filename": file_map.get(c.file_id, "Document"),
            "page": c.page_number or 1,
        }
        for c in top_chunks
    ]
    seen_sources = set()
    unique_sources = []
    for s in sources:
        key = (s["document_id"], s["page"])
        if key not in seen_sources:
            seen_sources.add(key)
            unique_sources.append(s)

    user_id = current_user.id
    primary_file_id = target_ids[0] if target_ids else None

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

    system_prompt = build_rag_system_prompt()
    if len(target_ids) > 1:
        doc_names_str = ", ".join(file_map.values())
        system_prompt += (
            f"\n\nCRITICAL MULTI-DOCUMENT CROSS-MODAL INSTRUCTION:\n"
            f"The user has loaded {len(target_ids)} documents into this workspace: {doc_names_str}.\n"
            "Compare, synthesize, and contrast information across all files. "
            "Always cite the source document name and page number for every key point or metric."
        )

    async def event_generator():
        collected_tokens: list[str] = []
        full_response = ""
        credits_summary: dict = {}
        try:
            async for token in ai_provider.answer_question_stream(
                full_query,
                sanitized_texts,
                model=safe_model,
                system_prompt=system_prompt,
            ):
                collected_tokens.append(token)
                yield f"data: {json.dumps({'token': token})}\n\n"

            full_response = scan_ai_output("".join(collected_tokens))
            credits_summary = await record_ai_process_usage_detached(
                user_id,
                "ask_document_stream",
                request=request,
                guest_state=guest_state,
                document_id=primary_file_id,
                prompt_preview=data.question,
                response_preview=full_response,
            )
            yield f"data: {json.dumps({'done': True, 'sources': unique_sources, 'question': data.question, 'credits': credits_summary})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

        # Persist conversation to MongoDB
        try:
            from app.services.mongo_service import ChatHistoryRepository

            await ChatHistoryRepository.append_message(
                document_id=primary_file_id,
                user_id=user_id,
                role="user",
                content=data.question,
            )
            await ChatHistoryRepository.append_message(
                document_id=primary_file_id,
                user_id=user_id,
                role="assistant",
                content=full_response,
                sources=unique_sources,
            )
        except Exception as e:
            logger.warning(f"MongoDB chat persistence warning: {e}")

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
