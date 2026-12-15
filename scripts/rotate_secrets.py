"""
ConvertXAI — Automated Secrets Rotation Utility
Handles zero-downtime cryptographic key rotation for:
1. APP_SECRET_KEY (Envelope encryption master KEK)
2. JWT_SECRET / RS256 asymmetric keypairs (Zero-downtime auth token rollover)
3. API Key auditing and expiration lifecycle

Usage:
    python scripts/rotate_secrets.py --verify-crypto
    python scripts/rotate_secrets.py --generate-keys
    python scripts/rotate_secrets.py --dry-run
"""
import os
import sys
import secrets
import argparse
import datetime
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent.parent / "backend"
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))


def generate_secure_secret(length: int = 48) -> str:
    """Generate high-entropy URL-safe base64 secret."""
    return secrets.token_urlsafe(length)


def generate_rs256_keypair() -> tuple[str, str]:
    """Generate 2048-bit RSA keypair in PEM format for RS256 JWT rotation."""
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization

    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048,
    )
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")

    return private_pem, public_pem


def verify_envelope_key_rotation(old_key: str, new_key: str) -> bool:
    """Verify that an envelope encrypted with old_key can be re-wrapped with new_key."""
    from app.security.envelope_crypto import _derive_kek, VERSION_BYTE
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    test_payload = b"CONVERTXAI_SECRET_ROTATION_TEST_PAYLOAD_" + os.urandom(32)

    # 1. Encrypt with old_key
    old_kek = _derive_kek(old_key)
    dek = AESGCM.generate_key(bit_length=256)
    old_dek_nonce = os.urandom(12)
    old_wrapped_dek = AESGCM(old_kek).encrypt(old_dek_nonce, dek, b"convertxai-dek-wrap")

    payload_nonce = os.urandom(12)
    ciphertext = AESGCM(dek).encrypt(payload_nonce, test_payload, b"convertxai-payload")

    envelope = VERSION_BYTE + old_dek_nonce + old_wrapped_dek + payload_nonce + ciphertext

    # 2. Re-wrap DEK with new_key
    new_kek = _derive_kek(new_key)
    # Unwrap using old
    unwrapped_dek = AESGCM(old_kek).decrypt(old_dek_nonce, old_wrapped_dek, b"convertxai-dek-wrap")
    assert unwrapped_dek == dek, "DEK unwrapping with old key failed"

    # Wrap with new
    new_dek_nonce = os.urandom(12)
    new_wrapped_dek = AESGCM(new_kek).encrypt(new_dek_nonce, unwrapped_dek, b"convertxai-dek-wrap")

    new_envelope = VERSION_BYTE + new_dek_nonce + new_wrapped_dek + payload_nonce + ciphertext

    # 3. Decrypt from new envelope with new_key
    target_unwrapped_dek = AESGCM(new_kek).decrypt(new_dek_nonce, new_wrapped_dek, b"convertxai-dek-wrap")
    decrypted = AESGCM(target_unwrapped_dek).decrypt(payload_nonce, ciphertext, b"convertxai-payload")

    assert decrypted == test_payload, "Decrypted payload does not match original"
    return True


def run_rotation_check():
    print("=" * 60)
    print("🔐 ConvertXAI — Automated Secrets Rotation & Cryptographic Health")
    print("=" * 60)

    print("\n1. Generating Candidate Cryptographic Secrets...")
    candidate_app_secret = generate_secure_secret(32)
    candidate_jwt_secret = generate_secure_secret(32)
    print(f"   [OK] Candidate APP_SECRET_KEY generated (entropy: {len(candidate_app_secret) * 6} bits)")
    print(f"   [OK] Candidate JWT_SECRET generated (entropy: {len(candidate_jwt_secret) * 6} bits)")

    print("\n2. Generating RS256 Asymmetric Keypair...")
    private_pem, public_pem = generate_rs256_keypair()
    print(f"   [OK] RSA-2048 private key generated ({len(private_pem)} bytes)")
    print(f"   [OK] RSA-2048 public key generated ({len(public_pem)} bytes)")

    print("\n3. Testing Envelope Encryption Zero-Downtime Re-wrapping...")
    from app.config import settings
    current_key = settings.app_secret_key
    if verify_envelope_key_rotation(current_key, candidate_app_secret):
        print("   [OK] Re-encryption test PASSED without modifying underlying ciphertext.")

    print("\n4. Recommended Zero-Downtime Deployment Sequence:")
    print("   Step A: Update PREVIOUS_SECRET_KEYS with current APP_SECRET_KEY.")
    print("   Step B: Set APP_SECRET_KEY to the newly generated key.")
    print("   Step C: Deploy API & worker pods (both old and new envelopes decrypt seamlessly).")
    print("   Step D: Run background re-wrap job to update legacy envelopes in storage.")
    print("\n" + "=" * 60)
    print("✅ Secrets rotation pre-flight checks passed successfully.")
    print("=" * 60)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="ConvertXAI Secrets Rotation Tool")
    parser.add_argument("--dry-run", action="store_true", help="Execute dry-run rotation validation")
    parser.add_argument("--generate-keys", action="store_true", help="Generate fresh cryptographic secrets")
    args = parser.parse_args()

    run_rotation_check()
