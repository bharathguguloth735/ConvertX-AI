"""
ConvertXAI — Database Configuration
SQLAlchemy async engine + session factory.
"""

import os
from typing import Any, AsyncGenerator

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.config import settings
from app.core.logging import get_logger

logger = get_logger("convertxai.database")

_is_testing_env = (
    "PYTEST_CURRENT_TEST" in os.environ
    or bool(getattr(settings, "testing", False))
    or getattr(settings, "app_env", "development") == "testing"
)

# Engine kwargs
engine_kwargs: dict[str, Any] = {"echo": False}
if "sqlite" not in settings.database_url:
    if _is_testing_env:
        # Pytest function-scoped loops and TestClient portals must not share asyncpg pool sockets
        engine_kwargs["poolclass"] = NullPool
    else:
        engine_kwargs.update(
            {
                "pool_pre_ping": True,
                "pool_size": getattr(settings, "db_pool_size", 10),
                "max_overflow": getattr(settings, "db_max_overflow", 20),
            }
        )
else:
    if getattr(settings, "app_env", "development") == "production":
        logger.warning(
            "⚠️ [SCALE WARNING] Running SQLite in production environment is not recommended for high concurrency. "
            "Set DATABASE_URL to PostgreSQL (postgresql+asyncpg://...) to unlock pool sizing and prevent database locks."
        )
    engine_kwargs.update(
        {
            "connect_args": {
                "timeout": 60.0,
                "check_same_thread": False,
            }
        }
    )

# Async engine
engine = create_async_engine(settings.database_url, **engine_kwargs)

# Query optimization & monitoring (Slow query logging & N+1 detection)
from app.core.query_optimizer import setup_query_monitoring

setup_query_monitoring(engine.sync_engine)


