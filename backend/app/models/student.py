"""
ConvertXAI — Student Verification Models
"""

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class StudentVerificationStatus(str, Enum):
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"


class StudentVerification(Base):
    __tablename__ = "student_verifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    student_name: Mapped[str] = mapped_column(String(255), nullable=False)
    college_name: Mapped[str] = mapped_column(String(255), nullable=False)
    student_id_number: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    graduation_year: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # Document storage
    id_card_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    id_card_path: Mapped[str] = mapped_column(Text, nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False, default="image/jpeg")

    # AI evaluation
    extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ai_confidence_score: Mapped[float] = mapped_column(Float, default=0.0)
    detected_keywords: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Lifecycle & Audit
    status: Mapped[str] = mapped_column(
        String(50), default=StudentVerificationStatus.PENDING_REVIEW.value, nullable=False, index=True
    )
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(
        String(100), nullable=True
    )  # e.g., "AI_AUTO_VERIFIER" or admin id
    valid_until: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
