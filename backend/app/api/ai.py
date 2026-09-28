"""
DocuFlow AI — AI Tools API (Composite Barrel Router)
Aggregates modular routers:
- ai_summarize: text/file summarization, SSE streaming, document classification, invoice & resume extraction
- ai_translate: multilingual text and file translation
- ai_rag: document indexing, hybrid retrieval, streaming Q&A, and MongoDB conversation history
"""
from fastapi import APIRouter, Depends
from app.security.rate_limiter import ai_rate_limiter
from app.api.ai_summarize import router as ai_summarize_router
from app.api.ai_translate import router as ai_translate_router
from app.api.ai_rag import router as ai_rag_router
from app.api.ai_common import (
    SummarizeRequest,
    AskDocumentRequest,
    TranslateRequest,
    _extract_text_from_bytes,
    _format_document_title_and_bullets,
    _chunk_text,
    _build_document_chunks,
    retrieve_top_chunks,
)

router = APIRouter(prefix="/api/ai", tags=["AI Tools"], dependencies=[Depends(ai_rate_limiter)])

# Mount modular sub-routers
router.include_router(ai_summarize_router)
router.include_router(ai_translate_router)
router.include_router(ai_rag_router)

__all__ = [
    "router",
    "SummarizeRequest",
    "AskDocumentRequest",
    "TranslateRequest",
    "_extract_text_from_bytes",
    "_format_document_title_and_bullets",
    "_chunk_text",
    "_build_document_chunks",
    "retrieve_top_chunks",
]
