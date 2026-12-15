"""ConvertXAI — Pydantic Request/Response Schemas Package."""

from .auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginResponse,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    TokenResponse,
    UpdateProfileRequest,
    UserResponse,
    UserUsageResponse,
)
from .errors import ErrorResponse, FieldValidationError
from .rating import AdminRatingItem, RatingResponse, RatingSummaryItem, SubmitRatingRequest
from .response import MessageResponse, PaginatedResponse, SuccessResponse
from .social import (
    AnalyzeURLRequest,
    AnalyzeURLResponse,
    DownloadMediaRequest,
    DownloadMediaResponse,
    MediaOptionSchema,
    SocialMediaHistoryItem,
    SocialMediaHistoryResponse,
    ValidateURLRequest,
    ValidateURLResponse,
)
from .support import SubmitTicketRequest

__all__ = [
    "AdminRatingItem",
    "AnalyzeURLRequest",
    "AnalyzeURLResponse",
    "ChangePasswordRequest",
    "DownloadMediaRequest",
    "DownloadMediaResponse",
    "ErrorResponse",
    "FieldValidationError",
    "ForgotPasswordRequest",
    "LoginResponse",
    "LogoutRequest",
    "MediaOptionSchema",
    "MessageResponse",
    "PaginatedResponse",
    "RatingResponse",
    "RatingSummaryItem",
    "RefreshRequest",
    "RegisterRequest",
    "ResendVerificationRequest",
    "ResetPasswordRequest",
    "SocialMediaHistoryItem",
    "SocialMediaHistoryResponse",
    "SubmitRatingRequest",
    "SubmitTicketRequest",
    "SuccessResponse",
    "TokenResponse",
    "UpdateProfileRequest",
    "UserResponse",
    "UserUsageResponse",
    "ValidateURLRequest",
    "ValidateURLResponse",
]
