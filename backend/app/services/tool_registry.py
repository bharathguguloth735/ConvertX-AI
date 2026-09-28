"""
DocuFlow AI — Dynamic Tool Registry & Management Service
Persists tool configuration (enabled/disabled, min_plan, maintenance_mode) in JSON storage.
"""
import os
import json
import logging
from typing import Dict, Any, List
from app.config import settings

logger = logging.getLogger("docuflow.tool_registry")

REGISTRY_FILE = os.path.join(settings.storage_local_path, "tool_registry.json")

# Default registry covering all DocuFlow AI tools
DEFAULT_TOOLS = [
    {"id": "pdf-merge", "name": "PDF Merge", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-split", "name": "PDF Split", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-compress", "name": "PDF Compress", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-convert", "name": "PDF Converter (DOCX/TXT/HTML)", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-protect", "name": "Protect PDF Encryption", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-unlock", "name": "Unlock PDF Password", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-sign", "name": "Digital Signature Studio", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "pdf-redact", "name": "Smart PII Redaction", "category": "pdf", "enabled": True, "min_plan": "pro", "maintenance_mode": False},
    {"id": "batch-converter", "name": "Batch Converter (ZIP)", "category": "pdf", "enabled": True, "min_plan": "pro", "maintenance_mode": False},
    {"id": "ocr-extract", "name": "OCR Text Recognition", "category": "ocr", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "image-convert", "name": "Image Format Converter", "category": "image", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "image-crop", "name": "Image Cropper", "category": "image", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "image-resize", "name": "Image Resizer", "category": "image", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "image-compress", "name": "Image Compressor", "category": "image", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "audio-cutter", "name": "MP3 Audio Cutter", "category": "audio", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "audio-convert", "name": "Audio Converter", "category": "audio", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "audio-compress", "name": "Audio Compressor", "category": "audio", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "audio-merge", "name": "Audio Merger", "category": "audio", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "video-cutter", "name": "Video Trimmer", "category": "video", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "video-extract-audio", "name": "Video to MP3 Extractor", "category": "video", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "video-compress", "name": "Video Compressor", "category": "video", "enabled": True, "min_plan": "pro", "maintenance_mode": False},
    {"id": "video-merge", "name": "Video Merger", "category": "video", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "video-convert", "name": "Video Format Converter", "category": "video", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "ai-summarize", "name": "AI Document Summarizer", "category": "ai", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "ai-ask-document", "name": "Chat with Document (RAG)", "category": "ai", "enabled": True, "min_plan": "pro", "maintenance_mode": False},
    {"id": "ai-invoice", "name": "AI Invoice Analyzer", "category": "ai", "enabled": True, "min_plan": "pro", "maintenance_mode": False},
    {"id": "ai-resume", "name": "AI Resume Parser", "category": "ai", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "ai-translate", "name": "AI Document Translator", "category": "ai", "enabled": True, "min_plan": "free", "maintenance_mode": False},
    {"id": "social-downloader", "name": "Social Media Downloader", "category": "social", "enabled": True, "min_plan": "free", "maintenance_mode": False},
]


class ToolRegistryService:
    def __init__(self):
        self._tools: Dict[str, Dict[str, Any]] = {}
        self._load()

    def _load(self):
        try:
            if os.path.exists(REGISTRY_FILE):
                with open(REGISTRY_FILE, "r", encoding="utf-8") as f:
                    saved = json.load(f)
                    if isinstance(saved, dict):
                        self._tools = saved
                        return
        except Exception as e:
            logger.warning(f"Could not load tool registry file: {e}")

        # Initialize defaults
        self._tools = {t["id"]: t for t in DEFAULT_TOOLS}
        self._save()

    def _save(self):
        try:
            os.makedirs(os.path.dirname(REGISTRY_FILE), exist_ok=True)
            with open(REGISTRY_FILE, "w", encoding="utf-8") as f:
                json.dump(self._tools, f, indent=2)
        except Exception as e:
            logger.warning(f"Could not save tool registry file: {e}")

    def get_all_tools(self) -> List[Dict[str, Any]]:
        return list(self._tools.values())

    def update_tool(self, tool_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        if tool_id not in self._tools:
            # Create on the fly if new
            self._tools[tool_id] = {
                "id": tool_id,
                "name": tool_id.replace("-", " ").title(),
                "category": "other",
                "enabled": True,
                "min_plan": "free",
                "maintenance_mode": False,
            }

        tool = self._tools[tool_id]
        for k in ["enabled", "min_plan", "maintenance_mode"]:
            if k in updates and updates[k] is not None:
                tool[k] = updates[k]

        self._save()
        return tool


tool_registry = ToolRegistryService()