@event.listens_for(engine.sync_engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    if "sqlite" in settings.database_url:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=60000")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.close()


# Session factory
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


class Base(DeclarativeBase):
    """Base class for all ORM models."""

    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency: yields an async database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


def ensure_sqlite_schema_guard(sync_conn) -> None:
    """Idempotently add missing columns/migrations for existing SQLite databases."""
    from sqlalchemy import text

    if "sqlite" not in settings.database_url:
        return
    try:
        res_sess = sync_conn.execute(text("PRAGMA table_info(sessions)"))
        cols_sess = res_sess.fetchall()
        expires_col = next((row for row in cols_sess if row[1] == "expires_at"), None)
        if expires_col and int(expires_col[3] or 0) == 1:
            sync_conn.execute(text("PRAGMA foreign_keys=OFF"))
            sync_conn.execute(text("ALTER TABLE sessions RENAME TO _sessions_legacy"))
            sync_conn.execute(
                text(
                    "CREATE TABLE sessions ("
                    "id VARCHAR(36) NOT NULL PRIMARY KEY, "
                    "user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE, "
                    "refresh_token TEXT NOT NULL, "
                    "ip_address VARCHAR(50), "
                    "user_agent TEXT, "
                    "created_at DATETIME NOT NULL, "
                    "expires_at DATETIME)"
                )
            )
            sync_conn.execute(
                text(
                    "INSERT INTO sessions (id, user_id, refresh_token, ip_address, user_agent, created_at, expires_at) "
                    "SELECT id, user_id, refresh_token, ip_address, user_agent, created_at, expires_at FROM _sessions_legacy"
                )
            )
            sync_conn.execute(text("DROP TABLE _sessions_legacy"))
            sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sessions_id ON sessions (id)"))
            sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_sessions_refresh_token ON sessions (refresh_token)"))
            sync_conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_sessions_user_expires ON sessions (user_id, expires_at)")
            )
            sync_conn.execute(text("PRAGMA foreign_keys=ON"))

        res = sync_conn.execute(text("PRAGMA table_info(files)"))
        cols = [r[1] for r in res.fetchall()]
        if cols and "file_hash" not in cols:
            sync_conn.execute(text("ALTER TABLE files ADD COLUMN file_hash VARCHAR(64)"))
            sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_files_user_hash ON files (user_id, file_hash)"))
            sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_files_file_hash ON files (file_hash)"))
        if cols and "organization_id" not in cols:
            sync_conn.execute(text("ALTER TABLE files ADD COLUMN organization_id VARCHAR(36)"))
            sync_conn.execute(text("CREATE INDEX IF NOT EXISTS ix_files_org_id ON files (organization_id)"))

        res_pt = sync_conn.execute(text("PRAGMA table_info(payment_transactions)"))
        cols_pt = [r[1] for r in res_pt.fetchall()]
        if cols_pt and "idempotency_key" not in cols_pt:
            sync_conn.execute(text("ALTER TABLE payment_transactions ADD COLUMN idempotency_key VARCHAR(255)"))
            sync_conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ix_payment_idempotency ON payment_transactions (idempotency_key)"
                )
            )

        res_emp = sync_conn.execute(text("PRAGMA table_info(company_employees)"))
        cols_emp = [r[1] for r in res_emp.fetchall()]
        if cols_emp:
            employee_migrations = {
                "id_document_filename": "VARCHAR(255)",
                "id_document_path": "TEXT",
                "id_document_mime_type": "VARCHAR(100)",
                "id_document_size": "INTEGER NOT NULL DEFAULT 0",
                "verification_status": "VARCHAR(50) NOT NULL DEFAULT 'unverified'",
                "ai_confidence_score": "FLOAT NOT NULL DEFAULT 0.0",
                "extracted_text": "TEXT",
                "detected_keywords": "TEXT",
                "rejection_reason": "TEXT",
                "reviewed_by": "VARCHAR(120)",
                "validated_at": "DATETIME",
                "valid_until": "VARCHAR(20)",
            }
            for col_name, col_def in employee_migrations.items():
                if col_name not in cols_emp:
                    sync_conn.execute(text(f"ALTER TABLE company_employees ADD COLUMN {col_name} {col_def}"))

        res_users = sync_conn.execute(text("PRAGMA table_info(users)"))
        cols_users = [r[1] for r in res_users.fetchall()]
        if cols_users:
            dpdp_user_migrations = {
                "dpdp_consent_given": "BOOLEAN NOT NULL DEFAULT 0",
                "dpdp_consent_version": "VARCHAR(50)",
                "dpdp_consent_at": "DATETIME",
                "analytics_consent": "BOOLEAN NOT NULL DEFAULT 0",
                "marketing_consent": "BOOLEAN NOT NULL DEFAULT 0",
                "ai_processing_consent": "BOOLEAN NOT NULL DEFAULT 1",
                "consent_withdrawn_at": "DATETIME",
                "age_confirmed_18_plus": "BOOLEAN NOT NULL DEFAULT 1",
                "is_minor_account": "BOOLEAN NOT NULL DEFAULT 0",
                "guardian_name": "VARCHAR(200)",
                "guardian_email": "VARCHAR(255)",
                "guardian_consent_verified": "BOOLEAN NOT NULL DEFAULT 0",
            }
            for col_name, col_def in dpdp_user_migrations.items():
                if col_name not in cols_users:
                    sync_conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_def}"))

        res_careers = sync_conn.execute(text("PRAGMA table_info(career_applications)"))
        cols_careers = [r[1] for r in res_careers.fetchall()]
        if cols_careers:
            dpdp_career_migrations = {
                "dpdp_consent_given": "BOOLEAN NOT NULL DEFAULT 1",
                "dpdp_consent_version": "VARCHAR(50) NOT NULL DEFAULT '2026-DPA-v1'",
                "dpdp_consent_at": "DATETIME",
                "guardian_name": "VARCHAR(200)",
                "guardian_email": "VARCHAR(255)",
            }
            for col_name, col_def in dpdp_career_migrations.items():
                if col_name not in cols_careers:
                    sync_conn.execute(text(f"ALTER TABLE career_applications ADD COLUMN {col_name} {col_def}"))
    except Exception:
        pass


def _inspect_pg_schema_gaps(sync_conn) -> tuple[bool, set[str], set[str]]:
    """Inspect existing PostgreSQL columns once to skip unnecessary ACCESS EXCLUSIVE ALTER DDL."""
    from sqlalchemy import inspect as sa_inspect

    inspector = sa_inspect(sync_conn)
    table_names = set(inspector.get_table_names())

    alter_sessions_expires = False
    if "sessions" in table_names:
        for col in inspector.get_columns("sessions"):
            if col["name"] == "expires_at" and col.get("nullable") is False:
                alter_sessions_expires = True
                break

    existing_user_cols = {col["name"] for col in inspector.get_columns("users")} if "users" in table_names else set()
    existing_career_cols = (
        {col["name"] for col in inspector.get_columns("career_applications")}
        if "career_applications" in table_names
        else set()
    )
    return alter_sessions_expires, existing_user_cols, existing_career_cols


