#!/usr/bin/env python3
"""
ConvertXAI — Database Backup Script (#9 from 19 essentials)

Performs automated, timestamped backups of the SQLite / PostgreSQL database.
Designed to run as a cron job or scheduled task.

Usage:
    python scripts/backup_db.py                # Backup using settings from .env
    python scripts/backup_db.py --output ./my_backups  # Custom output directory
    python scripts/backup_db.py --prune 7      # Keep only last 7 days of backups

Schedule (Linux/macOS cron — daily at 2 AM):
    0 2 * * * /path/to/venv/bin/python /path/to/scripts/backup_db.py --prune 30

Schedule (Windows Task Scheduler):
    Action: python C:\\path\\to\\scripts\\backup_db.py --prune 30
"""

from __future__ import annotations

import argparse
import gzip
import logging
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

# ── Bootstrap path so we can import app.config ───────────────────────────────
_REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_REPO_ROOT / "backend"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
logger = logging.getLogger("convertxai.backup")


def _timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


# ─── SQLite Backup ────────────────────────────────────────────────────────────
def backup_sqlite(db_path: Path, output_dir: Path) -> Path:
    """
    Hot-backup a SQLite database using the built-in `sqlite3` online backup API.
    Safe to run while the DB is in active use — does NOT require exclusive lock.
    """
    import sqlite3  # stdlib

    output_dir.mkdir(parents=True, exist_ok=True)
    backup_file = output_dir / f"convertxai_sqlite_{_timestamp()}.db"
    gz_file = Path(str(backup_file) + ".gz")

    logger.info(f"Starting SQLite backup: {db_path} → {backup_file}")

    # Open source connection (read-only prevents accidental writes during backup)
    src_con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    dst_con = sqlite3.connect(backup_file)
    try:
        src_con.backup(dst_con, pages=100)  # stream in 100-page chunks
    finally:
        dst_con.close()
        src_con.close()

    # Compress the backup
    with open(backup_file, "rb") as f_in, gzip.open(gz_file, "wb", compresslevel=6) as f_out:
        shutil.copyfileobj(f_in, f_out)
    backup_file.unlink()  # remove uncompressed copy

    size_kb = gz_file.stat().st_size // 1024
    logger.info(f"SQLite backup complete: {gz_file.name} ({size_kb} KB)")
    return gz_file


# ─── PostgreSQL Backup ────────────────────────────────────────────────────────
def backup_postgres(db_url: str, output_dir: Path) -> Path:
    """
    Dump a PostgreSQL database using `pg_dump --format=custom`.
    Requires `pg_dump` in PATH.
    """
    from urllib.parse import urlparse

    output_dir.mkdir(parents=True, exist_ok=True)
    backup_file = output_dir / f"convertxai_postgres_{_timestamp()}.pgdump"

    parsed = urlparse(db_url)
    env = os.environ.copy()
    if parsed.password:
        env["PGPASSWORD"] = parsed.password

    cmd = [
        "pg_dump",
        "--format=custom",
        f"--host={parsed.hostname or 'localhost'}",
        f"--port={parsed.port or 5432}",
        f"--username={parsed.username or 'postgres'}",
        f"--dbname={parsed.path.lstrip('/')}",
        f"--file={backup_file}",
        "--no-password",
        "--compress=6",
    ]

    logger.info(f"Starting PostgreSQL backup → {backup_file.name}")
    result = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if result.returncode != 0:
        logger.error(f"pg_dump failed: {result.stderr.strip()}")
        raise RuntimeError(f"pg_dump exited with code {result.returncode}")

    size_kb = backup_file.stat().st_size // 1024
    logger.info(f"PostgreSQL backup complete: {backup_file.name} ({size_kb} KB)")
    return backup_file


# ─── Prune old backups ────────────────────────────────────────────────────────
def prune_old_backups(output_dir: Path, keep_days: int) -> None:
    """Remove backup files older than `keep_days` days."""
    if keep_days <= 0:
        return
    cutoff = datetime.now(timezone.utc).timestamp() - (keep_days * 86400)
    removed = 0
    for f in output_dir.glob("convertxai_*"):
        if f.stat().st_mtime < cutoff:
            f.unlink()
            logger.info(f"Pruned old backup: {f.name}")
            removed += 1
    if removed:
        logger.info(f"Pruned {removed} old backup(s) (older than {keep_days} days)")


# ─── Entrypoint ───────────────────────────────────────────────────────────────
def main() -> None:
    parser = argparse.ArgumentParser(description="ConvertXAI database backup tool")
    parser.add_argument("--output", default="./backups", help="Directory to store backups")
    parser.add_argument("--prune", type=int, default=30, help="Remove backups older than N days (0 to disable)")
    args = parser.parse_args()

    output_dir = Path(args.output).resolve()

    try:
        from app.config import settings  # noqa: F401

        db_url: str = settings.database_url
    except Exception:
        # Fallback if the app isn't installed in the current environment
        db_url = os.environ.get("DATABASE_URL", "sqlite:///./convertxai.db")
        logger.warning("Could not load app.config — using DATABASE_URL env var")

    logger.info(f"Database URL driver: {db_url.split(':')[0]}")
    logger.info(f"Output directory: {output_dir}")

    if db_url.startswith("sqlite"):
        # Extract the file path from sqlite[+aiosqlite]:///./path
        raw_path = db_url.split("///")[-1].lstrip("./")
        db_path = Path(raw_path).resolve()
        if not db_path.exists():
            # Try relative to repo root
            db_path = (_REPO_ROOT / "backend" / raw_path).resolve()
        if not db_path.exists():
            logger.error(f"SQLite database not found at {db_path}")
            sys.exit(1)
        backup_sqlite(db_path, output_dir)

    elif "postgres" in db_url or "postgresql" in db_url:
        backup_postgres(db_url, output_dir)

    else:
        logger.error(f"Unsupported database driver in URL: {db_url}")
        sys.exit(2)

    prune_old_backups(output_dir, args.prune)
    logger.info("Backup finished successfully.")


if __name__ == "__main__":
    main()
