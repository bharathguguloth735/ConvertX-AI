"""
ConvertXAI — Pydantic Schemas for Tool Ratings
"""

from typing import Optional

from pydantic import BaseModel, ConfigDict, field_validator


class SubmitRatingRequest(BaseModel):
    tool_type: str
    category: Optional[str] = None
    stars: int
    comment: Optional[str] = None
    session_id: Optional[str] = None  # guest session tracking

    @field_validator("stars")
    @classmethod
    def validate_stars(cls, v: int) -> int:
        if v < 1 or v > 5:
            raise ValueError("Stars must be between 1 and 5")
        return v

    @field_validator("comment")
    @classmethod
    def validate_comment(cls, v: Optional[str]) -> Optional[str]:
        if v and len(v) > 500:
            raise ValueError("Comment must be at most 500 characters")
        return v

    @field_validator("tool_type")
    @classmethod
    def validate_tool_type(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("tool_type cannot be empty")
        return v[:100]


class RatingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: Optional[str]
    tool_type: str
    category: Optional[str]
    stars: int
    comment: Optional[str]
    created_at: str


class RatingSummaryItem(BaseModel):
    tool_type: str
    avg_stars: float
    total_ratings: int
    star_breakdown: dict  # {1: count, 2: count, ...5: count}


class AdminRatingItem(BaseModel):
    id: str
    user_id: Optional[str]
    username: Optional[str]
    tool_type: str
    category: Optional[str]
    stars: int
    comment: Optional[str]
    session_id: Optional[str]
    created_at: str
