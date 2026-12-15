"""
ConvertXAI — OpenAPI Schema Exporter
Extracts and serializes the complete FastAPI OpenAPI 3.1 schema to a standalone JSON file.
Ensures developers and external consumers can inspect and generate API clients offline.
"""
import json
import sys
from pathlib import Path

# Set app_env to development so OpenAPI schema generation is enabled during export
import os
os.environ["APP_ENV"] = "development"
os.environ["AI_API_KEY"] = "mock-key-for-schema-export"

backend_dir = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(backend_dir))

try:
    from app.main import app
    schema = app.openapi()
    docs_dir = Path(__file__).resolve().parent.parent / "docs"
    docs_dir.mkdir(parents=True, exist_ok=True)
    output_path = docs_dir / "openapi.json"
    output_path.write_text(json.dumps(schema, indent=2), encoding="utf-8")
    print(f"Successfully exported OpenAPI schema to {output_path} ({output_path.stat().st_size} bytes, {len(schema.get('paths', {}))} endpoints)")
except Exception as e:
    print(f"Error exporting OpenAPI schema: {e}", file=sys.stderr)
    sys.exit(1)
