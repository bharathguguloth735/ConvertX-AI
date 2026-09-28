"""
DocuFlow AI — MongoDB Repositories (Option A: Hybrid Architecture)

Provides repository classes for:
- AI Chat History (Conversations, messages, and citations)
- Document RAG Chunks (Embeddings, page references, and text segments)
- Invoice Extractions (Flexible vendor schemas, line items, and validations)
- OCR Results (Page-level text, confidence, and layout metrics)
"""
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from app.database_mongo import get_mongo_db

logger = logging.getLogger("docuflow.services.mongo")


class ChatHistoryRepository:
    """Manages conversational memory for AI document Q&A."""

    @staticmethod
    async def get_conversation(document_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            doc = await db["ai_conversations"].find_one(
                {"document_id": document_id, "user_id": user_id},
                {"_id": 0}
            )
            return doc
        except Exception as e:
            logger.warning(f"MongoDB error in get_conversation: {e}")
            return None

    @staticmethod
    async def append_message(
        document_id: str,
        user_id: str,
        role: str,
        content: str,
        sources: Optional[List[Dict[str, Any]]] = None,
        document_title: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None

        message_obj = {
            "id": str(uuid.uuid4()),
            "role": role,
            "content": content,
            "sources": sources or [],
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        now = datetime.now(timezone.utc).isoformat()
        try:
            update_data: Dict[str, Any] = {
                "$push": {"messages": message_obj},
                "$set": {"updated_at": now},
                "$setOnInsert": {
                    "document_id": document_id,
                    "user_id": user_id,
                    "created_at": now,
                }
            }
            if document_title:
                update_data["$set"]["document_title"] = document_title

            await db["ai_conversations"].update_one(
                {"document_id": document_id, "user_id": user_id},
                update_data,
                upsert=True
            )
            return message_obj
        except Exception as e:
            logger.warning(f"MongoDB error in append_message: {e}")
            return None

    @staticmethod
    async def clear_conversation(document_id: str, user_id: str) -> bool:
        db = get_mongo_db()
        if db is None:
            return False
        try:
            res = await db["ai_conversations"].delete_one({"document_id": document_id, "user_id": user_id})
            return res.deleted_count > 0
        except Exception as e:
            logger.warning(f"MongoDB error in clear_conversation: {e}")
            return False

    @staticmethod
    async def list_user_conversations(user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return []
        try:
            cursor = db["ai_conversations"].find(
                {"user_id": user_id},
                {"_id": 0, "document_id": 1, "document_title": 1, "updated_at": 1, "created_at": 1, "message_count": {"$size": "$messages"}}
            ).sort("updated_at", -1).limit(limit)
            return await cursor.to_list(length=limit)
        except Exception as e:
            logger.warning(f"MongoDB error in list_user_conversations: {e}")
            return []


class DocumentChunkRepository:
    """Manages RAG document chunks and vector embeddings in MongoDB."""

    @staticmethod
    async def save_chunks(file_id: str, chunks: List[Dict[str, Any]]) -> int:
        db = get_mongo_db()
        if db is None or not chunks:
            return 0
        try:
            # Drop old chunks for this file_id if re-indexing
            await db["document_chunks"].delete_many({"file_id": file_id})

            docs = []
            now = datetime.now(timezone.utc).isoformat()
            for c in chunks:
                docs.append({
                    "id": c.get("id", str(uuid.uuid4())),
                    "file_id": file_id,
                    "chunk_index": c.get("chunk_index", 0),
                    "content": c.get("content", ""),
                    "page_number": c.get("page_number"),
                    "embedding": c.get("embedding", []),
                    "created_at": now,
                })

            result = await db["document_chunks"].insert_many(docs)
            return len(result.inserted_ids)
        except Exception as e:
            logger.warning(f"MongoDB error in save_chunks: {e}")
            return 0

    @staticmethod
    async def get_chunks(file_id: str) -> List[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return []
        try:
            cursor = db["document_chunks"].find(
                {"file_id": file_id},
                {"_id": 0}
            ).sort("chunk_index", 1)
            return await cursor.to_list(length=2000)
        except Exception as e:
            logger.warning(f"MongoDB error in get_chunks: {e}")
            return []

    @staticmethod
    async def delete_chunks(file_id: str) -> int:
        db = get_mongo_db()
        if db is None:
            return 0
        try:
            res = await db["document_chunks"].delete_many({"file_id": file_id})
            return res.deleted_count
        except Exception as e:
            logger.warning(f"MongoDB error in delete_chunks: {e}")
            return 0


class InvoiceRepository:
    """Manages rich, semi-structured invoice extraction records."""

    @staticmethod
    async def save_invoice(
        file_id: str,
        user_id: str,
        extracted: Dict[str, Any],
        validation: Optional[Dict[str, Any]] = None,
        sql_invoice_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            now = datetime.now(timezone.utc).isoformat()
            invoice_doc = {
                "id": str(uuid.uuid4()),
                "sql_invoice_id": sql_invoice_id,
                "file_id": file_id,
                "user_id": user_id,
                "extracted": extracted,
                "validation": validation or {},
                "created_at": now,
            }
            await db["invoices"].insert_one(invoice_doc)
            invoice_doc.pop("_id", None)
            return invoice_doc
        except Exception as e:
            logger.warning(f"MongoDB error in save_invoice: {e}")
            return None

    @staticmethod
    async def get_invoice_by_file_id(file_id: str) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            return await db["invoices"].find_one({"file_id": file_id}, {"_id": 0})
        except Exception as e:
            logger.warning(f"MongoDB error in get_invoice_by_file_id: {e}")
            return None


class OCRRepository:
    """Manages high-fidelity OCR documents with page-level metrics."""

    @staticmethod
    async def save_ocr_result(
        file_id: str,
        user_id: str,
        text: str,
        confidence: int,
        language: str,
        pages: Optional[List[Dict[str, Any]]] = None,
        sql_ocr_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            now = datetime.now(timezone.utc).isoformat()
            doc = {
                "id": str(uuid.uuid4()),
                "sql_ocr_id": sql_ocr_id,
                "file_id": file_id,
                "user_id": user_id,
                "text": text,
                "confidence": confidence,
                "language": language,
                "pages": pages or [],
                "page_count": len(pages) if pages else 1,
                "word_count": len(text.split()) if text else 0,
                "created_at": now,
            }
            await db["ocr_results"].insert_one(doc)
            doc.pop("_id", None)
            return doc
        except Exception as e:
            logger.warning(f"MongoDB error in save_ocr_result: {e}")
            return None

    @staticmethod
    async def get_ocr_result(file_id: str) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            return await db["ocr_results"].find_one({"file_id": file_id}, {"_id": 0})
        except Exception as e:
            logger.warning(f"MongoDB error in get_ocr_result: {e}")
            return None


class StudentVerificationRepository:
    """Manages student verification records with PII protection ('Student Safe')."""

    @staticmethod
    async def save_verification(
        verification_id: str,
        user_id: str,
        institution_name: str,
        student_name: str,
        roll_number: str,
        valid_until: str,
        file_path: Optional[str] = None,
        status: str = "pending_payment",
    ) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            now = datetime.now(timezone.utc).isoformat()
            doc = {
                "id": verification_id,
                "user_id": user_id,
                "institution_name": institution_name,
                "student_name": student_name,
                "roll_number": roll_number,
                "valid_until": valid_until,
                "file_path": file_path,
                "status": status,  # pending_payment | activated | rejected
                "created_at": now,
                "updated_at": now,
            }
            await db["student_verifications"].update_one(
                {"id": verification_id},
                {"$set": doc},
                upsert=True
            )
            doc.pop("_id", None)
            return doc
        except Exception as e:
            logger.warning(f"MongoDB error in save_verification: {e}")
            return None

    @staticmethod
    async def get_verification(verification_id: str) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            return await db["student_verifications"].find_one({"id": verification_id}, {"_id": 0})
        except Exception as e:
            logger.warning(f"MongoDB error in get_verification: {e}")
            return None

    @staticmethod
    async def get_user_verification(user_id: str) -> Optional[Dict[str, Any]]:
        db = get_mongo_db()
        if db is None:
            return None
        try:
            return await db["student_verifications"].find_one(
                {"user_id": user_id},
                {"_id": 0}
            )
        except Exception as e:
            logger.warning(f"MongoDB error in get_user_verification: {e}")
            return None

    @staticmethod
    async def activate_verification(verification_id: str, payment_id: str) -> bool:
        db = get_mongo_db()
        if db is None:
            return False
        try:
            now = datetime.now(timezone.utc).isoformat()
            res = await db["student_verifications"].update_one(
                {"id": verification_id},
                {
                    "$set": {
                        "status": "activated",
                        "payment_id": payment_id,
                        "activated_at": now,
                        "updated_at": now,
                    }
                }
            )
            return res.modified_count > 0 or res.matched_count > 0
        except Exception as e:
            logger.warning(f"MongoDB error in activate_verification: {e}")
            return False

