"""
DocuFlow AI — Pydantic Schemas for Auth
"""
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, field_validator, ConfigDict
import re


class RegisterRequest(BaseModel):
    email: EmailStr
    username: str
    password: str
    full_name: Optional[str] = Field(None, max_length=200)

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        v = v.strip()
        if not re.match(r"^[a-zA-Z0-9_\.\-]{3,50}$", v):
            raise ValueError("Username must be 3-50 characters (letters, numbers, underscores, dots, or hyphens)")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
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


class LoginResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str
    user: UserResponse


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


class RefreshRequest(BaseModel):
    refresh_token: str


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
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one digit")
        return v


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None
    all_devices: bool = False


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(None, max_length=200)
    avatar_url: Optional[str] = Field(None, max_length=500)

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        v = v.strip()
        if not v:
            return None
        # Block dangerous URI schemes
        lower = v.lower()
        for blocked in ("javascript:", "vbscript:", "data:", "file:"):
            if lower.startswith(blocked):
                raise ValueError(f"Avatar URL scheme is not allowed: {blocked}")
        # Must be an absolute HTTP/HTTPS URL
        if not (lower.startswith("http://") or lower.startswith("https://")):
            raise ValueError("Avatar URL must be an absolute https:// URL")
        # Block cloud metadata endpoints (SSRF protection)
        import re
        _BLOCKED_HOSTS = re.compile(
            r"(169\.254\.169\.254|metadata\.google\.internal|localhost|127\.0\.0\.1|::1)",
            re.IGNORECASE,
        )
        if _BLOCKED_HOSTS.search(v):
            raise ValueError("Avatar URL points to a blocked host")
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
        if not re.search(r"\d", v):
            raise ValueError("New password must contain at least one digit")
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
    conversions_used: int
    conversions_limit: int
    total_files: int
    files_by_type: dict[str, int]
    max_file_size_bytes: Optional[int] = None
    batch_zip_processing: Optional[bool] = None
    rest_api_access: Optional[bool] = None
