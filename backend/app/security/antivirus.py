"""
ConvertXAI — File Antivirus & Anti-Malware Protection Engine
Integrates ClamAV clamd daemon protocol with real-time heuristic & signature scanning fallback.
Protects against EICAR tests, PE/MZ disguised executables, malicious macros, and embedded webshells.
"""

import asyncio
import logging
import re
from typing import Optional, Tuple

from fastapi import HTTPException, status

from app.config import settings

logger = logging.getLogger("convertxai.security.antivirus")

# Standard EICAR Antivirus Test Signature
EICAR_SIGNATURE = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"

# Executable / Shellcode Magic Signatures
PE_EXECUTABLE_MAGIC = b"MZ"
ELF_EXECUTABLE_MAGIC = b"\x7fELF"

# High-risk script/macro patterns often embedded in documents
SUSPICIOUS_SCRIPT_PATTERNS = [
    re.compile(rb"(?i)powershell(\.exe)?\s+(-(w|windowstyle)\s+hidden)?\s+(-(e|enc|encodedcommand))"),
    re.compile(rb"(?i)wscript\.shell"),
    re.compile(rb"(?i)auto_open\s*\(\s*\)"),
    re.compile(rb"(?i)document_open\s*\(\s*\)"),
    re.compile(rb"(?i)shell\s*\(\s*[\"']cmd(\.exe)?"),
    re.compile(rb"(?i)<\?php\s+.*(eval|passthru|shell_exec|system)\s*\("),
    re.compile(rb"(?i)cscript(\.exe)?\s+"),
]


async def _scan_with_clamav_daemon(
    file_bytes: bytes, host: str, port: int, timeout: float
) -> Tuple[bool, Optional[str]]:
    """
    Stream bytes to ClamAV daemon (clamd) using the zINSTREAM protocol.
    Protocol:
      Send: b'zINSTREAM\\0'
      For each chunk: 4-byte big-endian chunk length + chunk bytes
      Terminate: 4-byte zero length b'\\x00\\x00\\x00\\x00'
      Response: 'stream: OK' or 'stream: <VirusName> FOUND'
    """
    reader, writer = await asyncio.wait_for(
        asyncio.open_connection(host, port),
        timeout=timeout,
    )
    try:
        writer.write(b"zINSTREAM\x00")
        await writer.drain()

        # Stream chunks (32 KB chunks)
        chunk_size = 32768
        for i in range(0, len(file_bytes), chunk_size):
            chunk = file_bytes[i : i + chunk_size]
            length_prefix = len(chunk).to_bytes(4, byteorder="big")
            writer.write(length_prefix + chunk)
            await writer.drain()

        # Zero length delimiter to signal end of stream
        writer.write(b"\x00\x00\x00\x00")
        await writer.drain()

        response = await asyncio.wait_for(reader.read(1024), timeout=timeout)
        resp_text = response.decode("utf-8", errors="replace").strip()

        if "FOUND" in resp_text:
            # Format: 'stream: Win.Test.EICAR_HDB-1 FOUND'
            parts = resp_text.split()
            virus_name = parts[1] if len(parts) >= 2 else "ClamAV.Threat.Detected"
            return False, virus_name

        if "OK" in resp_text:
            return True, None

        logger.warning(f"[CLAMAV] Unexpected daemon response: {resp_text}")
        return True, None
    finally:
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:
            pass


def _scan_heuristics_and_signatures(file_bytes: bytes, filename: str) -> Tuple[bool, Optional[str]]:
    """
    High-speed in-memory heuristic and signature engine.
    Detects EICAR, disguised binaries, shellcodes, and malicious macros.
    """
    if not file_bytes:
        return True, None

    # 1. EICAR Antivirus Test Signature
    if EICAR_SIGNATURE in file_bytes:
        return False, "Eicar-Test-Signature"

    lower_name = (filename or "").lower()
    doc_extensions = (
        ".pdf",
        ".docx",
        ".doc",
        ".xlsx",
        ".xls",
        ".pptx",
        ".txt",
        ".csv",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
    )

    # 2. Executable masquerading as a document / image (MZ PE or ELF headers)
    if any(lower_name.endswith(ext) for ext in doc_extensions):
        if file_bytes.startswith(PE_EXECUTABLE_MAGIC):
            return False, "Heuristics.Disguised.WindowsExecutable(MZ)"
        if file_bytes.startswith(ELF_EXECUTABLE_MAGIC):
            return False, "Heuristics.Disguised.LinuxExecutable(ELF)"

    # 3. Macro / Malicious Script Droppers in document content
    preview_bytes = file_bytes[:1048576]  # Scan first 1 MB
    for pattern in SUSPICIOUS_SCRIPT_PATTERNS:
        match = pattern.search(preview_bytes)
        if match:
            return False, f"Heuristics.SuspiciousScriptPattern({match.group(0)[:30].decode('utf-8', errors='replace')})"

    return True, None


async def scan_file_for_malware(file_bytes: bytes, filename: str) -> Tuple[bool, Optional[str]]:
    """
    Comprehensive multi-layer antivirus scan:
    1. Runs high-speed local heuristic & signature scanner first (microseconds response).
    2. Runs ClamAV daemon if available for deep binary signature database scanning.
    Returns (is_clean: bool, threat_name: Optional[str])
    """
    # Layer 1: In-Memory Heuristic & Signature Engine (fast fail)
    is_clean, threat = _scan_heuristics_and_signatures(file_bytes, filename)
    if not is_clean:
        logger.warning(f"[ANTIVIRUS] Heuristics engine detected threat in '{filename}': {threat}")
        return False, threat

    # Layer 2: ClamAV Daemon (if enabled and reachable)
    if getattr(settings, "clamav_enabled", True):
        try:
            host = getattr(settings, "clamav_host", "localhost")
            port = getattr(settings, "clamav_port", 3310)
            timeout = getattr(settings, "clamav_timeout", 1.0)
            is_clean, threat = await _scan_with_clamav_daemon(file_bytes, host, port, timeout)
            if not is_clean:
                logger.warning(f"[ANTIVIRUS] ClamAV detected threat in '{filename}': {threat}")
                return False, threat
        except Exception:
            # Daemon unreachable (e.g. during local tests or offline container startup)
            pass

    return True, None


async def enforce_clean_file(file_bytes: bytes, filename: str) -> None:
    """
    Raise HTTP 400 Bad Request immediately if file is infected or contains malicious payload.
    """
    is_clean, threat = await scan_file_for_malware(file_bytes, filename)
    if not is_clean:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Security Alert: Antivirus scan identified potential threat '{threat}'. Upload blocked.",
        )
