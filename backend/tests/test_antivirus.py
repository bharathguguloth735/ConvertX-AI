"""
ConvertXAI — Antivirus & Anti-Malware Protection Unit Tests
Validates ClamAV daemon integration, EICAR test signature detection, disguised executable prevention,
and enforce_clean_file HTTPException triggers.
"""

import pytest
from app.security.antivirus import (
    EICAR_SIGNATURE,
    _scan_heuristics_and_signatures,
    _scan_with_clamav_daemon,
    enforce_clean_file,
    scan_file_for_malware,
)
from fastapi import HTTPException


@pytest.mark.asyncio
async def test_antivirus_clean_pdf_file():
    """Verify standard legitimate PDF content passes antivirus scanning."""
    legitimate_pdf = b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF"
    is_clean, threat = await scan_file_for_malware(legitimate_pdf, "document.pdf")
    assert is_clean is True
    assert threat is None


@pytest.mark.asyncio
async def test_antivirus_eicar_test_signature_blocked():
    """Verify standard EICAR antivirus test string is caught immediately."""
    is_clean, threat = await scan_file_for_malware(EICAR_SIGNATURE, "test_file.txt")
    assert is_clean is False
    assert threat == "Eicar-Test-Signature"

    with pytest.raises(HTTPException) as exc_info:
        await enforce_clean_file(EICAR_SIGNATURE, "test_file.txt")
    assert exc_info.value.status_code == 400
    assert "Eicar-Test-Signature" in exc_info.value.detail


@pytest.mark.asyncio
async def test_antivirus_disguised_mz_executable_blocked():
    """Verify disguised Windows PE executable with .pdf extension is caught."""
    disguised_pe = b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 100
    is_clean, threat = await scan_file_for_malware(disguised_pe, "contract.pdf")
    assert is_clean is False
    assert "Disguised.WindowsExecutable(MZ)" in threat

    with pytest.raises(HTTPException) as exc_info:
        await enforce_clean_file(disguised_pe, "invoice.pdf")
    assert exc_info.value.status_code == 400


@pytest.mark.asyncio
async def test_antivirus_disguised_elf_executable_blocked():
    """Verify disguised Linux ELF executable with .docx extension is caught."""
    disguised_elf = b"\x7fELF\x02\x01\x01\x00" + b"\x00" * 100
    is_clean, threat = await scan_file_for_malware(disguised_elf, "report.docx")
    assert is_clean is False
    assert "Disguised.LinuxExecutable(ELF)" in threat


@pytest.mark.asyncio
async def test_antivirus_suspicious_powershell_macro_blocked():
    """Verify malicious document script dropper is detected."""
    malicious_macro = b"Sub Auto_Open()\n powershell.exe -w hidden -enc JAB4ACAAPQAgAC4uLg==\nEnd Sub"
    is_clean, threat = await scan_file_for_malware(malicious_macro, "invoice.docm")
    assert is_clean is False
    assert "SuspiciousScriptPattern" in threat


@pytest.mark.asyncio
async def test_clamav_daemon_mock_positive(monkeypatch):
    """Verify ClamAV daemon zINSTREAM protocol parsing on positive malware match."""

    class MockReader:
        async def read(self, n):
            return b"stream: Win.Trojan.Agent-999 FOUND\n"

    class MockWriter:
        def __init__(self):
            self.closed = False

        def write(self, data):
            pass

        async def drain(self):
            pass

        def close(self):
            self.closed = True

        async def wait_closed(self):
            pass

    import asyncio

    async def mock_open_connection(host, port):
        return MockReader(), MockWriter()

    monkeypatch.setattr(asyncio, "open_connection", mock_open_connection)

    is_clean, threat = await _scan_with_clamav_daemon(b"some content", "localhost", 3310, 2.0)
    assert is_clean is False
    assert threat == "Win.Trojan.Agent-999"


@pytest.mark.asyncio
async def test_clamav_daemon_mock_clean(monkeypatch):
    """Verify ClamAV daemon zINSTREAM protocol parsing on clean stream."""

    class MockReader:
        async def read(self, n):
            return b"stream: OK\n"

    class MockWriter:
        def write(self, data):
            pass

        async def drain(self):
            pass

        def close(self):
            pass

        async def wait_closed(self):
            pass

    import asyncio

    async def mock_open_connection(host, port):
        return MockReader(), MockWriter()

    monkeypatch.setattr(asyncio, "open_connection", mock_open_connection)

    is_clean, threat = await _scan_with_clamav_daemon(b"clean file bytes", "localhost", 3310, 2.0)
    assert is_clean is True
    assert threat is None


def test_antivirus_heuristics_directly():
    """Verify internal heuristic and signature scanning helper directly."""
    is_clean, threat = _scan_heuristics_and_signatures(EICAR_SIGNATURE, "sample.txt")
    assert is_clean is False
    assert threat == "Eicar-Test-Signature"

    clean_is_clean, clean_threat = _scan_heuristics_and_signatures(b"Legitimate document contents", "sample.txt")
    assert clean_is_clean is True
    assert clean_threat is None
