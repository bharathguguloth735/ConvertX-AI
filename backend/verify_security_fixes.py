"""Quick smoke test for all security fixes."""
from app.security.envelope_crypto import encrypt_envelope, decrypt_envelope, _derive_kek
from app.security.file_validation_hardening import validate_upload_magic_bytes
from app.security.dependencies import require_verified_email
from app.schemas.auth import UpdateProfileRequest
from app.security.auth import create_password_reset_token, decode_password_reset_token

print("=== 1. HKDF KEK Derivation ===")
kek = _derive_kek("test-secret")
assert len(kek) == 32, "KEK must be 32 bytes"
assert _derive_kek("a") != _derive_kek("b"), "Different secrets must produce different KEKs"
print(f"  KEK length: {len(kek)} bytes ✓")
print(f"  Different secrets -> different KEKs ✓")

print("\n=== 2. Envelope Encryption (HKDF) ===")
payload = b"Sensitive document data"
enc = encrypt_envelope(payload)
dec = decrypt_envelope(enc)
assert dec == payload
print(f"  Roundtrip ✓ (payload={len(payload)}B, envelope={len(enc)}B)")

print("\n=== 3. File Validation - Default Deny ===")
# EXE blocked
r = validate_upload_magic_bytes(b"MZ\x90\x00bad exe", "document", "bad.exe")
assert not r["valid"] and r["is_dangerous"], f"EXE must be blocked: {r}"
print(f"  EXE rejected ✓ (dangerous={r['is_dangerous']})")

# HTML blocked
r = validate_upload_magic_bytes(b"<html><head>", "document", "page.html")
assert not r["valid"], f"HTML must be blocked: {r}"
print(f"  HTML rejected ✓")

# PHP blocked
r = validate_upload_magic_bytes(b"<?php echo 'hello'; ?>", "document", "shell.php")
assert not r["valid"] and r["is_dangerous"], f"PHP must be blocked: {r}"
print(f"  PHP rejected ✓ (dangerous={r['is_dangerous']})")

# Unknown bytes now default-deny
r = validate_upload_magic_bytes(b"\x00\x00\xDE\xAD\xBE\xEF unknown", "document", "unknown.bin")
assert not r["valid"], f"Unknown bytes must now be REJECTED (default-deny): {r}"
print(f"  Unknown bytes rejected (default-deny) ✓")

# Valid PDF passes
r = validate_upload_magic_bytes(b"%PDF-1.4 content here", "pdf", "doc.pdf")
assert r["valid"], f"PDF must be valid: {r}"
print(f"  PDF accepted ✓")

# JavaScript: URI in embedded content
r = validate_upload_magic_bytes(b"some data javascript:alert(1)", "document", "xss.txt")
assert not r["valid"], f"Embedded JS must be blocked: {r}"
print(f"  Embedded javascript: blocked ✓")

print("\n=== 4. Password Reset Token JTI ===")
token = create_password_reset_token("user-123", "test@example.com")
payload_decoded = decode_password_reset_token(token)
assert payload_decoded is not None, "Decoded token payload must not be None"
assert "jti" in payload_decoded, "jti must be present in reset token"
assert len(payload_decoded["jti"]) == 32, "jti should be 32 hex chars"
print(f"  JTI present in token ✓ (jti={payload_decoded['jti'][:8]}...)")

# Two tokens must have different JTIs
t2 = create_password_reset_token("user-123", "test@example.com")
p2 = decode_password_reset_token(t2)
assert p2 is not None, "Second decoded token payload must not be None"
assert payload_decoded["jti"] != p2["jti"], "Each token must have unique JTI"
print(f"  Unique JTIs per token ✓")

print("\n=== 5. Avatar URL Validation ===")
from pydantic import ValidationError

# javascript: blocked
try:
    UpdateProfileRequest(avatar_url="javascript:alert(1)")
    assert False, "Should have raised"
except ValidationError:
    print("  javascript: URI blocked ✓")

# data: URI blocked
try:
    UpdateProfileRequest(avatar_url="data:text/html,<script>")
    assert False, "Should have raised"
except ValidationError:
    print("  data: URI blocked ✓")

# Non-HTTP blocked
try:
    UpdateProfileRequest(avatar_url="ftp://evil.com/file")
    assert False, "Should have raised"
except ValidationError:
    print("  Non-HTTPS URI blocked ✓")

# Valid HTTPS URL passes
req = UpdateProfileRequest(avatar_url="https://cdn.example.com/avatar.png")
assert req.avatar_url == "https://cdn.example.com/avatar.png"
print("  Valid HTTPS URL accepted ✓")

# Metadata endpoint blocked (SSRF)
try:
    UpdateProfileRequest(avatar_url="http://169.254.169.254/metadata")
    assert False, "Should have raised"
except ValidationError:
    print("  Cloud metadata SSRF endpoint blocked ✓")

print("\n✅ All security fixes verified successfully!")
