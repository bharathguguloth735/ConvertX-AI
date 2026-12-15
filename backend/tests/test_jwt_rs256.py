import pytest
from app.config import settings
from app.security.auth import create_access_token, decode_token
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa


@pytest.fixture
def rsa_keypair():
    """Generate ephemeral 2048-bit RSA keypair in PEM format for test verification."""
    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048,
    )
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    public_pem = (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("utf-8")
    )

    return private_pem, public_pem


def test_jwt_rs256_asymmetric_signing_and_verification(rsa_keypair):
    private_pem, public_pem = rsa_keypair

    # Save original settings
    orig_alg = settings.jwt_algorithm
    orig_priv = settings.jwt_private_key
    orig_pub = settings.jwt_public_key

    try:
        # Switch to RS256 mode
        settings.jwt_algorithm = "RS256"
        settings.jwt_private_key = private_pem
        settings.jwt_public_key = public_pem

        payload = {"sub": "usr_rs256_test", "role": "pro_user"}
        token = create_access_token(payload)
        assert token is not None

        decoded = decode_token(token)
        assert decoded["sub"] == "usr_rs256_test"
        assert decoded["role"] == "pro_user"
        assert "jti" in decoded
        assert "exp" in decoded

    finally:
        settings.jwt_algorithm = orig_alg
        settings.jwt_private_key = orig_priv
        settings.jwt_public_key = orig_pub


def test_jwt_hs256_backwards_compatibility():
    payload = {"sub": "usr_hs256_test", "role": "user"}
    token = create_access_token(payload)
    decoded = decode_token(token)
    assert decoded["sub"] == "usr_hs256_test"
