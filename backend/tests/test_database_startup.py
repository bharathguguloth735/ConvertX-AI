"""
Tests ensuring database startup tolerates managed PostgreSQL hosts without pgvector.
"""

from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.mark.asyncio
async def test_create_tables_skips_missing_pgvector_extension():
    """create_tables must not fail when PostgreSQL rejects CREATE EXTENSION vector."""
    import app.database as db

    ext_conn = AsyncMock()
    ext_conn.execute.side_effect = RuntimeError('extension "vector" is not available')

    main_conn = AsyncMock()
    main_conn.execute.return_value = MagicMock()
    main_conn.run_sync = AsyncMock()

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
    main_conn.run_sync.assert_awaited_once()
