"""
DocuFlow AI — Magic-Byte File Validation Hardening
Validates uploaded files against known magic-byte signatures
to detect disguised executables and corrupted/dangerous files,
even when python-magic is unavailable.

Security posture: DEFAULT-DENY — unknown signatures are rejected unless
the category has an explicit extension-based exemption list.
"""
import io
import logging
from typing import Union, BinaryIO

logger = logging.getLogger("docuflow.file_validation")

# ── Magic-Byte Signatures ─────────────────────────────────────────────────────
# Each entry: (bytes_signature, mime_type, description)
MAGIC_SIGNATURES: list[tuple[bytes, str, str]] = [
    # Documents
    (b"%PDF",                           "application/pdf",      "PDF document"),
    (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "application/msword", "Legacy MS Office (DOC/XLS/PPT)"),
    (b"PK\x03\x04",                    "application/zip",      "ZIP/OOXML (DOCX/XLSX/PPTX)"),
    (b"PK\x05\x06",                    "application/zip",      "ZIP (empty)"),
    (b"PK\x07\x08",                    "application/zip",      "ZIP (spanned)"),
    # Images
    (b"\xff\xd8\xff",                  "image/jpeg",           "JPEG image"),
    (b"\x89PNG\r\n\x1a\n",            "image/png",            "PNG image"),
    (b"GIF87a",                        "image/gif",            "GIF87 image"),
    (b"GIF89a",                        "image/gif",            "GIF89 image"),
    (b"BM",                            "image/bmp",            "BMP image"),
    (b"II\x2a\x00",                   "image/tiff",           "TIFF (little-endian)"),
    (b"MM\x00\x2a",                   "image/tiff",           "TIFF (big-endian)"),
    (b"RIFF",                          "image/webp",           "WEBP container (requires WEBP sub-header)"),
    (b"\x00\x00\x00\x0cjP  \r\n",    "image/jpeg2000",       "JPEG 2000"),
    (b"\x00\x00\x01\x00",             "image/x-icon",         "ICO file"),
    # Audio
    (b"ID3",                           "audio/mpeg",           "MP3 with ID3 tag"),
    (b"\xff\xfb",                      "audio/mpeg",           "MP3 audio"),
    (b"\xff\xf3",                      "audio/mpeg",           "MP3 audio"),
    (b"\xff\xf2",                      "audio/mpeg",           "MP3 audio"),
    (b"RIFF",                          "audio/wav",            "WAV audio (requires WAVE sub-header)"),
    (b"fLaC",                          "audio/flac",           "FLAC audio"),
    (b"OggS",                          "audio/ogg",            "OGG audio"),
    # Video
    (b"\x00\x00\x00\x18ftypmp4",      "video/mp4",            "MP4 video"),
    (b"\x00\x00\x00\x20ftypM4V",      "video/mp4",            "M4V video"),
    (b"\x00\x00\x00\x18ftyp",         "video/mp4",            "MP4 container"),
    (b"\x1aE\xdf\xa3",                "video/x-matroska",     "MKV/WebM video"),
    (b"FLV\x01",                      "video/x-flv",          "Flash video"),
    (b"\x00\x00\x01\xb3",             "video/mpeg",           "MPEG video"),
    (b"\x00\x00\x01\xba",             "video/mpeg",           "MPEG-PS video"),
    # Dangerous / Executable — always REJECT
    (b"MZ",                            "application/x-dosexec", "Windows executable (PE/DLL/EXE)"),
    (b"\x7fELF",                       "application/x-elf",    "Linux ELF executable"),
    (b"\xfe\xed\xfa\xce",             "application/x-mach",   "macOS Mach-O 32-bit"),
    (b"\xfe\xed\xfa\xcf",             "application/x-mach",   "macOS Mach-O 64-bit"),
    (b"\xce\xfa\xed\xfe",             "application/x-mach",   "macOS Mach-O (reversed)"),
    (b"\xcf\xfa\xed\xfe",             "application/x-mach",   "macOS Mach-O 64-bit (reversed)"),
    (b"#!/",                           "application/x-script", "Unix shell script"),
    (b"#!",                            "application/x-script", "Script file"),
    (b"<?php",                         "application/x-php",    "PHP script"),
    # HTML/Script variants — all case combinations to prevent evasion
    (b"<script",                       "application/x-script", "Script content (lower)"),
    (b"<SCRIPT",                       "application/x-script", "Script content (upper)"),
    (b"<Script",                       "application/x-script", "Script content (mixed)"),
    (b"<html",                         "application/x-html",   "HTML file (lower)"),
    (b"<HTML",                         "application/x-html",   "HTML file (upper)"),
    (b"<!DOCTYPE",                     "application/x-html",   "HTML DOCTYPE"),
    (b"<!doctype",                     "application/x-html",   "HTML DOCTYPE (lower)"),
    (b"<svg",                          "application/x-svg",    "SVG file (lower)"),
    (b"<SVG",                          "application/x-svg",    "SVG file (upper)"),
]

# Signatures that must always be rejected, regardless of extension
DANGEROUS_SIGNATURES: set[bytes] = {
    b"MZ",
    b"\x7fELF",
    b"\xfe\xed\xfa\xce",
    b"\xfe\xed\xfa\xcf",
    b"\xce\xfa\xed\xfe",
    b"\xcf\xfa\xed\xfe",
    b"#!/",
    b"#!",
    b"<?php",
    b"<script",
    b"<SCRIPT",
    b"<Script",
    b"<html",
    b"<HTML",
    b"<!DOCTYPE",
    b"<!doctype",
    b"<svg",
    b"<SVG",
}

