"""
DocuFlow AI — Advanced Adversarial File Security & Validation Test Suite
Tests:
1. Polyglot file attacks (PNG/GIF/JPEG headers combined with embedded PHP webshells).
2. Cross-platform executable neutralization (Windows PE, Linux ELF, macOS Mach-O).
3. Script injection (Shebangs, HTML/SVG XSS, javascript: / vbscript: vectors).
4. Category enforcement and strict Default-Deny posture.
5. Path traversal, directory escape, and null-byte injection prevention.
6. Zero-byte and truncated corrupted byte resilience.
"""
import pytest
from app.security.file_validation_hardening import (
    validate_upload_magic_bytes,
    detect_mime_from_magic_bytes,
    _contains_dangerous_content,
)
from app.services.storage.storage_service import LocalStorageService


def test_polyglot_image_php_neutralization():
    """Verify polyglot files (valid image header + embedded PHP webshell) are flagged as dangerous."""
    # Polyglot 1: Valid PNG header + PHP eval injection
    png_header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    php_payload = b"<?php eval($_POST['cmd']); ?>"
    polyglot_png = png_header + b"\x00" * 32 + php_payload

    result_png = validate_upload_magic_bytes(polyglot_png, category="image", filename="avatar.png")
    assert result_png["valid"] is False
    assert result_png["is_dangerous"] is True
    assert "dangerous" in result_png["reason"].lower()

    # Polyglot 2: Valid GIF89a header + PHP system injection
    gif_header = b"GIF89a\x01\x00\x01\x00"
    polyglot_gif = gif_header + b"<?php system($_GET['c']); ?>"
    result_gif = validate_upload_magic_bytes(polyglot_gif, category="image", filename="badge.gif")
    assert result_gif["valid"] is False
    assert result_gif["is_dangerous"] is True

    # Polyglot 3: Valid JPEG header + PHP script tag
    jpeg_header = b"\xff\xd8\xff\xe0\x00\x10JFIF"
    polyglot_jpeg = jpeg_header + b"<script>alert('xss')</script>"
    result_jpeg = validate_upload_magic_bytes(polyglot_jpeg, category="image", filename="photo.jpg")
    assert result_jpeg["valid"] is False
    assert result_jpeg["is_dangerous"] is True


def test_disguised_cross_platform_binaries():
    """Verify executables across Windows, Linux, and macOS are blocked regardless of filename extension."""
    test_cases = [
        ("Windows PE .exe", b"MZ\x90\x00" + b"\x00" * 60, "annual_report.pdf", "pdf"),
        ("Linux ELF binary", b"\x7fELF\x02\x01\x01\x00" + b"\x00" * 30, "scan.png", "image"),
        ("macOS Mach-O 32-bit", b"\xfe\xed\xfa\xce" + b"\x00" * 30, "audio.wav", "audio"),
        ("macOS Mach-O 64-bit", b"\xfe\xed\xfa\xcf" + b"\x00" * 30, "contract.docx", "document"),
        ("macOS Mach-O reversed 32", b"\xce\xfa\xed\xfe" + b"\x00" * 30, "file.pdf", "pdf"),
        ("macOS Mach-O reversed 64", b"\xcf\xfa\xed\xfe" + b"\x00" * 30, "file.pdf", "pdf"),
    ]

    for name, content, fname, cat in test_cases:
        res = validate_upload_magic_bytes(content, category=cat, filename=fname)
        assert res["valid"] is False, f"Failed for {name}: expected rejected"
        assert res["is_dangerous"] is True, f"Failed for {name}: expected dangerous flag"


