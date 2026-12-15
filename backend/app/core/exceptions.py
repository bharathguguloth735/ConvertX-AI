"""
ConvertXAI — Core Domain Exceptions
Structured exception hierarchy providing explicit status codes, domain error codes,
and forensic metadata for standardized error envelopes.
"""

from typing import Any, Optional


class AppException(Exception):
    """Base application exception for all domain-specific errors."""

    status_code: int = 500
    error_code: str = "INTERNAL_SERVER_ERROR"
    message: str = "An unexpected error occurred."

    def __init__(
        self,
        message: Optional[str] = None,
        error_code: Optional[str] = None,
        status_code: Optional[int] = None,
        details: Optional[Any] = None,
    ):
        super().__init__(message or self.message)
        if message:
            self.message = message
        if error_code:
            self.error_code = error_code
        if status_code:
            self.status_code = status_code
        self.details = details


class ResourceNotFoundException(AppException):
    """Raised when a requested resource (user, file, job, ticket) does not exist."""

    status_code = 404
    error_code = "RESOURCE_NOT_FOUND"
    message = "The requested resource was not found."


class AuthenticationException(AppException):
    """Raised when authentication credentials are missing, invalid, or expired."""

    status_code = 401
    error_code = "AUTHENTICATION_REQUIRED"
    message = "Authentication credentials were not provided or are invalid."


class AuthorizationException(AppException):
    """Raised when an authenticated user lacks permission for the requested action."""

    status_code = 403
    error_code = "PERMISSION_DENIED"
    message = "You do not have permission to perform this action."


class ValidationException(AppException):
    """Raised when client payload fails semantic or business rule validation."""

    status_code = 422
    error_code = "VALIDATION_FAILED"
    message = "The submitted data failed validation rules."


class ConflictException(AppException):
    """Raised when an action conflicts with existing data (e.g., duplicate email/username)."""

    status_code = 409
    error_code = "RESOURCE_CONFLICT"
    message = "The requested operation conflicts with existing data."


class RateLimitExceededException(AppException):
    """Raised when client exceeds designated API request quotas."""

    status_code = 429
    error_code = "RATE_LIMIT_EXCEEDED"
    message = "Too many requests. Please wait before retrying."


class ServiceUnavailableException(AppException):
    """Raised when a required downstream service (Redis, AI provider, S3) is temporarily offline."""

    status_code = 503
    error_code = "SERVICE_UNAVAILABLE"
    message = "A required external service is temporarily unavailable."


class FileProcessingException(AppException):
    """Raised when file parsing, conversion, or compression fails."""

    status_code = 400
    error_code = "FILE_PROCESSING_ERROR"
    message = "Failed to process the uploaded file."
