"""
Tests for DocuFlow AI Ephemeral Envelope Encryption (AES-256-GCM).
Covers: round-trip, large payloads, tamper detection, HKDF KEK derivation.
"""
import pytest
from app.security.envelope_crypto import encrypt_envelope, decrypt_envelope, _derive_kek


def test_envelope_roundtrip_normal():
    payload = b"Hello, this is confidential contract data."
    envelope = encrypt_envelope(payload)
    assert envelope != payload
    assert len(envelope) > len(payload)

    decrypted = decrypt_envelope(envelope)
    assert decrypted == payload


def test_envelope_large_payload():
    payload = b"A" * (1024 * 1024)  # 1 MB
    envelope = encrypt_envelope(payload)
    decrypted = decrypt_envelope(envelope)
    assert decrypted == payload


def test_envelope_tampered_ciphertext_fails():
    payload = b"Confidential document content"
    envelope = bytearray(encrypt_envelope(payload))
    # Flip the last byte of the ciphertext
    envelope[-1] ^= 0xFF
    with pytest.raises(Exception):
        decrypt_envelope(bytes(envelope))


def test_envelope_corrupted_header_fails():
    with pytest.raises(ValueError):
        decrypt_envelope(b"\x02too-short")


def test_envelope_empty_payload():
    """Empty plaintext should still round-trip correctly."""
    payload = b""
    envelope = encrypt_envelope(payload)
    assert decrypt_envelope(envelope) == payload


def test_envelope_different_each_time():
    """Two encryptions of the same data must produce different ciphertext (random nonces)."""
    payload = b"Same plaintext"
    enc1 = encrypt_envelope(payload)
    enc2 = encrypt_envelope(payload)
    assert enc1 != enc2
    # But both must decrypt correctly
    assert decrypt_envelope(enc1) == payload
    assert decrypt_envelope(enc2) == payload


def test_envelope_version_byte_check():
    """A version 0x02 envelope must be rejected."""
    payload = b"Some content"
    envelope = bytearray(encrypt_envelope(payload))
    envelope[0] = 0x02  # Change version byte
    with pytest.raises((ValueError, Exception)):
        decrypt_envelope(bytes(envelope))


def test_kek_is_deterministic():
    """Same master secret must always produce the same KEK (HKDF is deterministic)."""
    kek1 = _derive_kek("my-test-secret-key")
    kek2 = _derive_kek("my-test-secret-key")
    assert kek1 == kek2
    assert len(kek1) == 32  # 256-bit key


def test_kek_different_for_different_secrets():
    """Different master secrets must produce different KEKs."""
    kek1 = _derive_kek("secret-a")
    kek2 = _derive_kek("secret-b")
    assert kek1 != kek2


def test_kek_is_32_bytes():
    """KEK must always be exactly 32 bytes (AES-256 key size)."""
    kek = _derive_kek("any-secret")
    assert len(kek) == 32


def test_envelope_minimum_length():
    """Envelope must be at least 1+12+48+12+16 = 89 bytes (version + nonces + wrapped_dek + tag)."""
    payload = b""
    envelope = encrypt_envelope(payload)
    assert len(envelope) >= 89


def test_wrong_master_secret_cannot_decrypt():
    """Decrypting with a different master secret (different KEK) must fail."""
    import os
    from unittest.mock import patch
    from app.security import envelope_crypto

    payload = b"Sensitive data encrypted with secret-A"

    # Encrypt with secret-A
    with patch.object(envelope_crypto, "_derive_kek", return_value=b"A" * 32):
        envelope = encrypt_envelope(payload)

    # Try to decrypt with secret-B — must raise an authentication error
    with patch.object(envelope_crypto, "_derive_kek", return_value=b"B" * 32):
        with pytest.raises(Exception):
            decrypt_envelope(envelope)
