"""
ConvertXAI — Pydantic Schemas for Auth
"""

import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _validate_username_format(v: str) -> str:
    """Enforce consistent username format across registration and profile updates."""
    cleaned = v.strip()
    if not re.match(r"^[a-zA-Z0-9_\.\-]{3,50}$", cleaned):
        raise ValueError("Username must be 3-50 characters (letters, numbers, underscores, dots, or hyphens)")
    return cleaned


class RegisterRequest(BaseModel):
    email: EmailStr
    username: str
    password: str
    full_name: Optional[str] = Field(None, max_length=200)
    dpdp_consent: Optional[bool] = None
    consent_version: Optional[str] = Field("2026-DPDP-v1", max_length=50)
    analytics_consent: bool = False
    marketing_consent: bool = False
    age_group: str = Field("adult", max_length=40)
    guardian_name: Optional[str] = Field(None, max_length=200)
    guardian_email: Optional[EmailStr] = None
    guardian_consent: bool = False

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        return _validate_username_format(v)

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>_\-\+=/\\\[\]~`]", v):
            raise ValueError("Password must contain at least one special character")
        return v


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    username: str
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    role: str
    plan: str
    is_active: bool
    is_email_verified: bool
    storage_used_bytes: int
    ai_requests_used: int
    conversions_used: int
    dpdp_consent_given: bool = False
    dpdp_consent_version: Optional[str] = None
    analytics_consent: bool = False
    marketing_consent: bool = False
    ai_processing_consent: bool = True
    age_confirmed_18_plus: bool = True
    is_minor_account: bool = False
    guardian_consent_verified: bool = False
    ai_credits_limit: Optional[int] = None
    ai_credits_remaining: Optional[int] = None
    session_unlimited: Optional[bool] = None
    session_timeout_seconds: Optional[int] = None
    session_timeout_label: Optional[str] = None
    session_expires_at: Optional[str] = None

    @classmethod
    def model_validate(cls, obj, *args, **kwargs):
        instance = super().model_validate(obj, *args, **kwargs)
        from app.security.plan_limits import get_plan_rules, get_session_policy

        if instance.role == "admin":
            instance.ai_credits_limit = -1
            instance.ai_credits_remaining = -1
        else:
            rules = get_plan_rules(instance.plan)
            limit = int(rules.get("ai_requests_per_month", 20))
            instance.ai_credits_limit = limit
            instance.ai_credits_remaining = -1 if limit == -1 else max(0, limit - int(instance.ai_requests_used or 0))

        policy = get_session_policy(instance.role, instance.plan)
        instance.session_unlimited = bool(policy["session_unlimited"])
        instance.session_timeout_seconds = policy["session_ttl_seconds"]
        instance.session_timeout_label = policy["session_label"]
        if instance.session_unlimited:
            instance.session_expires_at = None
        return instance


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str
    session_expires_at: Optional[str] = None
    session_unlimited: bool = False
    session_timeout_seconds: Optional[int] = None
    session_timeout_label: Optional[str] = None
    user: UserResponse


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


class RefreshRequest(BaseModel):
    refresh_token: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>_\-\+=/\\\[\]~`]", v):
            raise ValueError("Password must contain at least one special character")
        return v


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None
    all_devices: bool = False


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(None, max_length=200)
    username: Optional[str] = Field(None, min_length=3, max_length=50)
    avatar_url: Optional[str] = Field(None, max_length=500)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return _validate_username_format(v)

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        v = v.strip()
        if not v:
            return None
        lower = v.lower()

        # Block all dangerous URI schemes
        for blocked in ("javascript:", "vbscript:", "data:", "file:", "ftp:", "blob:"):
            if lower.startswith(blocked):
                raise ValueError(f"Avatar URL scheme '{blocked}' is not allowed.")

        import re

        # Allow curated static preset paths and uploaded avatar API paths
        if re.fullmatch(r"/avatars/[a-zA-Z0-9_-]+\.(?:svg|png|jpg|jpeg|webp)", v):
            return v
        if re.fullmatch(r"/api/auth/avatars/[a-zA-Z0-9._-]+\.(?:png|jpg|jpeg|webp)", v):
            return v

        # Enforce HTTPS-only for external URLs (HTTP is a downgrade risk and allows MITM)
        if not lower.startswith("https://"):
            raise ValueError("Avatar URL must start with https:// or use a built-in/uploaded avatar")

        # Block internal / cloud metadata SSRF targets
        _BLOCKED_HOSTS = re.compile(
            r"("
            r"169\.254\.169\.254"  # AWS / GCP / Azure IMDS
            r"|metadata\.google\.internal"  # GCP metadata
            r"|fd00:ec2::"  # AWS IPv6 IMDS
            r"|100\.100\.100\.200"  # Alibaba Cloud IMDS
            r"|localhost"
            r"|127\.\d+\.\d+\.\d+"  # IPv4 loopback
            r"|::1"  # IPv6 loopback
            r"|10\.\d+\.\d+\.\d+"  # RFC-1918 10.x
            r"|192\.168\.\d+\.\d+"  # RFC-1918 192.168.x
            r"|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+"  # RFC-1918 172.16-31
            r")",
            re.IGNORECASE,
        )
        if _BLOCKED_HOSTS.search(v):
            raise ValueError("Avatar URL points to a blocked or internal host.")
        return v


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("New password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("New password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("New password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("New password must contain at least one digit")
        if not re.search(r"[!@#$%^&*(),.?\":{}|<>_\-\+=/\\\[\]~`]", v):
            raise ValueError("New password must contain at least one special character")
        return v


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class UserUsageResponse(BaseModel):
    plan: str
    role: str
    storage_used_bytes: int
    storage_limit_bytes: int
    ai_requests_used: int
    ai_requests_limit: int
    ai_credits_used: Optional[int] = None
    ai_credits_limit: Optional[int] = None
    ai_credits_remaining: Optional[int] = None
    ai_credits_unlimited: Optional[bool] = None
    conversions_used: int
    conversions_limit: int
    total_files: int
    files_by_type: dict[str, int]
    files_by_type_bytes: dict[str, int] = {}
    max_file_size_bytes: Optional[int] = None
    batch_zip_processing: Optional[bool] = None
    rest_api_access: Optional[bool] = None
