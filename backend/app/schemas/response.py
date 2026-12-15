"""
ConvertXAI — Standardized API Response Schemas
Provides consistent envelope structure for all API success responses.
"""

from datetime import datetime, timezone
from typing import Generic, Optional, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class SuccessResponse(BaseModel, Generic[T]):
    """Standard success response envelope."""

    status: int = Field(default=200, description="HTTP status code")
    message: str = Field(default="Success", description="Human-readable success message")
    data: Optional[T] = Field(default=None, description="Response payload")
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
        description="ISO 8601 timestamp",
    )


class PaginatedResponse(BaseModel, Generic[T]):
    """Paginated list response envelope."""

    status: int = Field(default=200)
    message: str = Field(default="Success")
    data: list[T] = Field(default_factory=list)
    total: int = Field(default=0, description="Total number of records")
    page: int = Field(default=1, description="Current page number")
    page_size: int = Field(default=20, description="Items per page")
    has_more: bool = Field(default=False, description="Whether more pages exist")
    timestamp: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat(),
    )


class MessageResponse(BaseModel):
    """Simple message-only response."""

    message: str
    status: int = Field(default=200)
