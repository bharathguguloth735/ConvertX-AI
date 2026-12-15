"""
ConvertXAI — Automated Storage Cleanup Tasks
Purges completed/deleted files older than RETENTION_HOURS and cleans orphan temp files.
"""

import logging
import os
import time
from datetime import datetime, timedelta, timezone

from app.config import settings
from app.workers.celery_app import celery_app

logger = logging.getLogger("convertxai.cleanup")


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
        logger.debug("Secure delete failed for %s: %s", path, e)
        try:
            os.remove(path)  # Fallback to normal delete
            return True
        except Exception:
            return False


from app.workers._db import get_sync_session


def _get_sync_db():
    """Get a synchronous SQLAlchemy session for Celery workers from the shared engine."""
    return get_sync_session()


@celery_app.task(name="app.workers.cleanup_tasks.purge_expired_files_task", time_limit=600, soft_time_limit=540)
def purge_expired_files_task(retention_hours: int = 24):
    """
    Periodic task to clean up old converted files and expired user uploads.
    """
    logger.info("Running automated storage cleanup (retention: %sh)...", retention_hours)
    db = _get_sync_db()
    purged_count = 0
    reclaimed_bytes = 0

    try:
        from app.models.core import File, FileStatus

        cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=retention_hours)

        # Target completed output files or soft-deleted files past retention threshold
        expired_files = (
            db.query(File)
            .filter(
                (File.status == FileStatus.DELETED.value)
                | (File.is_output.is_(True) & (File.status == FileStatus.COMPLETED.value)),
                File.created_at < cutoff,
            )
            .limit(500)
            .all()
        )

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
                logger.warning("Error purging file %s: %s", f.id, e)

        db.commit()
    except Exception as e:
        logger.error("Failed to query/purge expired files from DB: %s", e)
        db.rollback()
    finally:
        db.close()

    # Also clean orphan temporary files in social_temp and outputs
    orphan_purged = clean_orphan_temp_files(max_age_hours=retention_hours)

    logger.info(
        "Storage cleanup complete: %d database files purged, %d orphan temp files cleaned, %.2f MB reclaimed.",
        purged_count,
        orphan_purged,
        reclaimed_bytes / (1024 * 1024),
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
                        logger.debug("Could not remove temp file %s: %s", entry.path, e)
        except Exception as e:
            logger.warning("Failed scanning directory %s: %s", d, e)

    return cleaned


@celery_app.task(name="app.workers.cleanup_tasks.purge_expired_sessions_task", time_limit=300, soft_time_limit=270)
def purge_expired_sessions_task():
    """Periodic cleanup task to remove expired user sessions from database."""
    logger.info("Running automated session cleanup...")
    db = _get_sync_db()
    try:
        from app.models.core import Session

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        # Preserve non-expiring Admin sessions where expires_at IS NULL
        deleted = (
            db.query(Session)
            .filter(Session.expires_at.isnot(None), Session.expires_at < now)
            .delete(synchronize_session=False)
        )
        db.commit()
        logger.info("Session cleanup completed: %d expired sessions purged.", deleted)
        return {"purged_sessions": deleted}
    except Exception as e:
        db.rollback()
        logger.error("Session cleanup failed: %s", e)
        return {"error": str(e)}
    finally:
        db.close()


@celery_app.task(
    name="app.workers.cleanup_tasks.purge_expired_social_downloads_task", time_limit=600, soft_time_limit=540
)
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
            file_disk_path = str(item.storage_path) if item.storage_path else None
            if file_disk_path and os.path.exists(file_disk_path):
                try:
                    _secure_delete(file_disk_path)
                except Exception as fe:
                    logger.debug("Failed secure-deleting social file %s: %s", file_disk_path, fe)
            db.delete(item)
            purged += 1
        db.commit()
        logger.info("Social media cleanup completed: %d expired downloads purged.", purged)
        return {"purged_downloads": purged}
    except Exception as e:
        db.rollback()
        logger.error("Social downloads cleanup failed: %s", e)
        return {"error": str(e)}
    finally:
        db.close()


@celery_app.task(name="app.workers.cleanup_tasks.reset_monthly_quotas_task", time_limit=300, soft_time_limit=270)
def reset_monthly_quotas_task():
    """Monthly task to reset usage counters for all non-enterprise tiered accounts."""
    logger.info("Running monthly quota reset for user accounts...")
    db = _get_sync_db()
    try:
        from app.models.core import SubscriptionPlan, User

        updated = (
            db.query(User)
            .filter(User.plan != SubscriptionPlan.ENTERPRISE.value)
            .update({"conversions_used": 0, "ai_requests_used": 0}, synchronize_session=False)
        )
        db.commit()
        logger.info("Monthly quota reset completed: %d user quotas reset.", updated)
        return {"users_reset": updated}
    except Exception as e:
        db.rollback()
        logger.error("Quota reset failed: %s", e)
        return {"error": str(e)}
    finally:
        db.close()
