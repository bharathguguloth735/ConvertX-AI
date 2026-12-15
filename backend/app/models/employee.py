"""
ConvertXAI — Company Employee Onboarding & Directory Models
"""

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from sqlalchemy import DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class EmployeeStatus(str, Enum):
    ACTIVE = "active"
    ONBOARDING = "onboarding"
    INACTIVE = "inactive"


class EmployeeVerificationStatus(str, Enum):
    UNVERIFIED = "unverified"
    PENDING_REVIEW = "pending_review"
    VERIFIED = "verified"
    REJECTED = "rejected"


class CompanyEmployee(Base):
    """Represents an employee joining or active inside ConvertXAI."""

    __tablename__ = "company_employees"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    employee_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(50), nullable=False, default="")
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Engineering")
    role_title: Mapped[str] = mapped_column(String(120), nullable=False, default="Team Member")
    joining_date: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default=EmployeeStatus.ONBOARDING.value, nullable=False, index=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # Uploaded verification / ID card document metadata
    id_document_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    id_document_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    id_document_mime_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    id_document_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Validation, AI extraction, and Admin validity date (YYYY-MM-DD)
    verification_status: Mapped[str] = mapped_column(
        String(50), default=EmployeeVerificationStatus.UNVERIFIED.value, nullable=False, index=True
    )
    ai_confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    detected_keywords: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    validated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    valid_until: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
