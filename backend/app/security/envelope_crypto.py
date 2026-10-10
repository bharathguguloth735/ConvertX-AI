"""
DocuFlow AI — Ephemeral Envelope Encryption (AES-256-GCM)
Protects sensitive customer documents at rest with per-file ephemeral keys.

Key Hierarchy:
  Master Secret (app_secret_key)
    └── KEK  (HKDF-SHA256, 32 bytes) — Key Encryption Key
          └── DEK  (random AESGCM key, 32 bytes) — per-file Data Encryption Key
                └── Ciphertext (AES-256-GCM)

Envelope layout (binary):
  [1B version][12B dek_nonce][48B wrapped_dek][12B payload_nonce][ciphertext+tag]
"""
import os
from typing import Tuple
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes
from app.config import settings

VERSION_BYTE = b"\x01"

# Static salt — changing this invalidates all previously encrypted envelopes.
_KEK_SALT = b"docuflow-kek-salt-v1-2026"
_KEK_INFO = b"docuflow-envelope-kek"


def _derive_kek(master_secret: str) -> bytes:
    """
    Derive 256-bit Key Encryption Key (KEK) using HKDF-SHA256.

    HKDF is the correct primitive for key derivation (RFC 5869).
    It provides proper domain separation, extraction, and expansion —
    unlike raw SHA-256 which is vulnerable to length-extension and
    provides no key-stretching against weak master secrets.
    """
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=_KEK_SALT,
        info=_KEK_INFO,
    )
    return hkdf.derive(master_secret.encode("utf-8"))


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
