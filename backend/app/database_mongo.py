"""
DocuFlow AI — MongoDB Client & Database Manager (Option A: Hybrid Architecture)

Manages async connections to MongoDB Atlas via Motor.
Provides fallback mechanisms so the application remains fully functional
even if MongoDB is temporarily unavailable or in local offline mode.
"""
import asyncio
import logging
from typing import Optional

try:
    from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
except ImportError:
    AsyncIOMotorClient = None
    AsyncIOMotorDatabase = None

from app.config import settings

logger = logging.getLogger("docuflow.mongodb")

_client = None
_client_loop = None


def get_mongo_client():
    """Returns the Motor client instance for the current running loop, or None if unconfigured."""
    global _client, _client_loop
    if not settings.mongodb_url or AsyncIOMotorClient is None:
        return None

    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    # If client is None or event loop changed/closed, create fresh client attached to current loop
    if _client is None or _client_loop != current_loop or (_client_loop and _client_loop.is_closed()):
        try:
            _client = AsyncIOMotorClient(
                settings.mongodb_url,
                serverSelectionTimeoutMS=5000,
                connectTimeoutMS=5000,
                socketTimeoutMS=5000,
                maxPoolSize=50,
                minPoolSize=5,
            )
            _client_loop = current_loop
        except Exception as e:
            logger.warning(f"Failed to initialize MongoDB client: {e}")
            return None
    return _client


def get_mongo_db() -> Optional[AsyncIOMotorDatabase]:
    """Returns the active Motor Database instance, or None if unavailable."""
    client = get_mongo_client()
    if client is None:
        return None
    return client[settings.mongodb_db_name]


async def check_mongo_health() -> dict:
    """
    Pings MongoDB Atlas to verify connection health and latency.
    """
    client = get_mongo_client()
    if not client:
        return {"status": "disabled", "connected": False, "reason": "No MONGODB_URL configured"}

    try:
        import time
        start = time.perf_counter()
        await client.admin.command("ping")
        latency_ms = round((time.perf_counter() - start) * 1000, 2)
        return {
            "status": "healthy",
            "connected": True,
            "latency_ms": latency_ms,
            "database": settings.mongodb_db_name,
        }
    except Exception as e:
        logger.warning(f"MongoDB health ping failed: {e}")
        return {
            "status": "unreachable",
            "connected": False,
            "error": str(e),
        }


async def init_mongo_indexes():
    """
    Initializes necessary MongoDB indexes for high-throughput queries:
    - ai_conversations: (document_id, user_id)
    - document_chunks: (file_id, chunk_index)
    - invoices: (file_id, user_id)
    - ocr_results: (file_id, user_id)
    """
    db = get_mongo_db()
    if db is None:
        return

    try:
        # Check connectivity first with timeout
        await db.command("ping")

        # 1. AI Conversations index
        await db["ai_conversations"].create_index([("document_id", 1), ("user_id", 1)])
        await db["ai_conversations"].create_index([("updated_at", -1)])

        # 2. Document Chunks index
        await db["document_chunks"].create_index([("file_id", 1), ("chunk_index", 1)])

        # 3. Invoices index
        await db["invoices"].create_index([("file_id", 1)])
        await db["invoices"].create_index([("user_id", 1)])

        # 4. OCR Results index
        await db["ocr_results"].create_index([("file_id", 1)])
        await db["ocr_results"].create_index([("user_id", 1)])

        logger.info("MongoDB Atlas indexes initialized successfully for hybrid collections.")
    except Exception as e:
        logger.warning(f"Failed to ensure MongoDB indexes: {e}")


async def close_mongo_connection():
    """Closes the active Motor client connection pool."""
    global _client, _db
    if _client:
        _client.close()
        _client = None
        _db = None
        logger.info("MongoDB client connections closed.")
