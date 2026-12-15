"""
Tests ensuring database startup tolerates managed PostgreSQL hosts without pgvector
and skips redundant ALTER TABLE DDL locks when columns already exist.
"""

from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.mark.asyncio
async def test_create_tables_skips_missing_pgvector_extension_and_redundant_ddl():
    """create_tables skips missing pgvector and avoids ALTER TABLE when columns already exist."""
    import app.database as db

    ext_conn = AsyncMock()
    ext_conn.execute.side_effect = RuntimeError('extension "vector" is not available')

    main_conn = AsyncMock()
    main_conn.execute.return_value = MagicMock()

    existing_user_cols = {
        "dpdp_consent_given",
        "dpdp_consent_version",
        "dpdp_consent_at",
        "analytics_consent",
        "marketing_consent",
        "ai_processing_consent",
        "consent_withdrawn_at",
        "age_confirmed_18_plus",
        "is_minor_account",
        "guardian_name",
        "guardian_email",
        "guardian_consent_verified",
    }
    existing_career_cols = {
        "dpdp_consent_given",
        "dpdp_consent_version",
        "dpdp_consent_at",
        "guardian_name",
        "guardian_email",
    }

    async def fake_run_sync(fn, *args, **kwargs):
        if fn is db._inspect_pg_schema_gaps:
            return (False, existing_user_cols, existing_career_cols)
        return None

    main_conn.run_sync = AsyncMock(side_effect=fake_run_sync)

    calls = 0

    @asynccontextmanager
    async def fake_begin():
        nonlocal calls
        calls += 1
        yield ext_conn if calls == 1 else main_conn

    fake_engine = MagicMock()
    fake_engine.begin = fake_begin

    with (
        patch.object(db.settings, "database_url", "postgresql+asyncpg://user:pass@host:5432/db"),
        patch.object(db, "engine", fake_engine),
    ):
        await db.create_tables()

    assert calls == 2
    assert main_conn.run_sync.await_count == 2
    main_conn.execute.assert_not_called()
