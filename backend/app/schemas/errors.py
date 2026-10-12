"""
DocuFlow AI — Standardized Error Schemas (RFC 7807 Compatible)
Provides consistent JSON error response envelopes across all API endpoints.
"""
from typing import Optional, Any, List
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class FieldValidationError(BaseModel):
    """Detailed validation issue for a specific field."""
    field: str = Field(..., description="Name or path of the offending field")
    message: str = Field(..., description="Human-readable explanation of the validation rule failure")
    input: Optional[Any] = Field(None, description="The invalid input value supplied (if safe to display)")


class ErrorResponse(BaseModel):
    """Uniform API Error Response Envelope."""
    status: int = Field(..., description="HTTP status code (e.g. 400, 404, 422, 500)")
    error_code: str = Field(..., description="Standardized machine-readable error token (e.g. RESOURCE_NOT_FOUND)")
    message: str = Field(..., description="Human-readable description of the error")
    details: Optional[Any] = Field(None, description="Optional nested field errors, validation issues, or context")
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="ISO 8601 UTC timestamp when the error occurred"
    )
    request_id: str = Field(..., description="Unique request tracing identifier for log correlation")
    path: str = Field(..., description="Request path that produced the error")

    model_config = {
        "json_schema_extra": {
            "example": {
                "status": 404,
                "error_code": "RESOURCE_NOT_FOUND",
                "message": "File with ID 'abc-123' does not exist or has expired.",
                "details": None,
                "timestamp": "2026-10-11T12:00:00.000000+00:00",
                "request_id": "862ca5e1-37dc-43b7-a946-e18c5980cc80",
                "path": "/api/files/abc-123"
            }
        }
    }
