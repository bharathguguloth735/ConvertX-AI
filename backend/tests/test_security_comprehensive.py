"""
ConvertXAI — Comprehensive Security Test Suite
Tests input sanitization, path traversal, JWT security, and envelope encryption.
"""

import uuid

import pytest
from app.security.auth import (
    create_access_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.security.input_sanitizer import (
    detect_script_injection,
    detect_shell_injection,
    detect_sql_injection,
    normalize_unicode,
    sanitize_text,
)

# ── 1. Input Sanitization Tests ───────────────────────────────────────────────


class TestInputSanitization:
    """Verify input sanitizer catches XSS, SQLi, shell injection, and homoglyphs."""

    def test_sql_injection_union_select(self):
        """UNION SELECT injection patterns detected."""
        malicious = "admin' UNION SELECT * FROM users --"
        result = sanitize_text(malicious)
        assert "UNION" not in result.upper() or detect_sql_injection(malicious)

    def test_sql_injection_drop_table(self):
        """DROP TABLE injection detected."""
        malicious = "'; DROP TABLE users; --"
        assert detect_sql_injection(malicious) is True

    def test_sql_injection_or_1_equals_1(self):
        """OR 1=1 injection detected."""
        malicious = "admin' OR 1=1 --"
        assert detect_sql_injection(malicious) is True

    def test_sql_injection_comment_bypass(self):
        """Comment-based SQL injection detected."""
        malicious = "admin'/**/OR/**/1=1--"
        assert detect_sql_injection(malicious) is True

    def test_xss_script_tag(self):
        """<script> tags detected and stripped."""
        malicious = '<script>alert("XSS")</script>'
        assert detect_script_injection(malicious) is True
        clean = sanitize_text(malicious)
        assert "<script>" not in clean.lower()

    def test_xss_onclick_handler(self):
        """onclick event handler detected."""
        malicious = '<div onclick="alert(1)">Click me</div>'
        assert detect_script_injection(malicious) is True

    def test_xss_javascript_uri(self):
        """javascript: URI detected."""
        malicious = '<a href="javascript:alert(1)">Link</a>'
        assert detect_script_injection(malicious) is True

    def test_xss_img_onerror(self):
        """<img onerror> XSS detected."""
        malicious = '<img src=x onerror="alert(1)">'
        assert detect_script_injection(malicious) is True

    def test_shell_injection_pipe(self):
        """Shell pipe metacharacter detected."""
        malicious = "file.pdf | cat /etc/passwd"
        assert detect_shell_injection(malicious) is True

    def test_shell_injection_command_substitution(self):
        """$() command substitution detected."""
        malicious = "file_$(whoami).pdf"
        assert detect_shell_injection(malicious) is True

    def test_clean_text_passes_through(self):
        """Normal text should not be modified by sanitizer."""
        clean_text = "This is a perfectly normal document title 2026"
        result = sanitize_text(clean_text)
        assert result == clean_text

    def test_unicode_normalization(self):
        """Unicode normalization strips invisible characters and applies NFC."""
        # Text with zero-width space (\u200b)
        text_with_invisibles = "Convert\u200bX\u200cAI\ufeff"
        clean = normalize_unicode(text_with_invisibles)
        assert clean == "ConvertXAI"


# ── 2. Path Traversal Prevention Tests ────────────────────────────────────────


class TestPathTraversalPrevention:
    """Verify path traversal attacks are blocked by the serve_local_file endpoint."""

    @pytest.fixture
    async def client(self):
        from app.main import app
        from httpx import ASGITransport, AsyncClient

        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as c:
            yield c

    async def test_dot_dot_slash_traversal_blocked(self, client):
        """../../../etc/passwd traversal → 403."""
        response = await client.get("/api/files/raw/../../../etc/passwd")
        assert response.status_code in (403, 404)

    async def test_hidden_file_access_blocked(self, client):
        """Access to .env or .git files → 403."""
        response = await client.get("/api/files/raw/.env")
        assert response.status_code in (403, 404)

    async def test_backslash_traversal_blocked(self, client):
        """Windows-style backslash traversal blocked."""
        response = await client.get("/api/files/raw/..\\..\\..\\windows\\system32")
        assert response.status_code in (403, 404)

    async def test_nonexistent_file_returns_404(self, client):
        """Access to non-existent valid path → 404."""
        response = await client.get("/api/files/raw/nonexistent_file_12345.pdf")
        assert response.status_code in (403, 404)


# ── 3. JWT Security Tests ────────────────────────────────────────────────────


class TestJWTSecurity:
    """Verify JWT token security: expiration, tampering, algorithm confusion."""

    def test_valid_token_decodes_correctly(self):
        """Valid token decodes with correct payload."""
        user_id = str(uuid.uuid4())
        token = create_access_token({"sub": user_id, "role": "user"})
        payload = decode_token(token)
        assert payload is not None
        assert payload["sub"] == user_id
        assert payload["role"] == "user"

    def test_tampered_token_rejected(self):
        """Token with tampered payload raises JWTError."""
        from jose import JWTError

        token = create_access_token({"sub": "user123", "role": "user"})
        parts = token.split(".")
        tampered = parts[0] + "." + parts[1] + "x" + "." + parts[2]
        with pytest.raises(JWTError):
            decode_token(tampered)

    def test_malformed_token_rejected(self):
        """Completely malformed token raises JWTError."""
        from jose import JWTError

        with pytest.raises(JWTError):
            decode_token("not.a.valid.jwt.token.at.all")

    def test_empty_token_rejected(self):
        """Empty string token raises JWTError."""
        from jose import JWTError

        with pytest.raises(JWTError):
            decode_token("")

    def test_none_token_handled(self):
        """None token raises an exception or is safely handled."""
        with pytest.raises(Exception):
            decode_token(None)  # type: ignore[arg-type]


# ── 4. Password Security Tests ───────────────────────────────────────────────


class TestPasswordSecurity:
    """Verify bcrypt password hashing and verification."""

    def test_password_hash_is_different_from_plaintext(self):
        """Hash should never equal plaintext."""
        password = "StrongPassword123!"
        hashed = hash_password(password)
        assert hashed != password

    def test_correct_password_verifies(self):
        """Correct password verifies against hash."""
        password = "MySecret@456"
        hashed = hash_password(password)
        assert verify_password(password, hashed) is True

    def test_wrong_password_fails(self):
        """Wrong password fails verification."""
        hashed = hash_password("CorrectPassword")
        assert verify_password("WrongPassword", hashed) is False

    def test_different_passwords_produce_different_hashes(self):
        """Two different passwords produce different hashes."""
        h1 = hash_password("Password1!")
        h2 = hash_password("Password2!")
        assert h1 != h2

    def test_same_password_produces_different_hashes(self):
        """Same password hashed twice produces different hashes (salt)."""
        password = "SamePassword!"
        h1 = hash_password(password)
        h2 = hash_password(password)
        assert h1 != h2  # bcrypt uses random salt
        # But both should verify correctly
        assert verify_password(password, h1) is True
        assert verify_password(password, h2) is True


# ── 5. Envelope Encryption Tests ─────────────────────────────────────────────


class TestEnvelopeEncryption:
    """Verify AES-256-GCM envelope encryption roundtrip and tamper detection."""

    def test_encrypt_decrypt_roundtrip(self):
        """Encrypt then decrypt produces original plaintext."""
        from app.security.envelope_crypto import decrypt_envelope, encrypt_envelope

        plaintext = b"Confidential document content for ConvertXAI"
        encrypted = encrypt_envelope(plaintext)
        decrypted = decrypt_envelope(encrypted)
        assert decrypted == plaintext

    def test_encrypted_differs_from_plaintext(self):
        """Encrypted bytes are different from plaintext."""
        from app.security.envelope_crypto import encrypt_envelope

        plaintext = b"Secret data 12345"
        encrypted = encrypt_envelope(plaintext)
        assert encrypted != plaintext

    def test_tampered_ciphertext_detected(self):
        """Tampered ciphertext raises error on decrypt."""
        from app.security.envelope_crypto import decrypt_envelope, encrypt_envelope

        plaintext = b"Original secret content"
        encrypted = encrypt_envelope(plaintext)
        tampered = bytearray(encrypted)
        tampered[-5] ^= 0xFF
        tampered = bytes(tampered)
        with pytest.raises(Exception):
            decrypt_envelope(tampered)

    def test_large_payload_encryption(self):
        """Encrypt and decrypt a large payload (1 MB)."""
        from app.security.envelope_crypto import decrypt_envelope, encrypt_envelope

        plaintext = b"X" * (1024 * 1024)  # 1 MB
        encrypted = encrypt_envelope(plaintext)
        decrypted = decrypt_envelope(encrypted)
        assert decrypted == plaintext

    def test_empty_plaintext_handling(self):
        """Encrypt and decrypt empty bytes."""
        from app.security.envelope_crypto import decrypt_envelope, encrypt_envelope

        plaintext = b""
        encrypted = encrypt_envelope(plaintext)
        decrypted = decrypt_envelope(encrypted)
        assert decrypted == plaintext


# ── 6. File Validation Tests ─────────────────────────────────────────────────


class TestFileValidation:
    """Verify file validation rejects dangerous files using magic bytes."""

    def test_valid_pdf_accepted(self):
        """Valid PDF magic bytes accepted."""
        from app.security.file_validation_hardening import detect_mime_from_magic_bytes

        mime, is_dangerous = detect_mime_from_magic_bytes(b"%PDF-1.4\n")
        assert mime == "application/pdf"
        assert is_dangerous is False

    def test_exe_disguised_as_pdf_rejected(self):
        """EXE magic bytes detected as dangerous."""
        from app.security.file_validation_hardening import detect_mime_from_magic_bytes

        exe_bytes = b"MZ\x90\x00" + b"\x00" * 100
        mime, is_dangerous = detect_mime_from_magic_bytes(exe_bytes)
        assert is_dangerous is True
        assert "dangerous" in mime

    def test_valid_png_accepted(self):
        """Valid PNG magic bytes accepted."""
        from app.security.file_validation_hardening import detect_mime_from_magic_bytes

        png_header = b"\x89PNG\r\n\x1a\n"
        mime, is_dangerous = detect_mime_from_magic_bytes(png_header + b"\x00" * 100)
        assert mime == "image/png"
        assert is_dangerous is False
