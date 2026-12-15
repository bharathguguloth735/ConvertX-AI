#!/usr/bin/env bash
# =============================================================================
# ConvertXAI — Local SBOM & Dependency Vulnerability Audit Script
# Generates dependency vulnerability & bill-of-materials reports for both
# Python (pip-audit JSON) and Node.js (npm audit --json + optional CycloneDX).
# =============================================================================
set -euo pipefail

OUT_DIR="${1:-./sbom-reports}"
mkdir -p "$OUT_DIR"

echo "Generating Python dependency audit (pip-audit)..."
if command -v pip-audit >/dev/null 2>&1; then
  pip-audit --requirement backend/requirements.txt --format json --output "$OUT_DIR/pip-audit.json" || true
  pip-audit --requirement backend/requirements.txt --format cyclonedx-json --output "$OUT_DIR/sbom-backend.cdx.json" || true
else
  echo "Warning: pip-audit not installed. Install with: pip install pip-audit"
fi

echo "Generating Frontend npm audit report (npm audit --json)..."
(cd frontend && npm audit --json > "../$OUT_DIR/npm-audit.json" || true)

echo "SBOM & audit artifacts written to $OUT_DIR"
