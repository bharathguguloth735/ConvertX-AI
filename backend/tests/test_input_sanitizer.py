"""
Tests for ConvertXAI Input Sanitization Module (Security Essential #6).
Verifies HTML/script stripping, Unicode normalization, SQL/Shell pattern detection,
email/username/filename sanitization, and Pydantic field integration.
"""

from app.security.input_sanitizer import (
    SanitizedStr,
    detect_script_injection,
    detect_shell_injection,
    detect_sql_injection,
    normalize_unicode,
    sanitize_email,
    sanitize_filename_input,
    sanitize_text,
    sanitize_username,
    strip_html,
)
from pydantic import BaseModel


def test_normalize_unicode():
    # Zero-width spaces and control chars should be removed
    dirty = "Hello\u200b\u200cWorld\ufeff\x00"
    cleaned = normalize_unicode(dirty)
    assert cleaned == "HelloWorld"


def test_strip_html():
    raw = '<script>alert("xss")</script><b>Hello</b> &amp; welcome!'
    cleaned = strip_html(raw)
    assert "<script>" not in cleaned
    assert "</script>" not in cleaned
    assert "<b>" not in cleaned
    assert 'alert("xss")Hello & welcome!' in cleaned or "Hello & welcome!" in cleaned


def test_detect_script_injection():
    assert detect_script_injection("javascript:alert(1)") is True
    assert detect_script_injection("<img src=x onerror=alert(1)>") is True
    assert detect_script_injection("Hello normal string") is False


def test_detect_sql_injection():
    assert detect_sql_injection("SELECT * FROM users WHERE '1'='1'") is True
    assert detect_sql_injection("admin' --") is True
    assert detect_sql_injection("1; DROP TABLE users;") is True
    assert detect_sql_injection("Just an innocent support query") is False


def test_detect_shell_injection():
    assert detect_shell_injection("$(whoami)") is True
    assert detect_shell_injection("${HOME}") is True
    assert detect_shell_injection("cat /etc/passwd") is False


def test_sanitize_text():
    raw = "  <p>Test <b>content</b> with <script>evil()</script></p>  "
    sanitized = sanitize_text(raw, max_length=50)
    assert "<p>" not in sanitized
    assert "<script>" not in sanitized
    assert sanitized == "Test content with evil()"


def test_sanitize_email():
    assert sanitize_email("  USER+tag@EXAMPLE.COM  ") == "user+tag@example.com"
    assert sanitize_email("user<script>@example.com") == "user@example.com"


def test_sanitize_username():
    assert sanitize_username("  valid_user-123.  ") == "valid_user-123."
    assert sanitize_username("user<script>alert()</script>") == "useralert"


def test_sanitize_filename_input():
    assert sanitize_filename_input("../../../etc/passwd\x00.pdf") == "etcpasswd.pdf"
    assert sanitize_filename_input("<script>myfile.pdf</script>") == "myfile.pdf"


def test_sanitized_str_pydantic():
    class ProfileForm(BaseModel):
        bio: SanitizedStr
        nickname: SanitizedStr

    form = ProfileForm(
        bio="Hello <script>bad()</script> world!",
        nickname="<b>SuperUser</b>",
    )
    assert "<script>" not in form.bio
    assert "<b>" not in form.nickname
    assert form.bio == "Hello bad() world!"
    assert form.nickname == "SuperUser"
