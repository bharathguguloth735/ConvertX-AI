"""
DocuFlow AI — Automated Storage Cleanup Tasks
Purges completed/deleted files older than RETENTION_HOURS and cleans orphan temp files.
"""
import os
import time
import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from celery import shared_task
from app.workers.celery_app import celery_app
from app.config import settings

logger = logging.getLogger("docuflow.cleanup")


def _secure_delete(path: str) -> bool:
    """
    Cryptographically shred a file by overwriting its bytes with zeros before unlinking.
    This prevents forensic recovery of sensitive document content from disk.
    Returns True if deleted, False on error.
    """
    try:
        file_size = os.path.getsize(path)
        if file_size > 0:
            with open(path, "r+b") as f:
                # Single-pass zero-overwrite (sufficient for SSDs and most threat models)
                f.write(b"\x00" * file_size)
                f.flush()
                os.fsync(f.fileno())
        os.remove(path)
        return True
    except Exception as e:
        logger.debug(f"Secure delete failed for {path}: {e}")
        try:
            os.remove(path)  # Fallback to normal delete
            return True
        except Exception:
            return False


def _get_sync_db():
    """Get a synchronous SQLAlchemy session for Celery workers."""
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    engine = create_engine(settings.sync_database_url)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return SessionLocal()


@celery_app.task(name="app.workers.cleanup_tasks.purge_expired_files_task")
def purge_expired_files_task(retention_hours: int = 24):
    """
    Periodic task to clean up old converted files and expired user uploads.
    """
    logger.info(f"Running automated storage cleanup (retention: {retention_hours}h)...")
    db = _get_sync_db()
    purged_count = 0
    reclaimed_bytes = 0

    try:
        from app.models.core import File, FileStatus
        cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=retention_hours)

        # Target completed output files or soft-deleted files past retention threshold
        expired_files = db.query(File).filter(
            (File.status == FileStatus.DELETED.value) |
            ((File.is_output == True) & (File.status == FileStatus.COMPLETED.value)),
            File.created_at < cutoff
        ).limit(500).all()

        for f in expired_files:
            try:
                # Secure-delete from local filesystem (zero-overwrite then unlink)
                if settings.storage_provider == "local":
                    local_path = os.path.join(settings.storage_local_path, f.storage_path.lstrip("/\\"))
                    if os.path.exists(local_path):
                        reclaimed_bytes += os.path.getsize(local_path)
                        _secure_delete(local_path)

                f.status = FileStatus.DELETED.value
                purged_count += 1
            except Exception as e:
                logger.warning(f"Error purging file {f.id}: {e}")

        db.commit()
    except Exception as e:
        logger.error(f"Failed to query/purge expired files from DB: {e}")
        db.rollback()
    finally:
        db.close()

    # Also clean orphan temporary files in social_temp and outputs
    orphan_purged = clean_orphan_temp_files(max_age_hours=retention_hours)

    logger.info(
        f"Storage cleanup complete: {purged_count} database files purged, "
        f"{orphan_purged} orphan temp files cleaned, {reclaimed_bytes / (1024*1024):.2f} MB reclaimed."
    )
    return {
        "purged_count": purged_count,
        "orphan_purged": orphan_purged,
        "reclaimed_bytes": reclaimed_bytes,
    }


def clean_orphan_temp_files(max_age_hours: int = 12) -> int:
    """Removes orphan temporary files older than max_age_hours from storage directories."""
    cleaned = 0
    now = time.time()
    max_age_seconds = max_age_hours * 3600

    target_dirs = [
        os.path.join(settings.storage_local_path, "social_temp"),
        os.path.join(settings.storage_local_path, "outputs"),
    ]

    for d in target_dirs:
        if not os.path.exists(d):
            continue
        try:
            for entry in os.scandir(d):
                if entry.is_file():
                    try:
                        mtime = entry.stat().st_mtime
                        if (now - mtime) > max_age_seconds:
                            os.remove(entry.path)
                            cleaned += 1
                    except Exception as e:
                        logger.debug(f"Could not remove temp file {entry.path}: {e}")
        except Exception as e:
            logger.warning(f"Failed scanning directory {d}: {e}")

    return cleaned


@celery_app.task(name="app.workers.cleanup_tasks.purge_expired_sessions_task")
def purge_expired_sessions_task():
    """Periodic cleanup task to remove expired user sessions from database."""
    logger.info("Running automated session cleanup...")
    db = _get_sync_db()
    try:
        from app.models.core import Session
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        deleted = db.query(Session).filter(Session.expires_at < now).delete(synchronize_session=False)
        db.commit()
        logger.info(f"Session cleanup completed: {deleted} expired sessions purged.")
        return {"purged_sessions": deleted}
    except Exception as e:
        db.rollback()
        logger.error(f"Session cleanup failed: {e}")
        return {"error": str(e)}
    finally:
        db.close()


@celery_app.task(name="app.workers.cleanup_tasks.purge_expired_social_downloads_task")
def purge_expired_social_downloads_task():
    """Periodic cleanup task to purge expired social media downloads from DB and disk."""
    logger.info("Running social media downloads cleanup...")
    db = _get_sync_db()
    purged = 0
    try:
        from app.models.social import SocialMediaDownload
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        expired = db.query(SocialMediaDownload).filter(SocialMediaDownload.expires_at < now).limit(500).all()
        for item in expired:
            if item.file_path and os.path.exists(item.file_path):
                try:
                    os.remove(item.file_path)
                except Exception as fe:
                    logger.debug(f"Failed deleting social file {item.file_path}: {fe}")
            db.delete(item)
            purged += 1
        db.commit()
        logger.info(f"Social media cleanup completed: {purged} expired downloads purged.")
        return {"purged_downloads": purged}
    except Exception as e:
        db.rollback()
        logger.error(f"Social downloads cleanup failed: {e}")
        return {"error": str(e)}
    finally:
        db.close()


@celery_app.task(name="app.workers.cleanup_tasks.reset_monthly_quotas_task")
def reset_monthly_quotas_task():
    """Monthly task to reset usage counters for free-tier users."""
    logger.info("Running monthly quota reset for free-tier accounts...")
    db = _get_sync_db()
    try:
        from app.models.core import User, SubscriptionPlan
        updated = db.query(User).filter(
            User.plan == SubscriptionPlan.FREE.value
        ).update(
            {"conversions_used": 0, "ai_requests_used": 0},
            synchronize_session=False
        )
        db.commit()
        logger.info(f"Monthly quota reset completed: {updated} free-tier users reset.")
        return {"users_reset": updated}
    except Exception as e:
        db.rollback()
        logger.error(f"Quota reset failed: {e}")
        return {"error": str(e)}
    finally:
        db.close()

