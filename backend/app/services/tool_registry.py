"""
ConvertXAI — Dynamic Tool Registry & Management Service
Persists tool configuration (enabled/disabled, min_plan, maintenance_mode) in JSON storage.
"""

import json
import logging
import os
from typing import Any, Dict, List, Optional

from app.config import settings

logger = logging.getLogger("convertxai.tool_registry")

REGISTRY_FILE = os.path.join(settings.storage_local_path, "tool_registry.json")

# Legacy or backend tool_type aliases -> canonical frontend/registry tool IDs
TOOL_ID_ALIASES: Dict[str, str] = {
    "ai-ask-document": "ask-document",
    "ai-ask": "ask-document",
    "ask_document": "ask-document",
    "ask_document_bundle": "ask-document",
    "ai-invoice": "invoice-ai",
    "invoice_ai": "invoice-ai",
    "ai-resume": "resume-ai",
    "resume_ai": "resume-ai",
    "social-downloader": "social-media-downloader",
    "social_downloader": "social-media-downloader",
    "batch_convert": "batch-converter",
    "batch": "batch-converter",
    "pdf_compare": "pdf-compare",
    "pdf_to_pdfa": "pdf-to-pdfa",
    "to_pdfa": "pdf-to-pdfa",
    "to_docx": "pdf-to-word",
    "pdf_to_word": "pdf-to-word",
    "to_pptx": "pdf-to-powerpoint",
    "pdf_to_powerpoint": "pdf-to-powerpoint",
    "to_xlsx": "pdf-to-excel",
    "pdf_to_excel": "pdf-to-excel",
    "to_jpg": "pdf-to-jpg",
    "pdf_to_jpg": "pdf-to-jpg",
    "to_md": "pdf-to-md",
    "pdf_to_md": "pdf-to-md",
    "to_txt": "pdf-to-txt",
    "pdf_to_txt": "pdf-to-txt",
    "jpg_to_pdf": "jpg-to-pdf",
    "word_to_pdf": "word-to-pdf",
    "docx_to_pdf": "word-to-pdf",
    "word_to_txt": "word-to-txt",
    "docx_to_txt": "word-to-txt",
    "word_to_md": "word-to-md",
    "docx_to_md": "word-to-md",
    "word_to_html": "word-to-html",
    "docx_to_html": "word-to-html",
    "word_to_jpg": "word-to-jpg",
    "docx_to_jpg": "word-to-jpg",
    "word_to_png": "word-to-png",
    "docx_to_png": "word-to-png",
    "word_to_tiff": "word-to-tiff",
    "docx_to_tiff": "word-to-tiff",
    "word_to_svg": "word-to-svg",
    "docx_to_svg": "word-to-svg",
    "word_to_rtf": "word-to-rtf",
    "docx_to_rtf": "word-to-rtf",
    "word_to_odt": "word-to-odt",
    "docx_to_odt": "word-to-odt",
    "word_to_xml": "word-to-xml",
    "docx_to_xml": "word-to-xml",
    "powerpoint_to_pdf": "powerpoint-to-pdf",
    "pptx_to_pdf": "powerpoint-to-pdf",
    "excel_to_pdf": "excel-to-pdf",
    "xlsx_to_pdf": "excel-to-pdf",
    "html_to_pdf": "html-to-pdf",
    "images_to_pdf": "convert-images-to-pdf",
    "merge": "pdf-merge",
    "split": "pdf-split",
    "extract": "pdf-extract",
    "organize": "pdf-organize",
    "remove_pages": "pdf-remove",
    "add_pages": "pdf-add-pages",
    "protect": "pdf-protect",
    "unlock": "pdf-unlock",
    "sign": "pdf-edit",
    "repair": "pdf-repair",
    "watermark": "pdf-watermark",
    "add_page_numbers": "pdf-add-page-numbers",
    "translate": "ai-translate",
    "exam_photo_signature": "exam-photo-signature",
    "ocr_pdf": "ocr-pdf",
    "video_compress": "video-compress",
    "video_convert": "video-convert",
    "video_cut": "video-cutter",
    "video_merge": "video-merge",
    "video_to_gif": "video-to-gif",
    "video_to_mp3": "video-to-mp3",
    "audio_merge": "audio-merge",
    "audio_convert": "audio-convert",
    "audio_compress": "audio-compress",
    "mp3_cutter": "mp3-cutter",
}


def resolve_tool_id(tool_id: str, category: Optional[str] = None) -> str:
    """Resolve backend tool_type or legacy alias into canonical registry tool ID."""
    if not tool_id:
        return ""
    clean = tool_id.strip().lower()
    cat = (category or "").strip().lower()

    # Category-disambiguated operations shared across PDF/Image/Audio/Video
    if clean in ("compress", "crop", "rotate", "convert", "cut", "merge"):
        if cat in ("pdf", "image", "audio", "video"):
            if clean == "cut" and cat == "audio":
                return "mp3-cutter"
            if clean == "cut" and cat == "video":
                return "video-cutter"
            return f"{cat}-{clean}"

    return TOOL_ID_ALIASES.get(clean, TOOL_ID_ALIASES.get(clean.replace("_", "-"), clean))


