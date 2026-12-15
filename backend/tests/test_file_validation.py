import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
from backend.app.utils.file_validator import detect_file_type, validate_file_magic


def test_valid_pdf_header_accepted():
    is_valid, msg = validate_file_magic(b"%PDF-1.4 hello", "doc.pdf", expected_category="pdf")
    assert is_valid is True
    assert "pdf" in msg.lower()


def test_valid_png_header_accepted():
    is_valid, msg = validate_file_magic(b"\x89PNG\r\n\x1a\n" + b"\x00" * 24, "img.png", expected_category="image")
    assert is_valid is True


def test_valid_jpeg_header_accepted():
    is_valid, msg = validate_file_magic(b"\xff\xd8\xff\xe0" + b"\x00" * 28, "photo.jpg", expected_category="image")
    assert is_valid is True


def test_windows_executable_rejected():
    is_valid, msg = validate_file_magic(b"MZ\x90\x00" + b"\x00" * 28, "evil.pdf", expected_category="pdf")
    assert is_valid is False
    assert any(w in msg.lower() for w in ["dangerous", "executable", "security", "violation"])


def test_elf_binary_rejected():
    is_valid, msg = validate_file_magic(
        b"\x7fELF\x02\x01\x01\x00" + b"\x00" * 24, "malware.jpg", expected_category="image"
    )
    assert is_valid is False


def test_java_class_rejected():
    is_valid, msg = validate_file_magic(b"\xca\xfe\xba\xbe" + b"\x00" * 28, "app.pdf", expected_category="pdf")
    assert is_valid is False


def test_empty_file_rejected():
    is_valid, msg = validate_file_magic(b"", "empty.pdf", expected_category="pdf")
    assert is_valid is False
    assert "empty" in msg.lower()


def test_random_bytes_as_pdf_rejected():
    is_valid, msg = validate_file_magic(b"\xde\xad\xbe\xef" * 8, "fake.pdf", expected_category="pdf")
    assert is_valid is False


def test_spoofed_image_rejected():
    is_valid, msg = validate_file_magic(b"%PDF-1.4 fake png", "bad.png", expected_category="image")
    assert is_valid is False


def test_detect_pdf():
    assert detect_file_type(b"%PDF-1.5") == "application/pdf"


def test_detect_png():
    assert detect_file_type(b"\x89PNG\r\n\x1a\n" + b"\x00" * 8) == "image/png"


def test_detect_jpeg():
    assert detect_file_type(b"\xff\xd8\xff") == "image/jpeg"


def test_detect_exe_dangerous():
    assert detect_file_type(b"MZ\x90\x00").startswith("dangerous:")
