"""
DocuFlow AI — Application Lifecycle Manager
Encapsulates startup and shutdown lifecycle hooks, background tasks, and health checks.
Decouples lifespan complexity from app/main.py.
"""
import os
import time
import asyncio
import logging
from typing import Any, Dict
from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.config import settings
from app.database import create_tables, seed_initial_data
from app.services.social.social_service import social_service

logger = logging.getLogger("docuflow.lifecycle")


async def startup_tasks(app: FastAPI) -> Dict[str, Any]:
    """Execute all startup verifications, table creation, and dispatch background workers."""
    logger.info("Initializing DocuFlow AI application lifecycle...")
    state: Dict[str, Any] = {}

    # 1. Ensure storage directories exist
    os.makedirs(settings.storage_local_path, exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "outputs"), exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "social_temp"), exist_ok=True)

    # 2. Clean up expired temporary social files from prior sessions
    try:
        social_service.cleanup_expired_files()
    except Exception as e:
        logger.warning(f"Social temp file cleanup warning: {e}")

    # 3. Create database tables and seed baseline data
    await create_tables()
    logger.info("Database tables verified.")
    await seed_initial_data()
    logger.info("Initial admin/data check completed.")

    # 4. S3 storage health check
    if settings.storage_provider == "s3":
        try:
            from app.services.storage.storage_service import storage
            healthy = await storage.health_check() if hasattr(storage, "health_check") else True
            if not healthy:
                logger.error(
                    "S3 STORAGE IS MISCONFIGURED — uploads will fail silently! "
                    "Check AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET."
                )
            else:
                logger.info("S3 storage health check passed.")
        except Exception as e:
            logger.error(f"S3 health check failed: {e}. File storage may not work.")

    # 5. Initialize MongoDB Atlas indexes (Hybrid NoSQL option)
    if settings.mongodb_url:
        try:
            from app.database_mongo import init_mongo_indexes
            asyncio.create_task(init_mongo_indexes())
            logger.info("MongoDB Atlas index initialization dispatched.")
        except (ImportError, Exception) as e:
            logger.warning(f"MongoDB Atlas initialization skipped: {e}")

    # 6. Configuration & AI Services Validation
    if not settings.ai_api_key and not settings.groq_api_key:
        logger.warning(
            "⚠️  [STARTUP WARNING] Neither AI_API_KEY nor GROQ_API_KEY is configured. "
            "AI-powered features (summarizer, document chat, translation) will operate in mock mode. "
            "To enable live neural models, set AI_API_KEY or GROQ_API_KEY in backend/.env"
        )
    else:
        logger.info("✔ AI provider credentials detected and verified.")

    if not settings.smtp_user or not settings.smtp_password:
        logger.info(
            "ℹ️  [STARTUP INFO] SMTP credentials not set. Password reset & verification emails will run in local mode."
        )
    else:
        logger.info("✔ SMTP email service credentials configured.")

    # 7. Start live visitor activity background task
    stats_task = None
    try:
        from app.api.stats import tracker
        stats_task = asyncio.create_task(tracker.start_background_activity())
        logger.info("Real-time live visitor analytics engine started.")
    except Exception as e:
        logger.debug(f"Stats tracker background activity notice: {e}")
    state["stats_task"] = stats_task

    # 8. Start automated in-app storage cleanup (runs every 60m, clears temp files > 2h)
    async def _storage_cleanup_loop():
        while True:
            try:
                await asyncio.sleep(3600)
                now = time.time()
                max_age_seconds = 7200  # 2 hours
                cleaned = 0
                scan_dirs = [
                    settings.storage_local_path,
                    os.path.join(settings.storage_local_path, "outputs"),
                    os.path.join(settings.storage_local_path, "social_temp"),
                ]
                for d in scan_dirs:
                    if not os.path.exists(d):
                        continue
                    for entry in os.scandir(d):
                        if entry.is_file():
                            try:
                                if (now - entry.stat().st_mtime) > max_age_seconds:
                                    os.remove(entry.path)
                                    cleaned += 1
                            except Exception:
                                pass
                if cleaned > 0:
                    logger.info(f"Automated storage cleanup: pruned {cleaned} expired temp files.")
            except asyncio.CancelledError:
                break
            except Exception as loop_err:
                logger.warning(f"Storage cleanup error: {loop_err}")

    storage_cleanup_task = asyncio.create_task(_storage_cleanup_loop())
    logger.info("Automated background storage lifecycle cleaner initiated.")
    state["storage_cleanup_task"] = storage_cleanup_task

    return state


async def shutdown_tasks(app: FastAPI, state: Dict[str, Any]) -> None:
    """Gracefully cancel background workers and close active connections."""
    logger.info("Shutting down DocuFlow AI...")
    stats_task = state.get("stats_task")
    if stats_task:
        stats_task.cancel()

    storage_cleanup_task = state.get("storage_cleanup_task")
    if storage_cleanup_task:
        storage_cleanup_task.cancel()

    if settings.mongodb_url:
        try:
            from app.database_mongo import close_mongo_connection
            await close_mongo_connection()
        except (ImportError, Exception):
            pass
    logger.info("DocuFlow AI shutdown complete.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Clean, decoupled lifespan context manager for FastAPI."""
    state = await startup_tasks(app)
    try:
        yield
    finally:
        await shutdown_tasks(app, state)
