"""
ConvertXAI — Shared Synchronous DB Session for Celery Workers

Problem: Each Celery task previously called `create_engine()` on every invocation,
creating a new SQLAlchemy engine (and connection pool) per task. Under high
throughput this leaks connections and wastes resources.

Fix: Module-level engine singleton. SQLAlchemy engines are thread-safe and
designed to be shared. Workers use NullPool so each session gets a fresh
connection from the OS pool (no persistent pool needed in subprocess workers).
"""

import logging

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

logger = logging.getLogger("convertxai.workers.db")

# NullPool: each .connect() opens a real connection and closes it on session.close().
# This is the correct pool strategy for Celery workers that fork (avoids sharing
# sockets across fork boundaries).
try:
    from sqlalchemy.pool import NullPool

    _engine = create_engine(
        settings.sync_database_url,
        poolclass=NullPool,
        echo=False,
    )
    _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_engine)
    logger.debug("Worker DB engine initialised (NullPool): %s", settings.sync_database_url)
except Exception as _e:
    logger.warning("Worker DB engine init failed — sessions will fallback: %s", _e)
    _engine = None
    _SessionLocal = None


def get_sync_session() -> Session:
    """
    Return a synchronous SQLAlchemy Session for use in Celery workers.

    Uses the shared module-level engine (NullPool). Callers must call
    session.close() when finished — use in a try/finally block.
    """
    if _SessionLocal is None:
        # Cold fallback: create a one-shot session if module init failed
        from sqlalchemy import create_engine as _ce
        from sqlalchemy.pool import NullPool as _NP

        engine = _ce(settings.sync_database_url, poolclass=_NP)
        return sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    return _SessionLocal()
