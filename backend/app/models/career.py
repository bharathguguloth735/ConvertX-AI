"""
ConvertXAI — Careers, Recruitments & Applicant Verification Models
"""

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class CareerApplicationStatus(str, Enum):
    PENDING_VERIFICATION = "pending_verification"
    SHORTLISTED = "shortlisted"
    VERIFIED = "verified"
    REJECTED = "rejected"
    HIRED = "hired"


class CareerPosting(Base):
    """Represents a department recruitment opening shown on the ConvertXAI Careers portal."""

    __tablename__ = "career_postings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    job_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    location: Mapped[str] = mapped_column(String(120), nullable=False, default="Hyderabad, India (Hybrid)")
    employment_type: Mapped[str] = mapped_column(String(60), nullable=False, default="Full-Time")
    experience_range: Mapped[str] = mapped_column(String(80), nullable=False, default="0-2 Years")

    # Explicit College & Age Eligibility Rules
    eligible_colleges: Mapped[str] = mapped_column(String(255), nullable=False)
    eligible_degrees: Mapped[str] = mapped_column(String(255), nullable=False)
    min_age: Mapped[int] = mapped_column(Integer, nullable=False, default=18)
    max_age: Mapped[int] = mapped_column(Integer, nullable=False, default=28)
    min_tenth_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=60.0)
    min_twelfth_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=60.0)
    min_cgpa: Mapped[float] = mapped_column(Float, nullable=False, default=6.5)

    compensation: Mapped[str] = mapped_column(String(120), nullable=False, default="Competitive Package")
    openings_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    responsibilities_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    requirements_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    skills_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    application_deadline: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class CareerApplication(Base):
    """Represents a 4-step candidate application submitted for Admin verification."""

    __tablename__ = "career_applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    application_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    posting_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("career_postings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    job_code: Mapped[str] = mapped_column(String(40), nullable=False)
    job_title: Mapped[str] = mapped_column(String(200), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, index=True)

    # Step 1: Personal Details
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    phone: Mapped[str] = mapped_column(String(50), nullable=False)
    date_of_birth: Mapped[str] = mapped_column(String(20), nullable=False)
    age_years: Mapped[int] = mapped_column(Integer, nullable=False)
    city_location: Mapped[str] = mapped_column(String(200), nullable=False, default="")

    # Step 2: 10th, 12th & Studied Colleges History
    tenth_school: Mapped[str] = mapped_column(String(255), nullable=False)
    tenth_board: Mapped[str] = mapped_column(String(120), nullable=False, default="State / CBSE / ICSE")
    tenth_year: Mapped[str] = mapped_column(String(10), nullable=False)
    tenth_percentage: Mapped[float] = mapped_column(Float, nullable=False)

    twelfth_college: Mapped[str] = mapped_column(String(255), nullable=False)
    twelfth_stream: Mapped[str] = mapped_column(String(120), nullable=False, default="MPC / Science / Commerce")
    twelfth_year: Mapped[str] = mapped_column(String(10), nullable=False)
    twelfth_percentage: Mapped[float] = mapped_column(Float, nullable=False)

    studied_colleges_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    # Step 3: Present College (B.Tech / Degree / B.Com) & Other Educational Details
    current_program: Mapped[str] = mapped_column(String(100), nullable=False)
    current_college_name: Mapped[str] = mapped_column(String(255), nullable=False)
    specialization: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    graduation_year: Mapped[str] = mapped_column(String(10), nullable=False)
    current_cgpa: Mapped[float] = mapped_column(Float, nullable=False)
    additional_educations_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    # Step 4: Resume Upload, Valid ID Proof & Additional Details
    id_type: Mapped[str] = mapped_column(String(60), nullable=False)
    id_number: Mapped[str] = mapped_column(String(120), nullable=False)
    portfolio_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    cover_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    resume_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    resume_path: Mapped[str] = mapped_column(Text, nullable=False)
    resume_mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    resume_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    resume_extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    id_doc_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    id_doc_path: Mapped[str] = mapped_column(Text, nullable=False)
    id_doc_mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    id_doc_size: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    id_extracted_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    ai_confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    detected_keywords: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Automated Eligibility & Admin Verification
    eligibility_passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    eligibility_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(50), default=CareerApplicationStatus.PENDING_VERIFICATION.value, nullable=False, index=True
    )
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    admin_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    validated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    valid_until: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)

    # Data Protection Act 2023 Consent & Minor Safeguards
    dpdp_consent_given: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dpdp_consent_version: Mapped[str] = mapped_column(String(50), nullable=False, default="2026-DPA-v1")
    dpdp_consent_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    guardian_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    guardian_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )
