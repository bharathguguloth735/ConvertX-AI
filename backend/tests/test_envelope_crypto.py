"""
Tests for DocuFlow AI Ephemeral Envelope Encryption (AES-256-GCM).
"""
import pytest
from app.security.envelope_crypto import encrypt_envelope, decrypt_envelope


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
    # Flip the last byte
    envelope[-1] ^= 0xFF
    with pytest.raises(Exception):
        decrypt_envelope(bytes(envelope))


def test_envelope_corrupted_header_fails():
    with pytest.raises(ValueError):
        decrypt_envelope(b"\x02too-short")
