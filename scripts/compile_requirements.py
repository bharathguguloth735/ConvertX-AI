#!/usr/bin/env python3
"""
ConvertXAI — pip-tools Compilation Helper Script
Compiles requirements.in -> requirements.txt and requirements-dev.in -> requirements-dev.txt.

Usage:
    python scripts/compile_requirements.py [--upgrade]
"""
import sys
import subprocess
from pathlib import Path

def main():
    repo_root = Path(__file__).resolve().parent.parent
    backend_dir = repo_root / "backend"
    upgrade_flag = ["--upgrade"] if "--upgrade" in sys.argv else []

    python_bin = sys.executable

    print("[pip-tools] Compiling production requirements.in -> requirements.txt...")
    cmd_prod = [
        python_bin, "-m", "piptools", "compile",
        *upgrade_flag,
        "--output-file", str(backend_dir / "requirements.txt"),
        str(backend_dir / "requirements.in"),
    ]
    res_prod = subprocess.run(cmd_prod, cwd=backend_dir)
    if res_prod.returncode != 0:
        print("[pip-tools] FAILED to compile requirements.in", file=sys.stderr)
        sys.exit(res_prod.returncode)

    print("[pip-tools] Compiling development requirements-dev.in -> requirements-dev.txt...")
    cmd_dev = [
        python_bin, "-m", "piptools", "compile",
        *upgrade_flag,
        "--output-file", str(backend_dir / "requirements-dev.txt"),
        str(backend_dir / "requirements-dev.in"),
    ]
    res_dev = subprocess.run(cmd_dev, cwd=backend_dir)
    if res_dev.returncode != 0:
        print("[pip-tools] FAILED to compile requirements-dev.in", file=sys.stderr)
        sys.exit(res_dev.returncode)

    print("[pip-tools] Compilation complete! Lockfiles up to date.")

if __name__ == "__main__":
    main()