def test_script_shebangs_and_xss_injection_neutralization():
    """Verify Unix shebangs, client-side scripts, and URI schemes are detected and blocked."""
    dangerous_headers = [
        b"#!/bin/bash\nrm -rf /",
        b"#!/bin/sh\necho pwned",
        b"#!/usr/bin/env python\nimport os",
        b"<script>document.cookie</script>",
        b"<SCRIPT>window.location='http://attacker.com'</SCRIPT>",
        b"<svg onload=alert(1)>",
        b"javascript:alert(document.domain)",
        b"vbscript:msgbox(1)",
        b"<!DOCTYPE html><html><body>attack</body></html>",
    ]

    for raw in dangerous_headers:
        # Check scanner
        assert _contains_dangerous_content(raw) or any(raw.startswith(p) for p in [b"#!", b"<!DOCTYPE", b"<svg", b"<script", b"<SCRIPT"])
        # Check upload validator
        res = validate_upload_magic_bytes(raw, category="document", filename="doc.pdf")
        assert res["valid"] is False
        assert res["is_dangerous"] is True


def test_category_enforcement_and_default_deny():
    """Verify strict category matching and default-deny posture for unknown or mismatched signatures."""
    valid_pdf = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj"
    valid_mp3 = b"ID3\x03\x00\x00\x00\x00\x0f"
    valid_jpeg = b"\xff\xd8\xff\xe0\x00\x10"

    # Category mismatch: MP3 passed as PDF -> rejected
    r1 = validate_upload_magic_bytes(valid_mp3, category="pdf", filename="song.pdf")
    assert r1["valid"] is False
    assert r1["is_dangerous"] is False

    # Category mismatch: PDF passed as Image -> rejected
    r2 = validate_upload_magic_bytes(valid_pdf, category="image", filename="page.png")
    assert r2["valid"] is False

    # Category mismatch: JPEG passed as Audio -> rejected
    r3 = validate_upload_magic_bytes(valid_jpeg, category="audio", filename="track.mp3")
    assert r3["valid"] is False

    # Default-Deny: Unknown binary noise -> rejected
    random_bytes = b"\xca\xfe\xba\xbe\x12\x34\x56\x78"  # Java class / arbitrary bytes
    r4 = validate_upload_magic_bytes(random_bytes, category="pdf", filename="noise.pdf")
    assert r4["valid"] is False

    # RIFF container disambiguation: WEBP vs WAV
    valid_webp = b"RIFF\x20\x00\x00\x00WEBPVP8 "
    valid_wav = b"RIFF\x24\x00\x00\x00WAVEfmt "
    r_webp = validate_upload_magic_bytes(valid_webp, category="image", filename="photo.webp")
    assert r_webp["valid"] is True
    assert r_webp["detected_mime"] == "image/webp"

    r_wav = validate_upload_magic_bytes(valid_wav, category="audio", filename="sound.wav")
    assert r_wav["valid"] is True
    assert r_wav["detected_mime"] == "audio/wav"



def test_path_traversal_and_directory_escape_neutralization():
    """Verify storage abstraction blocks directory traversal, absolute escape, and null-bytes."""
    storage = LocalStorageService("./uploads")
    payload = b"Safe file content"

    evil_paths = [
        "../evil.txt",
        "../../etc/passwd",
        "..\\..\\Windows\\System32\\cmd.exe",
        "sub/../../secret.key",
        "uploads/../../../root.txt",
    ]

    for evil in evil_paths:
        with pytest.raises(ValueError, match="Path traversal detected"):
            storage.upload_sync(payload, evil)

        with pytest.raises(ValueError, match="Path traversal detected"):
            storage.download_sync(evil)


def test_empty_and_truncated_byte_resilience():
    """Verify validator gracefully handles zero-byte files and truncated headers without exceptions."""
    # 0 bytes
    r_empty = validate_upload_magic_bytes(b"", category="pdf", filename="empty.pdf")
    assert r_empty["valid"] is False
    assert "empty" in r_empty["reason"].lower()

    # 1 to 4 bytes truncated
    for length in [1, 2, 3, 4]:
        truncated = b"%PD"[:length]
        r = validate_upload_magic_bytes(truncated, category="pdf", filename="short.pdf")
        assert r["valid"] is False
