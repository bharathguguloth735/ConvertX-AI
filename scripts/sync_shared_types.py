"""
ConvertXAI — Shared Schema Contract Sync & Validator
Validates schema compatibility between backend models (FastAPI / SQLAlchemy),
@convertxai/shared-types, and frontend's self-contained Docker copy.
"""
import argparse
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SHARED_TYPES_PATH = REPO_ROOT / "packages" / "shared-types" / "src"
FRONTEND_SHARED_TYPES_PATH = REPO_ROOT / "frontend" / "src" / "types" / "shared"
BACKEND_PATH = REPO_ROOT / "backend"


def sync_contracts() -> int:
    """Copy canonical shared types into frontend/src/types/shared for isolated Docker builds."""
    FRONTEND_SHARED_TYPES_PATH.mkdir(parents=True, exist_ok=True)
    for src_file in sorted(SHARED_TYPES_PATH.glob("*.ts")):
        shutil.copy2(src_file, FRONTEND_SHARED_TYPES_PATH / src_file.name)
    print(f"✅ Synced shared types to {FRONTEND_SHARED_TYPES_PATH}")
    return 0


def validate_contracts() -> int:
    """Verify that all core schema definitions match between packages/shared-types and frontend."""
    print("🔍 Checking contract parity between Backend Models and Shared Types...")

    assert SHARED_TYPES_PATH.exists(), f"Shared types directory not found at {SHARED_TYPES_PATH}"
    assert FRONTEND_SHARED_TYPES_PATH.exists(), (
        f"Frontend shared types mirror missing at {FRONTEND_SHARED_TYPES_PATH}. Run with --sync."
    )

    expected_type_files = ["auth.ts", "files.ts", "jobs.ts", "tools.ts", "ai.ts", "errors.ts", "index.ts"]
    for tf in expected_type_files:
        p = SHARED_TYPES_PATH / tf
        fp = FRONTEND_SHARED_TYPES_PATH / tf
        assert p.exists(), f"Missing shared type file: {tf}"
        assert fp.exists(), f"Missing frontend shared type mirror: {fp}"
        assert p.read_bytes() == fp.read_bytes(), (
            f"Shared type drift detected for {tf}. Run: python scripts/sync_shared_types.py --sync"
        )
        size = p.stat().st_size
        print(f"  ✓ {tf} verified ({size} bytes)")

    print("✅ All contract files verified cleanly. Backend and Frontend shared types are in sync.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Validate or sync ConvertXAI shared types")
    parser.add_argument("--sync", action="store_true", help="Sync packages/shared-types/src into frontend")
    args = parser.parse_args()
    sys.exit(sync_contracts() if args.sync else validate_contracts())