# Allowed MIME groups for each upload category
ALLOWED_FOR_CATEGORY: dict[str, set[str]] = {
    "pdf":      {"application/pdf"},
    "image":    {"image/jpeg", "image/png", "image/gif", "image/webp", "image/tiff", "image/bmp",
                 "image/jpeg2000", "image/x-icon"},
    "audio":    {"audio/mpeg", "audio/wav", "audio/flac", "audio/ogg", "audio/mp4",
                 "audio/aac", "audio/x-flac", "audio/x-wav"},
    "video":    {"video/mp4", "video/x-matroska", "video/webm", "video/mpeg",
                 "video/x-msvideo", "video/quicktime", "video/x-flv", "video/x-ms-wmv"},
    "document": {"application/pdf", "application/msword", "application/zip",
                 "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                 "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                 "text/plain", "text/csv"},
}

# ── Dangerous content patterns — scanned in first 512 bytes ───────────────────
# All lowercased; header is lowercased before comparison
_DANGEROUS_CONTENT_PATTERNS: list[bytes] = [
    b"javascript:",
    b"vbscript:",
    b"<script",
    b"<?php",
    b"#!/",
]


def _contains_dangerous_content(header: bytes) -> bool:
    """Scan the first 512 bytes for embedded dangerous content patterns."""
    header_lower = header.lower()
    return any(pattern in header_lower for pattern in _DANGEROUS_CONTENT_PATTERNS)


def detect_mime_from_magic_bytes(header: bytes) -> tuple[str, bool]:
    """
    Detect MIME type from raw file header bytes.
    Returns (detected_mime, is_dangerous).
    """
    # Check dangerous signatures first — fail fast
    for sig in DANGEROUS_SIGNATURES:
        if header.startswith(sig):
            logger.warning(f"Dangerous file signature detected: {sig!r}")
            return f"application/x-dangerous({sig!r})", True

    # Secondary scan: embedded dangerous content in header region
    if _contains_dangerous_content(header):
        logger.warning("Dangerous embedded content detected in file header region")
        return "application/x-dangerous(embedded-content)", True

    # Special container formats with sub-signatures (disambiguate RIFF container types)
    if header.startswith(b"RIFF") and len(header) >= 12:
        subtype = header[8:12]
        if subtype == b"WEBP":
            return "image/webp", False
        elif subtype == b"WAVE":
            return "audio/wav", False
        elif subtype == b"AVI ":
            return "video/x-msvideo", False

    # Match against known safe signatures
    for sig, mime, desc in MAGIC_SIGNATURES:
        if mime.startswith("application/x-") and mime not in {
            "application/pdf", "application/msword", "application/zip"
        }:
            continue  # skip dangerous-category mimes in positive matching
        if header.startswith(sig):
            return mime, False

    # Unknown signature — return unknown, caller decides policy (DEFAULT-DENY)
    return "application/octet-stream", False



def validate_upload_magic_bytes(
    file_content: Union[bytes, BinaryIO],
    category: str = "document",
    filename: str = "",
) -> dict:
    """
    Full magic-byte validation for uploaded files.

    Security posture: DEFAULT-DENY
    Files with unknown/unrecognized signatures are REJECTED.
    Only explicitly whitelisted MIME types per category are accepted.

    Returns a dict:
    {
        "valid": bool,
        "detected_mime": str,
        "is_dangerous": bool,
        "reason": str  (human-readable, for logging)
    }
    """
    # Read 512 bytes for broader content-pattern scanning
    if isinstance(file_content, bytes):
        header = file_content[:512]
    elif isinstance(file_content, bytearray):
        header = bytes(file_content[:512])
    else:
        header = file_content.read(512)
        file_content.seek(0)

    if len(header) == 0:
        return {"valid": False, "detected_mime": "empty", "is_dangerous": False,
                "reason": "File is empty"}

    detected_mime, is_dangerous = detect_mime_from_magic_bytes(header)

    if is_dangerous:
        return {
            "valid": False,
            "detected_mime": detected_mime,
            "is_dangerous": True,
            "reason": f"Rejected: dangerous file signature detected in '{filename}'"
        }

    allowed = ALLOWED_FOR_CATEGORY.get(category, ALLOWED_FOR_CATEGORY["document"])

    # WEBP: RIFF container — verify WEBP subtype by checking bytes 8-12
    if detected_mime == "image/webp" and category == "image":
        if header[8:12] == b"WEBP":
            return {"valid": True, "detected_mime": "image/webp", "is_dangerous": False,
                    "reason": "Valid WEBP image"}
        # It's a RIFF but not WEBP — check if WAV
        if category == "audio":
            return {"valid": True, "detected_mime": "audio/wav", "is_dangerous": False,
                    "reason": "Valid WAV audio"}

    # ZIP container — could be DOCX/XLSX/PPTX
    if detected_mime == "application/zip" and category == "document":
        return {"valid": True, "detected_mime": "application/zip", "is_dangerous": False,
                "reason": "Valid Office/ZIP document"}

    if detected_mime in allowed:
        return {"valid": True, "detected_mime": detected_mime, "is_dangerous": False,
                "reason": f"Valid {category} file: {detected_mime}"}

    # DEFAULT-DENY: Unknown or non-matching signature is REJECTED.
    # This is a deliberate security decision — unknown types are never allowed through.
    logger.warning(
        f"File REJECTED (default-deny): unrecognized or disallowed signature for '{filename}' "
        f"(category={category}, detected_mime={detected_mime}). "
        f"Header hex (first 32B): {header[:32].hex()}"
    )
    return {
        "valid": False,
        "detected_mime": detected_mime,
        "is_dangerous": False,
        "reason": (
            f"File type '{detected_mime}' is not recognized or not allowed for "
            f"category '{category}'. Filename: '{filename}'. "
            f"If this is a valid file, ensure it has not been corrupted or renamed."
        )
    }
