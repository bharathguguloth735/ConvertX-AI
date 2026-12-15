#!/usr/bin/env bash
# ConvertXAI — Database Backup & Restore Automation Wrapper
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
COMMAND="${1:-backup}"

mkdir -p "$BACKUP_DIR"

case "$COMMAND" in
  backup)
    echo "📦 Running Automated PostgreSQL Database Backup..."
    python3 scripts/db_backup.py backup --dir "$BACKUP_DIR"
    echo "🔄 Applying GFS Rotation (Keeping 7 daily)..."
    python3 scripts/db_backup.py rotate --dir "$BACKUP_DIR" --keep-daily 7
    ;;
  restore)
    TARGET_FILE="${2:-}"
    if [ -z "$TARGET_FILE" ]; then
      echo "❌ Error: Please specify the backup archive to restore."
      echo "Usage: ./scripts/backup_restore.sh restore <path_to_backup.sql.gz>"
      exit 1
    fi
    echo "🔄 Restoring Database from $TARGET_FILE..."
    python3 scripts/db_backup.py restore --file "$TARGET_FILE"
    ;;
  list)
    python3 scripts/db_backup.py list --dir "$BACKUP_DIR"
    ;;
  *)
    echo "Usage: $0 {backup|restore <file>|list}"
    exit 1
    ;;
esac
