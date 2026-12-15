"""
ConvertXAI — Pydantic Schemas for Support Tickets
"""

from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class SubmitTicketRequest(BaseModel):
    subject: str = Field(..., min_length=3, max_length=255)
    message: str = Field(..., min_length=10, max_length=10000)
    user_name: Optional[str] = Field(None, max_length=200)
    user_email: Optional[EmailStr] = None
    priority: Optional[str] = Field("medium", pattern="^(low|medium|high|urgent)$")
