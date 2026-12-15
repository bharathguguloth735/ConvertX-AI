"""ConvertXAI — Security & Defense-in-Depth Package."""

from importlib import import_module
from typing import Any

_EXPORTS = {
    "AuditTrailMiddleware": ("app.security.audit_trail", "AuditTrailMiddleware"),
    "IPAbuseAndGeoGuardMiddleware": ("app.security.abuse_detection", "IPAbuseAndGeoGuardMiddleware"),
    "RateLimiter": ("app.security.rate_limiter", "RateLimiter"),
    "create_access_token": ("app.security.auth", "create_access_token"),
    "create_refresh_token": ("app.security.auth", "create_refresh_token"),
    "decode_token": ("app.security.auth", "decode_token"),
    "decrypt_envelope": ("app.security.envelope_crypto", "decrypt_envelope"),
    "encrypt_envelope": ("app.security.envelope_crypto", "encrypt_envelope"),
    "extract_client_ip": ("app.security.rate_limiter", "extract_client_ip"),
    "get_current_user": ("app.security.dependencies", "get_current_user"),
    "get_current_user_or_guest": ("app.security.dependencies", "get_current_user_or_guest"),
    "get_optional_user": ("app.security.dependencies", "get_optional_user"),
    "hash_password": ("app.security.auth", "hash_password"),
    "is_trusted_proxy": ("app.security.rate_limiter", "is_trusted_proxy"),
    "require_admin": ("app.security.dependencies", "require_admin"),
    "require_verified_email": ("app.security.dependencies", "require_verified_email"),
    "sanitize_email": ("app.security.input_sanitizer", "sanitize_email"),
    "sanitize_filename": ("app.security.file_validation", "sanitize_filename"),
    "sanitize_text": ("app.security.input_sanitizer", "sanitize_text"),
    "verify_password": ("app.security.auth", "verify_password"),
}


def __getattr__(name: str) -> Any:
    if name in _EXPORTS:
        mod_path, attr = _EXPORTS[name]
        return getattr(import_module(mod_path), attr)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = sorted(_EXPORTS.keys())
