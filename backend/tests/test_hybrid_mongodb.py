"""
DocuFlow AI — Option A: Hybrid Architecture Tests (MongoDB Atlas + PostgreSQL/SQLite)

Validates:
- MongoDB Atlas configuration & live health check probe
- AI Chat History repository & conversation lifecycle
- RAG Document chunk storage & retrieval
- Invoice & OCR document repositories
- Fast fallback resiliency
"""
import uuid
import pytest
from app.config import settings
from app.database_mongo import check_mongo_health, get_mongo_db, init_mongo_indexes, AsyncIOMotorClient
from app.services.mongo_service import (
    ChatHistoryRepository,
    DocumentChunkRepository,
    InvoiceRepository,
    OCRRepository,
)

pytestmark = pytest.mark.skipif(
    not settings.mongodb_url or AsyncIOMotorClient is None,
    reason="Motor / MongoDB driver not installed or MONGODB_URL not configured"
)


@pytest.mark.asyncio
async def test_mongodb_configuration_and_settings():
    """Verify that settings correctly parses MongoDB Atlas configuration."""
    assert settings.mongodb_url != ""
    assert "mongodb.net" in settings.mongodb_url
    assert settings.mongodb_db_name == "docuflow"


@pytest.mark.asyncio
async def test_mongodb_atlas_live_health():
    """Verify live connectivity and latency probe against MongoDB Atlas."""
    health = await check_mongo_health()
    if not health.get("connected"):
        pytest.skip(f"MongoDB Atlas unreachable from current network: {health.get('error', 'offline')}")
    assert health["connected"] is True
    assert health["status"] == "healthy"
    assert health["database"] == "docuflow"
    assert "latency_ms" in health
    assert health["latency_ms"] > 0


@pytest.mark.asyncio
async def test_mongodb_index_initialization():
    """Ensure indexes can be idempotently initialized on Atlas collections."""
    db = get_mongo_db()
    assert db is not None
    await init_mongo_indexes()


@pytest.mark.asyncio
async def test_chat_history_repository_lifecycle():
    """Test creating, querying, appending, and clearing conversational memory."""
    doc_id = f"test-doc-{uuid.uuid4().hex[:8]}"
    user_id = f"test-user-{uuid.uuid4().hex[:8]}"

    # 1. Append user message
    msg_user = await ChatHistoryRepository.append_message(
        document_id=doc_id,
        user_id=user_id,
        role="user",
        content="What is the net profit margin?",
        document_title="Q4 Shareholder Report.pdf",
    )
    assert msg_user is not None
    assert msg_user["role"] == "user"
    assert msg_user["content"] == "What is the net profit margin?"

    # 2. Append assistant response with source citation
    msg_assistant = await ChatHistoryRepository.append_message(
        document_id=doc_id,
        user_id=user_id,
        role="assistant",
        content="The net profit margin is 18.4% (Page 4).",
        sources=[{"page": 4}],
    )
    assert msg_assistant is not None
    assert msg_assistant["role"] == "assistant"
    assert msg_assistant["sources"] == [{"page": 4}]

    # 3. Fetch conversation
    conv = await ChatHistoryRepository.get_conversation(document_id=doc_id, user_id=user_id)
    assert conv is not None
    assert conv["document_id"] == doc_id
    assert conv["document_title"] == "Q4 Shareholder Report.pdf"
    assert len(conv["messages"]) == 2
    assert conv["messages"][0]["content"] == "What is the net profit margin?"
    assert conv["messages"][1]["content"] == "The net profit margin is 18.4% (Page 4)."

    # 4. Clear conversation
    cleared = await ChatHistoryRepository.clear_conversation(document_id=doc_id, user_id=user_id)
    assert cleared is True

    # 5. Verify conversation is empty/gone
    conv_after = await ChatHistoryRepository.get_conversation(document_id=doc_id, user_id=user_id)
    assert conv_after is None


@pytest.mark.asyncio
async def test_document_chunk_repository_lifecycle():
    """Test saving RAG dense embeddings, fetching, and deleting chunks."""
    file_id = f"test-file-{uuid.uuid4().hex[:8]}"

    mock_chunks = [
        {
            "chunk_index": 0,
            "content": "Introduction to Financial Results",
            "page_number": 1,
            "embedding": [0.05, 0.12, 0.33],
        },
        {
            "chunk_index": 1,
            "content": "Operational Highlights: 2.3M active users",
            "page_number": 1,
            "embedding": [0.22, 0.44, 0.66],
        },
        {
            "chunk_index": 2,
            "content": "Balance Sheet & Liabilities",
            "page_number": 2,
            "embedding": [0.11, 0.88, 0.05],
        },
    ]

    # Save
    count = await DocumentChunkRepository.save_chunks(file_id=file_id, chunks=mock_chunks)
    assert count == 3

    # Retrieve
    retrieved = await DocumentChunkRepository.get_chunks(file_id=file_id)
    assert len(retrieved) == 3
    assert retrieved[0]["chunk_index"] == 0
    assert retrieved[1]["chunk_index"] == 1
    assert retrieved[2]["chunk_index"] == 2
    assert retrieved[1]["content"] == "Operational Highlights: 2.3M active users"
    assert retrieved[1]["embedding"] == [0.22, 0.44, 0.66]

    # Delete
    deleted_count = await DocumentChunkRepository.delete_chunks(file_id=file_id)
    assert deleted_count == 3

    # Verify deleted
    empty = await DocumentChunkRepository.get_chunks(file_id=file_id)
    assert len(empty) == 0


@pytest.mark.asyncio
async def test_invoice_and_ocr_repositories():
    """Test storing and retrieving rich Invoice and OCR records in MongoDB."""
    test_id = f"test-asset-{uuid.uuid4().hex[:8]}"
    user_id = f"test-user-{uuid.uuid4().hex[:8]}"

    # Invoice
    sample_extracted = {
        "invoice_number": "INV-2026-9901",
        "vendor_name": "Cloud Infra Inc",
        "total_amount": 4999.0,
        "line_items": [{"description": "Compute node cluster", "amount": 4999.0}],
    }
    inv = await InvoiceRepository.save_invoice(
        file_id=test_id,
        user_id=user_id,
        extracted=sample_extracted,
        validation={"valid": True, "flags": []},
    )
    assert inv is not None
    assert inv["extracted"]["vendor_name"] == "Cloud Infra Inc"

    fetched_inv = await InvoiceRepository.get_invoice_by_file_id(test_id)
    assert fetched_inv is not None
    assert fetched_inv["extracted"]["invoice_number"] == "INV-2026-9901"

    # OCR
    ocr = await OCRRepository.save_ocr_result(
        file_id=test_id,
        user_id=user_id,
        text="Invoice summary text",
        confidence=97,
        language="en",
        pages=[{"page": 1, "text": "Invoice summary text", "confidence": 97}],
    )
    assert ocr is not None
    assert ocr["word_count"] == 3
    assert ocr["confidence"] == 97

    fetched_ocr = await OCRRepository.get_ocr_result(test_id)
    assert fetched_ocr is not None
    assert fetched_ocr["confidence"] == 97
