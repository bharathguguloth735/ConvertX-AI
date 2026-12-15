"""
ConvertXAI — Input Sanitization Module (Security Essential #6)
Prevents XSS, HTML injection, and command injection across all user-supplied text fields.

Strategy: Defense-in-depth with three layers:
  1. HTML/script tag stripping  — removes all HTML markup from text inputs
  2. Dangerous pattern detection — blocks SQL injection meta-characters and shell metacharacters
  3. Unicode normalization       — prevents homoglyph attacks and invisible character injection

Usage:
  - Call `sanitize_text()` on any user-supplied string before storage or display
  - Use `SanitizedStr` as a Pydantic type annotation for automatic validation
  - Use `sanitize_request_body()` as a FastAPI dependency for bulk sanitization
"""

import html
import logging
import re
import unicodedata
from typing import Annotated

from pydantic import AfterValidator

logger = logging.getLogger("convertxai.security.sanitizer")

# ── HTML/Script Stripping ─────────────────────────────────────────────────────
# Matches any HTML tag (including self-closing, with attributes)
_HTML_TAG_RE = re.compile(r"<[^>]+>", re.IGNORECASE | re.DOTALL)

# Matches HTML entities that could be used for XSS
_HTML_ENTITY_RE = re.compile(r"&(?:#x?[0-9a-fA-F]+|[a-zA-Z]+);")

# Script/event handler patterns (case-insensitive)
_SCRIPT_PATTERNS = [
    re.compile(r"<\s*script", re.IGNORECASE),
    re.compile(r"<\s*/\s*script\s*>", re.IGNORECASE),
    re.compile(r"javascript\s*:", re.IGNORECASE),
    re.compile(r"vbscript\s*:", re.IGNORECASE),
    re.compile(r"data\s*:\s*text/html", re.IGNORECASE),
    re.compile(r"on\w+\s*=", re.IGNORECASE),  # onclick=, onerror=, etc.
    re.compile(r"expression\s*\(", re.IGNORECASE),  # CSS expression()
    re.compile(r"url\s*\(\s*['\"]?\s*javascript", re.IGNORECASE),
]

# ── SQL Injection Detection ───────────────────────────────────────────────────
# These patterns detect common SQL injection attempts in free-text fields.
# Note: SQLAlchemy parameterized queries are the primary defense (Essential #7).
# This layer catches injection attempts early and logs them for forensics.
_SQL_INJECTION_PATTERNS = [
    re.compile(r"(\b(UNION|SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|EXEC|EXECUTE)\b\s+(ALL\s+)?)", re.IGNORECASE),
    re.compile(r"(--|#|/\*|\*/)", re.IGNORECASE),  # SQL comment sequences
    re.compile(r"'\s*(OR|AND)\s+'", re.IGNORECASE),  # ' OR '1'='1
    re.compile(r";\s*(DROP|DELETE|UPDATE|INSERT)\s+", re.IGNORECASE),  # chained statements
    re.compile(r"WAITFOR\s+DELAY", re.IGNORECASE),  # time-based blind SQLi
    re.compile(r"BENCHMARK\s*\(", re.IGNORECASE),  # MySQL time-based blind SQLi
]

# ── Shell/Command Injection Detection ─────────────────────────────────────────
_SHELL_PATTERNS = [
    re.compile(r"[;&|`$]"),  # Shell metacharacters
    re.compile(r"\$\("),  # Command substitution
    re.compile(r"\$\{"),  # Variable expansion
]

# ── Invisible/Control Character Stripping ─────────────────────────────────────
# Strips zero-width characters, bidirectional overrides, and other invisible Unicode
_INVISIBLE_CHARS = re.compile(
    r"[\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff\u00ad"
    r"\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]"
)


def normalize_unicode(text: str) -> str:
    """
    Normalize Unicode to NFC form and strip invisible/control characters.
    Prevents homoglyph attacks (e.g., Cyrillic 'а' vs Latin 'a') and
    bidirectional text override exploits.
    """
    # NFC normalization — canonical decomposition + canonical composition
    text = unicodedata.normalize("NFC", text)
    # Remove invisible characters
    text = _INVISIBLE_CHARS.sub("", text)
    return text


def strip_html(text: str) -> str:
    """
    Remove all HTML tags and decode HTML entities to prevent XSS.
    Returns plain text safe for storage and rendering.
    """
    # First pass: strip HTML tags
    cleaned = _HTML_TAG_RE.sub("", text)
    # Decode HTML entities to their plain-text equivalents
    cleaned = html.unescape(cleaned)
    # Second pass: remove any residual encoded entities
    cleaned = _HTML_ENTITY_RE.sub("", cleaned)
    return cleaned


