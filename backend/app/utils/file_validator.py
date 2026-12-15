"""
ConvertXAI — Magic Byte File Security Validator
Validates file headers against allowed MIME types and rejects disguised executables or malformed payloads.
"""

import os
from typing import Optional, Tuple

# Magic byte signatures
SIGNATURES = {
    "pdf": [b"%PDF-"],
    "png": [b"\x89PNG\r\n\x1a\n"],
    "jpeg": [b"\xff\xd8\xff"],
    "gif": [b"GIF87a", b"GIF89a"],
    "webp": [b"RIFF"],  # also checks for WEBP at offset 8
    "mp3": [b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"],
    "wav": [b"RIFF"],  # also checks for WAVE at offset 8
    "zip_office": [b"PK\x03\x04"],  # docx, xlsx, pptx, zip
}

DANGEROUS_SIGNATURES = [
    (b"MZ", "Windows Executable (.exe/.dll)"),
    (b"\x7fELF", "Linux Executable (.elf)"),
    (b"\xca\xfe\xba\xbe", "Compiled Java / Mach-O Binary"),
]


def detect_file_type(header_bytes: bytes) -> str:
    """Detect the format of a file from its initial bytes (at least 32 bytes)."""
    if not header_bytes:
        return "empty"

    for sig, desc in DANGEROUS_SIGNATURES:
        if header_bytes.startswith(sig):
            return f"dangerous:{desc}"

    if header_bytes.startswith(b"%PDF-"):
        return "application/pdf"

    if header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"

    if header_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"

    if header_bytes.startswith(b"GIF87a") or header_bytes.startswith(b"GIF89a"):
        return "image/gif"

    if header_bytes.startswith(b"RIFF") and len(header_bytes) >= 12:
        if header_bytes[8:12] == b"WEBP":
            return "image/webp"
        if header_bytes[8:12] == b"WAVE":
            return "audio/wav"

    if any(header_bytes.startswith(sig) for sig in [b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"]):
        return "audio/mpeg"

    if len(header_bytes) >= 12 and header_bytes[4:8] == b"ftyp":
        return "video/mp4"

    if header_bytes.startswith(b"PK\x03\x04"):
        return "application/zip"

    return "application/octet-stream"


def validate_file_magic(
    header_bytes: bytes, filename: str = "", expected_category: Optional[str] = None
) -> Tuple[bool, str]:
    """
    Validate that the uploaded file matches expected magic-bytes and does not contain dangerous headers.
    Returns (is_valid, message).
    """
    if not header_bytes:
        return False, "File is empty (0 bytes)."

    # 1. Reject dangerous executable binaries immediately
    for sig, desc in DANGEROUS_SIGNATURES:
        if header_bytes.startswith(sig):
            return False, f"Security Violation: File contains dangerous executable signature ({desc})."

    detected_type = detect_file_type(header_bytes)

    # 2. If expected category is PDF, enforce %PDF-
    ext = os.path.splitext(filename.lower())[1] if filename else ""

    if expected_category == "pdf" or ext == ".pdf":
        if not header_bytes.startswith(b"%PDF-"):
            return False, "Invalid PDF: File does not have a valid %PDF- header signature."
        return True, "application/pdf"

    if expected_category == "image" or ext in [".png", ".jpg", ".jpeg", ".webp", ".gif", ".tiff", ".tif", ".bmp"]:
        if not (
            header_bytes.startswith(b"\x89PNG")
            or header_bytes.startswith(b"\xff\xd8\xff")
            or header_bytes.startswith(b"GIF")
            or header_bytes.startswith(b"BM")
            or header_bytes.startswith(b"II*\x00")
            or header_bytes.startswith(b"MM\x00*")
            or (header_bytes.startswith(b"RIFF") and b"WEBP" in header_bytes[:16])
        ):
            return (
                False,
                "Invalid Image: File header does not match any recognized image format (PNG, JPEG, GIF, WEBP, BMP, TIFF).",
            )
        return True, detected_type

    return True, detected_type