# Default registry covering all ConvertXAI platform tools across PDF, Document, Image, Audio, Video, AI, and Social Media
DEFAULT_TOOLS: List[Dict[str, Any]] = [
    # ─── PDF Management & Studio Tools ───
    {
        "id": "pdf-merge",
        "name": "PDF Merge",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-split",
        "name": "PDF Split",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-compress",
        "name": "PDF Compress",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-convert",
        "name": "PDF Converter (DOCX/TXT/HTML)",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-protect",
        "name": "Protect PDF Encryption",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-unlock",
        "name": "Unlock PDF Password",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-organize",
        "name": "Organize PDF Studio",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-compare",
        "name": "Compare PDF Differences",
        "category": "pdf",
        "enabled": True,
        "min_plan": "pro",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-scan",
        "name": "Scan to PDF",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-repair",
        "name": "Repair Damaged PDF",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-remove",
        "name": "Remove PDF Pages",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-extract",
        "name": "Extract PDF Pages",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-rotate",
        "name": "Rotate PDF Pages",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-add-pages",
        "name": "Add Pages to PDF",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-add-page-numbers",
        "name": "Add Page Numbers",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-watermark",
        "name": "Add PDF Watermark",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-crop",
        "name": "Crop PDF Margins",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-edit",
        "name": "Interactive PDF Editor",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-jpg",
        "name": "PDF to High-Res JPG",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-word",
        "name": "PDF to Word (DOCX)",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-powerpoint",
        "name": "PDF to PowerPoint (PPTX)",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-excel",
        "name": "PDF to Excel (XLSX)",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-pdfa",
        "name": "PDF to Archival PDF/A",
        "category": "pdf",
        "enabled": True,
        "min_plan": "pro",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-md",
        "name": "PDF to Markdown",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "pdf-to-txt",
        "name": "PDF to Plain Text",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "jpg-to-pdf",
        "name": "JPG & Images to PDF",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "ocr-pdf",
        "name": "OCR Optical Text Recognition",
        "category": "pdf",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "batch-converter",
        "name": "Parallel Batch Converter (ZIP)",
        "category": "pdf",
        "enabled": True,
        "min_plan": "pro",
        "maintenance_mode": False,
    },
    # ─── Document Conversions ───
    {
        "id": "word-to-pdf",
        "name": "Word to PDF",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-txt",
        "name": "Word to Plain Text",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-md",
        "name": "Word to Markdown",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-html",
        "name": "Word to Web HTML5",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-jpg",
        "name": "Word to JPG Images",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-png",
        "name": "Word to Transparent PNG",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-tiff",
        "name": "Word to Print TIFF",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-svg",
        "name": "Word to Scalable SVG",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-rtf",
        "name": "Word to Rich Text (RTF)",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-odt",
        "name": "Word to OpenDocument (ODT)",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "word-to-xml",
        "name": "Word to Structured XML",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "powerpoint-to-pdf",
        "name": "PowerPoint to PDF",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "excel-to-pdf",
        "name": "Excel to PDF",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "html-to-pdf",
        "name": "HTML Webpage to PDF",
        "category": "document",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    # ─── Image & Exam Tools ───
    {
        "id": "image-convert",
        "name": "Image Format Converter",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "convert-to-jpg",
        "name": "Convert to JPG",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "convert-to-png",
        "name": "Convert to PNG",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "convert-to-webp",
        "name": "Convert to WebP",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "convert-images-to-pdf",
        "name": "Images to PDF",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "image-resize",
        "name": "Image Resizer",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "image-crop",
        "name": "Image Crop Studio",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "image-rotate",
        "name": "Image Rotator",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "image-compress",
        "name": "Image Compressor",
        "category": "image",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "batch-image-converter",
        "name": "Batch Image Converter",
        "category": "image",
        "enabled": True,
        "min_plan": "pro",
        "maintenance_mode": False,
    },
    {
        "id": "exam-photo-signature",
        "name": "Exam Photo & Signature Resizer",
        "category": "image",
        "enabled": True,
        "min_plan": "student",
        "maintenance_mode": False,
    },
    # ─── Audio Tools ───
    {
        "id": "audio-merge",
        "name": "Audio Merger",
        "category": "audio",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "mp3-cutter",
        "name": "MP3 Audio Cutter",
        "category": "audio",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "audio-convert",
        "name": "Audio Format Converter",
        "category": "audio",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "audio-compress",
        "name": "Audio Compressor",
        "category": "audio",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "extract-audio",
        "name": "Video to Audio Extractor",
        "category": "audio",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    # ─── Video Tools ───
    {
        "id": "video-merge",
        "name": "Video Merger",
        "category": "video",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "video-convert",
        "name": "Video Format Converter",
        "category": "video",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "video-cutter",
        "name": "Video Trimmer",
        "category": "video",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "video-compress",
        "name": "Video Compressor",
        "category": "video",
        "enabled": True,
        "min_plan": "pro",
        "maintenance_mode": False,
    },
    {
        "id": "video-to-mp3",
        "name": "Video to MP3 Extractor",
        "category": "video",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "video-to-gif",
        "name": "Video to Animated GIF",
        "category": "video",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    # ─── AI Intelligence Tools (Credit-Point System + 1-Time Guest Trial) ───
    {
        "id": "ask-document",
        "name": "Chat with Document (RAG)",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "invoice-ai",
        "name": "AI Invoice Analyzer",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "resume-ai",
        "name": "AI Resume Parser",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "ai-translate",
        "name": "AI Document Translator",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "ai-classify",
        "name": "AI Document Classifier",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "ai-analyzer",
        "name": "AI Document Studio Analyser",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    {
        "id": "transcribe",
        "name": "Whisper AI Speech-to-Text",
        "category": "ai",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
    # ─── Social Media & Downloader ───
    {
        "id": "social-media-downloader",
        "name": "Social Media Downloader",
        "category": "social",
        "enabled": True,
        "min_plan": "free",
        "maintenance_mode": False,
    },
]


class ToolRegistryService:
    def __init__(self):
        self._tools: Dict[str, Dict[str, Any]] = {}
        self._last_mtime: Optional[float] = None
        self._load()

    def _load(self):
        saved: Dict[str, Any] = {}
        try:
            if os.path.exists(REGISTRY_FILE):
                self._last_mtime = os.path.getmtime(REGISTRY_FILE)
                with open(REGISTRY_FILE, encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, dict):
                        saved = data
        except Exception as e:
            logger.warning(f"Could not load tool registry file: {e}")

        # Merge defaults so all tools are always present, migrating legacy keys to canonical IDs
        self._tools = {str(t["id"]): dict(t) for t in DEFAULT_TOOLS}
        legacy_to_canonical = {
            "ai-ask-document": "ask-document",
            "ai-invoice": "invoice-ai",
            "ai-resume": "resume-ai",
            "social-downloader": "social-media-downloader",
        }
        migrated = False
        for tid, tdata in saved.items():
            if not isinstance(tdata, dict):
                continue
            canonical_tid = legacy_to_canonical.get(tid, tid)
            if canonical_tid != tid:
                migrated = True
            if canonical_tid in self._tools:
                # Preserve canonical entry name/category unless user customized config fields
                merged = dict(self._tools[canonical_tid])
                for k in ("enabled", "min_plan", "maintenance_mode", "maintenance_reason", "maintenance_eta"):
                    if k in tdata and tdata[k] is not None:
                        merged[k] = tdata[k]
                # AI tools use credit-point tracking rather than Pro export gating
                if merged.get("category") == "ai" and merged.get("min_plan") == "pro":
                    merged["min_plan"] = "free"
                    migrated = True
                self._tools[canonical_tid] = merged
            else:
                self._tools[canonical_tid] = dict(tdata, id=canonical_tid)

        # Explicitly remove deprecated legacy tools
        for deprecated_id in ["pdf-sign", "pdf-redact", "pdf-forms"]:
            self._tools.pop(deprecated_id, None)

        if migrated or not os.path.exists(REGISTRY_FILE):
            self._save()

    def _reload_if_changed(self):
        try:
            if os.path.exists(REGISTRY_FILE):
                mtime = os.path.getmtime(REGISTRY_FILE)
                if self._last_mtime is None or mtime != self._last_mtime:
                    self._load()
        except Exception:
            pass

    def _save(self):
        try:
            os.makedirs(os.path.dirname(REGISTRY_FILE), exist_ok=True)
            with open(REGISTRY_FILE, "w", encoding="utf-8") as f:
                json.dump(self._tools, f, indent=2)
            if os.path.exists(REGISTRY_FILE):
                self._last_mtime = os.path.getmtime(REGISTRY_FILE)
        except Exception as e:
            logger.warning(f"Could not save tool registry file: {e}")

    def get_all_tools(self) -> List[Dict[str, Any]]:
        self._reload_if_changed()
        deprecated = {"pdf-sign", "pdf-redact", "pdf-forms"}
        return [t for t in self._tools.values() if t.get("id") not in deprecated]

    def get_tool(self, tool_id: str, category: Optional[str] = None) -> Optional[Dict[str, Any]]:
        self._reload_if_changed()
        canonical_id = resolve_tool_id(tool_id, category=category)
        if canonical_id in self._tools:
            return self._tools[canonical_id]
        if tool_id in self._tools:
            return self._tools[tool_id]
        return None

    def update_tool(self, tool_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        self._reload_if_changed()
        canonical_id = resolve_tool_id(tool_id)
        target_id = canonical_id if canonical_id in self._tools else tool_id

        if target_id not in self._tools:
            # Create on the fly if new
            self._tools[target_id] = {
                "id": target_id,
                "name": target_id.replace("-", " ").title(),
                "category": "other",
                "enabled": True,
                "min_plan": "free",
                "maintenance_mode": False,
            }

        tool = self._tools[target_id]
        for k in ["enabled", "min_plan", "maintenance_mode", "maintenance_reason", "maintenance_eta"]:
            if k in updates and updates[k] is not None:
                tool[k] = updates[k]

        self._save()
        return tool


tool_registry = ToolRegistryService()
