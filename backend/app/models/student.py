"""
DocuFlow AI — Student Verification Models
"""
from datetime import datetime, timezone
from enum import Enum
from sqlalchemy import Column, String, Integer, Float, DateTime, Text, ForeignKey
from app.database import Base


class StudentVerificationStatus(str, Enum):
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"


class StudentVerification(Base):
    __tablename__ = "student_verifications"

    id = Column(String(36), primary_key=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_name = Column(String(255), nullable=False)
    college_name = Column(String(255), nullable=False)
    student_id_number = Column(String(100), nullable=False, index=True)
    graduation_year = Column(Integer, nullable=True)

    # Document storage
    id_card_filename = Column(String(255), nullable=False)
    id_card_path = Column(Text, nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    mime_type = Column(String(100), nullable=False, default="image/jpeg")

    # OCR & AI evaluation
    extracted_text = Column(Text, nullable=True)
    ai_confidence_score = Column(Float, default=0.0)
    detected_keywords = Column(Text, nullable=True)

    # Lifecycle & Audit
    status = Column(String(50), default=StudentVerificationStatus.PENDING_REVIEW.value, nullable=False, index=True)
    rejection_reason = Column(Text, nullable=True)
    reviewed_by = Column(String(100), nullable=True)  # e.g., "AI_AUTO_VERIFIER" or admin id
    valid_until = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