async def create_tables():
    """Create all database tables (used in startup) and ensure schema compatibility."""
    from sqlalchemy import text

    if "postgresql" in settings.database_url:
        # pgvector is optional; standard managed Postgres instances (e.g., Railway) often lack it
        try:
            async with engine.begin() as ext_conn:
                await ext_conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        except Exception as ext_err:
            logger.warning("pgvector_extension_skipped", error=str(ext_err))

    async with engine.begin() as conn:
        import app.models  # noqa: F401  # Ensure all models are registered

        await conn.run_sync(Base.metadata.create_all)

        if "postgresql" in settings.database_url:
            alter_sessions_expires, existing_user_cols, existing_career_cols = await conn.run_sync(
                _inspect_pg_schema_gaps
            )
            if alter_sessions_expires:
                try:
                    async with conn.begin_nested():
                        await conn.execute(text("ALTER TABLE sessions ALTER COLUMN expires_at DROP NOT NULL"))
                except Exception:
                    pass
            pg_dpdp_user_cols = {
                "dpdp_consent_given": "BOOLEAN NOT NULL DEFAULT FALSE",
                "dpdp_consent_version": "VARCHAR(50)",
                "dpdp_consent_at": "TIMESTAMP",
                "analytics_consent": "BOOLEAN NOT NULL DEFAULT FALSE",
                "marketing_consent": "BOOLEAN NOT NULL DEFAULT FALSE",
                "ai_processing_consent": "BOOLEAN NOT NULL DEFAULT TRUE",
                "consent_withdrawn_at": "TIMESTAMP",
                "age_confirmed_18_plus": "BOOLEAN NOT NULL DEFAULT TRUE",
                "is_minor_account": "BOOLEAN NOT NULL DEFAULT FALSE",
                "guardian_name": "VARCHAR(200)",
                "guardian_email": "VARCHAR(255)",
                "guardian_consent_verified": "BOOLEAN NOT NULL DEFAULT FALSE",
            }
            for col_name, col_def in pg_dpdp_user_cols.items():
                if col_name not in existing_user_cols:
                    try:
                        async with conn.begin_nested():
                            await conn.execute(text(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col_name} {col_def}"))
                    except Exception:
                        pass
            pg_dpdp_career_cols = {
                "dpdp_consent_given": "BOOLEAN NOT NULL DEFAULT TRUE",
                "dpdp_consent_version": "VARCHAR(50) NOT NULL DEFAULT '2026-DPA-v1'",
                "dpdp_consent_at": "TIMESTAMP",
                "guardian_name": "VARCHAR(200)",
                "guardian_email": "VARCHAR(255)",
            }
            for col_name, col_def in pg_dpdp_career_cols.items():
                if col_name not in existing_career_cols:
                    try:
                        async with conn.begin_nested():
                            await conn.execute(
                                text(f"ALTER TABLE career_applications ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
                            )
                    except Exception:
                        pass

        # ──────────────────────────────────────────────────────────────────────
        # SQLite schema guard for column additions (e.g. file_hash & privacy consent columns)
        if "sqlite" in settings.database_url:
            await conn.run_sync(ensure_sqlite_schema_guard)
        # ──────────────────────────────────────────────────────────────────────


async def seed_initial_data():
    """Seed initial data like the configured first admin user."""
    import uuid

    from sqlalchemy import select

    from app.models.core import SubscriptionPlan, User, UserRole
    from app.security.auth import hash_password

    init_logger = get_logger("convertxai.init")

    if not settings.first_admin_email or not settings.first_admin_password:
        return

    admin_email = settings.first_admin_email.strip().lower()
    async with AsyncSessionLocal() as session:
        try:
            result = await session.execute(select(User).where(User.email == admin_email))
            user = result.scalar_one_or_none()
            if not user:
                username = admin_email.split("@")[0]
                # Avoid collision with username if another user has it
                existing_uname = await session.scalar(select(User.id).where(User.username == username))
                if existing_uname:
                    username = f"admin_{uuid.uuid4().hex[:4]}"

                user = User(
                    id=str(uuid.uuid4()),
                    email=admin_email,
                    username=username,
                    hashed_password=hash_password(settings.first_admin_password),
                    full_name="Admin",
                    role=UserRole.ADMIN.value,
                    plan=SubscriptionPlan.ENTERPRISE.value,
                    is_active=True,
                    is_email_verified=True,
                )
                session.add(user)
                init_logger.info("first_admin_user_created", email=admin_email)
            else:
                user.role = UserRole.ADMIN.value
                user.plan = SubscriptionPlan.ENTERPRISE.value
                user.is_active = True
                user.is_email_verified = True
                logger.info(f"Synchronized admin user permissions: {admin_email}")
            await session.commit()
        except Exception as e:
            await session.rollback()
            logger.warning(f"Could not seed admin user: {e}")

        try:
            from app.services.career_service import ensure_seed_career_postings

            await ensure_seed_career_postings(session)
            await session.commit()
        except Exception as e:
            await session.rollback()
            logger.warning(f"Could not seed career postings: {e}")


async def drop_tables():
    """Drop all database tables (used in testing)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
