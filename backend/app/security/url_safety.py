"""
ConvertXAI — External URL & Redirect Safety Helpers
Prevents SSRF (cloud metadata, loopback, RFC1918, DNS rebinding, redirect smuggling)
and Open Redirect phishing across webhooks, social downloaders, and payment callbacks.
"""

import ipaddress
import socket
from typing import Iterable, Optional
from urllib.parse import urlparse

from fastapi import HTTPException

_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "metadata.google.internal",
        "metadata",
        "instance-data",
    }
)

_BLOCKED_HOST_SUFFIXES = (
    ".localhost",
    ".local",
    ".internal",
    ".localdomain",
    ".home.arpa",
)


def _is_disallowed_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
        or not ip_obj.is_global
    )


def validate_external_url(
    raw_url: str,
    *,
    allow_http: bool = True,
    resolve_dns: bool = True,
    fail_on_dns_error: bool = False,
) -> str:
    """
    Validate an untrusted outbound URL against SSRF vectors.
    Rejects non-http(s) schemes, embedded userinfo credentials, loopback/private/link-local/
    metadata IPs, internal hostnames, single-label hostnames, and DNS resolutions to private IPs.
    Returns the stripped normalized URL string or raises ValueError.
    """
    cleaned = (raw_url or "").strip()
    if not cleaned or any(ch in cleaned for ch in ("\r", "\n", "\x00")):
        raise ValueError("Invalid URL")

    parsed = urlparse(cleaned)
    allowed_schemes = {"http", "https"} if allow_http else {"https"}
    if parsed.scheme.lower() not in allowed_schemes:
        raise ValueError("Only HTTP(S) URLs are allowed")

    if parsed.username or parsed.password:
        raise ValueError("URL credentials are not permitted")

    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        raise ValueError("URL host is required")

    if host in _BLOCKED_HOSTNAMES or any(host.endswith(suffix) for suffix in _BLOCKED_HOST_SUFFIXES):
        raise ValueError(f"Internal host '{host}' is not permitted")

    try:
        literal_ip = ipaddress.ip_address(host)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_disallowed_ip(literal_ip):
            raise ValueError(f"IP address '{host}' is not permitted")
        return cleaned

    if "." not in host:
        raise ValueError(f"Single-label internal host '{host}' is not permitted")

    if resolve_dns:
        try:
            addr_infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            if fail_on_dns_error:
                raise ValueError(f"Could not resolve host '{host}'") from exc
            return cleaned

        for _, _, _, _, sockaddr in addr_infos:
            ip_str = sockaddr[0]
            try:
                resolved_ip = ipaddress.ip_address(ip_str)
            except ValueError:
                continue
            if _is_disallowed_ip(resolved_ip):
                raise ValueError(f"Host '{host}' resolves to a restricted IP address")

    return cleaned


def validate_safe_redirect_url(
    raw_url: Optional[str],
    default_url: str,
    *,
    frontend_url: Optional[str] = None,
    allowed_origins: Iterable[str] = (),
) -> str:
    """
    Validate a user-supplied redirect target (e.g., checkout success_url / cancel_url)
    so only relative frontend paths or configured trusted origins are accepted.
    """
    if not raw_url or not str(raw_url).strip():
        return default_url

    candidate = str(raw_url).strip()
    if any(ch in candidate for ch in ("\r", "\n", "\x00", "\\")):
        raise HTTPException(status_code=400, detail="Invalid redirect URL")

    base_frontend = (frontend_url or "http://localhost:5175").rstrip("/")
    if candidate.startswith("/") and not candidate.startswith("//"):
        return f"{base_frontend}{candidate}"

    parsed = urlparse(candidate)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Invalid redirect URL origin")

    candidate_origin = (parsed.scheme.lower(), parsed.netloc.lower())
    permitted: set[tuple[str, str]] = set()
    for origin in [base_frontend, *allowed_origins]:
        if origin and origin != "*":
            p = urlparse(str(origin).strip())
            if p.scheme and p.netloc:
                permitted.add((p.scheme.lower(), p.netloc.lower()))

    if candidate_origin not in permitted:
        raise HTTPException(status_code=400, detail="Untrusted redirect URL origin")

    return candidate
