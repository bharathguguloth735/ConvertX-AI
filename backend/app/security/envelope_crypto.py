"""
DocuFlow AI — Ephemeral Envelope Encryption (AES-256-GCM)
Protects sensitive customer documents at rest with per-file ephemeral keys.
"""
import os
import hashlib
from typing import Tuple
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from app.config import settings

VERSION_BYTE = b"\x01"


def _derive_kek(master_secret: str) -> bytes:
    """Derive 256-bit Key Encryption Key (KEK) using SHA-256."""
    return hashlib.sha256(f"docuflow-kek:{master_secret}".encode("utf-8")).digest()


def encrypt_envelope(plaintext: bytes) -> bytes:
    """
    Encrypt document bytes using an ephemeral Data Encryption Key (DEK).
    Returns binary envelope: [1B version][12B DEK nonce][48B wrapped DEK][12B payload nonce][ciphertext + tag]
    """
    kek = _derive_kek(settings.app_secret_key)
    # Generate ephemeral 256-bit DEK
    dek = AESGCM.generate_key(bit_length=256)

    # Wrap DEK with KEK
    kek_aes = AESGCM(kek)
    dek_nonce = os.urandom(12)
    wrapped_dek = kek_aes.encrypt(dek_nonce, dek, b"docuflow-dek-wrap")

    # Encrypt plaintext payload with DEK
    dek_aes = AESGCM(dek)
    payload_nonce = os.urandom(12)
    ciphertext = dek_aes.encrypt(payload_nonce, plaintext, b"docuflow-payload")

    # Construct envelope
    envelope = (
        VERSION_BYTE
        + dek_nonce
        + wrapped_dek
        + payload_nonce
        + ciphertext
    )
    return envelope


def decrypt_envelope(envelope: bytes) -> bytes:
    """
    Decrypt an envelope-encrypted document payload.
    Validates version, unwraps DEK using KEK, and decrypts ciphertext.
    """
    if len(envelope) < 1 + 12 + 48 + 12 + 16:
        raise ValueError("Invalid envelope payload: too short")

    if envelope[:1] != VERSION_BYTE:
        raise ValueError("Unsupported envelope encryption version")

    kek = _derive_kek(settings.app_secret_key)
    kek_aes = AESGCM(kek)

    offset = 1
    dek_nonce = envelope[offset : offset + 12]
    offset += 12

    # Wrapped 256-bit DEK is 32B + 16B GCM tag = 48 bytes
    wrapped_dek = envelope[offset : offset + 48]
    offset += 48

    payload_nonce = envelope[offset : offset + 12]
    offset += 12

    ciphertext = envelope[offset:]

    # Unwrap DEK
    dek = kek_aes.decrypt(dek_nonce, wrapped_dek, b"docuflow-dek-wrap")

    # Decrypt payload
    dek_aes = AESGCM(dek)
    plaintext = dek_aes.decrypt(payload_nonce, ciphertext, b"docuflow-payload")
    return plaintext