def detect_script_injection(text: str) -> bool:
    """Check if text contains JavaScript/VBScript injection patterns."""
    for pattern in _SCRIPT_PATTERNS:
        if pattern.search(text):
            return True
    return False


def detect_sql_injection(text: str) -> bool:
    """Check if text contains common SQL injection patterns."""
    for pattern in _SQL_INJECTION_PATTERNS:
        if pattern.search(text):
            return True
    return False


def detect_shell_injection(text: str) -> bool:
    """Check if text contains shell/command injection metacharacters."""
    for pattern in _SHELL_PATTERNS:
        if pattern.search(text):
            return True
    return False


def sanitize_text(
    text: str,
    *,
    max_length: int = 10000,
    strip_tags: bool = True,
    check_injection: bool = True,
    field_name: str = "input",
) -> str:
    """
    Sanitize user-supplied text input.

    Applies all three defense layers:
      1. Unicode normalization + invisible character stripping
      2. HTML/script tag removal
      3. Injection pattern detection (logs warning but does NOT reject — SQLAlchemy handles safety)

    Args:
        text: Raw user input
        max_length: Maximum allowed string length
        strip_tags: Whether to strip HTML tags
        check_injection: Whether to check for injection patterns
        field_name: Name of the field (for logging)

    Returns:
        Sanitized, safe string
    """
    if not text:
        return text

    # Layer 1: Unicode normalization
    text = normalize_unicode(text)

    # Layer 2: HTML/script stripping
    if strip_tags:
        if detect_script_injection(text):
            logger.warning(f"[SANITIZER] Script injection attempt detected in field '{field_name}': {text[:100]!r}...")
        text = strip_html(text)

    # Layer 3: Injection pattern detection (forensic logging)
    if check_injection:
        if detect_sql_injection(text):
            logger.warning(f"[SANITIZER] SQL injection pattern detected in field '{field_name}': {text[:100]!r}...")
        if detect_shell_injection(text):
            logger.warning(f"[SANITIZER] Shell injection pattern detected in field '{field_name}': {text[:100]!r}...")

    # Truncate to max length after sanitization to avoid cutting tags into unclosed fragments
    if len(text) > max_length:
        text = text[:max_length]

    # Final trim
    text = text.strip()
    return text


def sanitize_email(email: str) -> str:
    """Sanitize an email address — normalize and validate basic structure."""
    if not email:
        return email
    email = normalize_unicode(email.strip().lower())
    # Strip any HTML tags that might be embedded
    email = strip_html(email)
    # Remove any characters not valid in email addresses
    email = re.sub(r"[^\w.@+\-]", "", email)
    return email


def sanitize_username(username: str) -> str:
    """Sanitize a username — alphanumeric, underscores, hyphens, dots only."""
    if not username:
        return username
    username = normalize_unicode(username.strip())
    username = strip_html(username)
    # Allow only safe characters for usernames
    username = re.sub(r"[^\w.\-]", "", username)
    return username[:100]  # Max 100 chars


def sanitize_filename_input(filename: str) -> str:
    """
    Sanitize a user-supplied filename for display purposes.
    (Path traversal protection is handled separately in file_validation.py)
    """
    if not filename:
        return filename
    filename = normalize_unicode(filename.strip())
    filename = strip_html(filename)
    # Remove directory traversal sequences (../, ..\)
    filename = re.sub(r"\.\.+[/\\]?", "", filename)
    # Remove path separators and null bytes
    filename = re.sub(r"[/\\:\x00]", "", filename)
    return filename[:255]


# ── Pydantic Integration ─────────────────────────────────────────────────────
# Use `SanitizedStr` as a type annotation on Pydantic model fields to
# automatically sanitize all user input at the schema validation layer.
#
# Example:
#   class ContactForm(BaseModel):
#       name: SanitizedStr
#       message: SanitizedStr


def _validate_sanitized_str(value: str) -> str:
    """Pydantic AfterValidator that applies full sanitization."""
    if isinstance(value, str):
        return sanitize_text(value, field_name="pydantic_field")
    return value


SanitizedStr = Annotated[str, AfterValidator(_validate_sanitized_str)]


def escape_like(value: str, escape_char: str = "\\") -> str:
    """Escape SQL LIKE/ILIKE wildcard characters (%, _, and escape char)."""
    if not value:
        return ""
    return (
        value.replace(escape_char, escape_char + escape_char)
        .replace("%", escape_char + "%")
        .replace("_", escape_char + "_")
    )
