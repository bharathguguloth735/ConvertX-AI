"""
ConvertXAI — Application Lifecycle Manager
Encapsulates startup and shutdown lifecycle hooks, background tasks, and health checks.
Decouples lifespan complexity from app/main.py.
"""

import asyncio
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Dict

from fastapi import FastAPI

from app.config import settings
from app.core.logging import get_logger
from app.database import create_tables, seed_initial_data
from app.services.social.social_service import social_service

logger = get_logger("convertxai.lifecycle")


async def _warmup_ai_provider(provider: Any) -> None:
    """Pre-warm AI provider to initialize client sessions and connection pools."""
    try:
        if hasattr(provider, "embed"):
            await provider.embed("warmup")
        logger.info("ai_provider_warmed_up")
    except Exception as e:
        logger.debug("ai_provider_warmup_notice", error=str(e))


async def startup_tasks(app: FastAPI) -> Dict[str, Any]:
    """Execute all startup verifications, table creation, and dispatch background workers."""
    logger.info("lifecycle_startup_initiated", app=settings.app_name, version=settings.app_version)
    state: Dict[str, Any] = {}

    # 1. Ensure storage directories exist
    os.makedirs(settings.storage_local_path, exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "outputs"), exist_ok=True)
    os.makedirs(os.path.join(settings.storage_local_path, "social_temp"), exist_ok=True)

    # 2. Clean up expired temporary social files from prior sessions
    try:
        social_service.cleanup_expired_files()
    except Exception as e:
        logger.warning("social_temp_cleanup_warning", error=str(e))

    # 3. Create database tables and seed baseline data
    await create_tables()
    logger.info("database_tables_verified")
    await seed_initial_data()
    logger.info("initial_seed_completed")

    # 4. S3 storage health check
    if settings.storage_provider == "s3":
        try:
            from app.services.storage.storage_service import storage

            healthy = await storage.health_check() if hasattr(storage, "health_check") else True
            if not healthy:
                logger.error(
                    "s3_misconfigured",
                    detail="S3 storage health check failed. Check AWS credentials.",
                )
            else:
                logger.info("s3_health_check_passed")
        except Exception as e:
            logger.error("s3_health_check_failed", error=str(e))

    # 5. Initialize MongoDB Atlas indexes and ORM tool-file hooks (Hybrid NoSQL option)
    if settings.mongodb_url:
        try:
            from app.database_mongo import init_mongo_indexes
            from app.services.tool_file_mongo import register_mongo_file_hooks

            register_mongo_file_hooks()
            asyncio.create_task(init_mongo_indexes())
            logger.info("mongodb_indexes_dispatched")
        except (ImportError, Exception) as e:
            logger.warning("mongodb_init_skipped", error=str(e))

    # 5b. Verify Redis connectivity (fail-fast in production)
    try:
        from app.security.rate_limiter import _get_redis_client

        redis_client = await _get_redis_client()
        if redis_client:
            logger.info("redis_connection_verified")
        else:
            if settings.is_production:
                logger.error("redis_connection_failed_production")
                raise RuntimeError(
                    "Redis is strictly required in production for distributed rate limiting, "
                    "JWT blacklisting, and session revocation. Please verify REDIS_URL."
                )
            else:
                logger.warning("redis_unavailable_using_memory_fallback")
    except Exception as e:
        if settings.is_production:
            raise
        logger.warning("redis_check_warning", error=str(e))

    # 6. Configuration & AI Services Validation
    if settings.ai_provider == "mock":
        logger.warning(
            "ai_provider_mock_active",
            detail="⚠️ AI Provider is set to MOCK mode — all AI operations will return dummy responses. Set AI_PROVIDER and AI_API_KEY in .env to activate real AI.",
        )
    if not settings.ai_api_key and not settings.groq_api_key:
        logger.warning(
            "ai_credentials_missing",
            mode="mock",
            hint="Set AI_API_KEY or GROQ_API_KEY in .env for live models",
        )
    else:
        logger.info("ai_credentials_verified")
        # Pre-warm the AI provider connection so the first real request
        # doesn't block while TCP + TLS handshake initialises.
        try:
            from app.services.ai.ai_provider import ai_provider

            asyncio.create_task(_warmup_ai_provider(ai_provider))
        except Exception as _e:
            logger.debug("ai_warmup_skipped", error=str(_e))

    if not settings.smtp_user or not settings.smtp_password:
        logger.info("smtp_credentials_missing", mode="local")
    else:
        logger.info("smtp_credentials_configured")

    # 7. Start live visitor activity background task
    stats_task = None
    try:
        from app.api.stats import tracker

        stats_task = asyncio.create_task(tracker.start_background_activity())
        logger.info("stats_engine_started")
    except Exception as e:
        logger.debug("stats_tracker_notice", error=str(e))
    state["stats_task"] = stats_task

    # 8. Start unified 2-hour automated cleanup (local nested tool temp files + MongoDB GridFS TTL pruner)
    def _cleanup_local_expired_files(now_ts: float, max_age_seconds: int) -> int:
        base_dir = os.path.abspath(settings.storage_local_path)
        if not os.path.exists(base_dir):
            return 0
        persistent_roots = {"avatars", "student_ids"}
        cleaned_local = 0
        for root, _dirs, files in os.walk(base_dir, topdown=False):
            rel = os.path.relpath(root, base_dir).replace("\\", "/")
            top_folder = rel.split("/")[0] if rel != "." else ""
            if top_folder in persistent_roots:
                continue
            for fname in files:
                fpath = os.path.join(root, fname)
                try:
                    if (now_ts - os.path.getmtime(fpath)) > max_age_seconds:
                        os.remove(fpath)
                        cleaned_local += 1
                except Exception:
                    pass
            if root != base_dir:
                try:
                    if not os.listdir(root):
                        os.rmdir(root)
                except Exception:
                    pass
        return cleaned_local

    async def _storage_cleanup_loop():
        interval = max(30, int(getattr(settings, "mongo_cleanup_interval_seconds", 300)))
        first_delay = 15
        while True:
            try:
                await asyncio.sleep(first_delay)
                first_delay = interval
                max_age_seconds = max(60, int(getattr(settings, "mongo_file_ttl_seconds", 7200)))
                now_ts = time.time()

                cleaned = await asyncio.to_thread(_cleanup_local_expired_files, now_ts, max_age_seconds)
                if cleaned > 0:
                    logger.info("local_storage_cleanup_completed", pruned_count=cleaned)

                if settings.mongodb_url:
                    from app.services.tool_file_mongo import ToolFileRepository

                    mongo_stats = await ToolFileRepository.prune_expired_files(max_age_seconds=max_age_seconds)
                    if mongo_stats.get("expired_docs_deleted", 0) > 0 or mongo_stats.get("orphans_deleted", 0) > 0:
                        logger.info("mongodb_2h_cleanup_completed", **mongo_stats)
            except asyncio.CancelledError:
                break
            except Exception as loop_err:
                logger.warning("storage_cleanup_error", error=str(loop_err))

    storage_cleanup_task = asyncio.create_task(_storage_cleanup_loop())
    logger.info("storage_cleanup_task_started")
    state["storage_cleanup_task"] = storage_cleanup_task

    # 9. Register domain subscribers and start CloudEvents Redis Pub/Sub listener
    try:
        from app.core.event_bus import event_bus
        from app.services.event_subscribers import register_default_event_subscribers

        register_default_event_subscribers(event_bus)
        await event_bus.start()
        state["event_bus"] = event_bus
        logger.info("event_bus_started")
    except Exception as e:
        logger.warning("event_bus_startup_warning", error=str(e))

    return state


async def shutdown_tasks(app: FastAPI, state: Dict[str, Any]) -> None:
    """Gracefully cancel background workers and close active connections."""
    logger.info("application_shutdown_started")
    bus = state.get("event_bus")
    if bus:
        try:
            await bus.stop()
        except Exception:
            pass

    stats_task = state.get("stats_task")
    if stats_task:
        stats_task.cancel()

    storage_cleanup_task = state.get("storage_cleanup_task")
    if storage_cleanup_task:
        storage_cleanup_task.cancel()

    if settings.mongodb_url:
        try:
            from app.services.tool_file_mongo import flush_pending_mongo_syncs

            await flush_pending_mongo_syncs()
            from app.database_mongo import close_mongo_connection

            await close_mongo_connection()
        except (ImportError, Exception):
            pass
    logger.info("application_shutdown_complete")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Clean, decoupled lifespan context manager for FastAPI."""
    state = await startup_tasks(app)
    try:
        yield
    finally:
        await shutdown_tasks(app, state)
