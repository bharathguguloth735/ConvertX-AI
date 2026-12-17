"""
ConvertXAI — Student Program & ID Verification Router
Handles student verification upload, scanning status, and student discount eligibility.
"""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.models.student import StudentVerification, StudentVerificationStatus
from app.security.dependencies import get_current_user
from app.services.dependencies import get_storage_service, get_student_verification_service
from app.services.storage.storage_service import StorageProvider
from app.services.student.student_verification_service import StudentVerificationService

router = APIRouter(prefix="/api/student", tags=["Student Program"])

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg", "application/pdf"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


from app.security.dependencies import enforce_student_dpdp_consent


@router.post("/verify-id")
async def upload_student_id(
    file: UploadFile = File(...),
    student_name: str = Form(...),
    college_name: str = Form(...),
    student_id_number: str = Form(...),
    graduation_year: Optional[int] = Form(None),
    _dpdp: None = Depends(enforce_student_dpdp_consent),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    verification_service: StudentVerificationService = Depends(get_student_verification_service),
):
    """
    Upload a student ID card, run real-time extraction & validation,
    and assess eligibility for the ₹99 Student Plan.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    content_type = file.content_type or "application/octet-stream"
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported format. Please upload a clear image (JPEG, PNG, WebP) or PDF of your student ID card.",
        )

    file_bytes = await file.read()
    from app.security.file_validation_hardening import detect_mime_from_magic_bytes

    detected_mime, is_dangerous = detect_mime_from_magic_bytes(file_bytes[:512])
    if is_dangerous or detected_mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Invalid or unsafe file content. Please upload a clear JPEG, PNG, WebP, or PDF student ID card.",
        )
    content_type = detected_mime
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="Student ID file exceeds 10MB limit")
    if len(file_bytes) < 100:
        raise HTTPException(status_code=400, detail="Uploaded file is empty or corrupted")

    result = await verification_service.process_student_id_upload(
        db=db,
        user_id=current_user.id,
        student_name=student_name.strip(),
        college_name=college_name.strip(),
        student_id_number=student_id_number.strip(),
        graduation_year=graduation_year,
        file_bytes=file_bytes,
        filename=file.filename,
        mime_type=content_type,
    )

    if not result.get("success"):
        raise HTTPException(status_code=400, detail=result.get("message", "Verification failed"))

    return result


@router.get("/status")
async def get_student_status(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    verification_service: StudentVerificationService = Depends(get_student_verification_service),
):
    """Check the user's student verification status and ₹99 Student Plan pricing eligibility."""
    verification = await verification_service.get_user_verification(db, current_user.id)

    if not verification:
        return {
            "verified": False,
            "status": "not_submitted",
            "is_eligible_for_9_rupees": False,
            "is_eligible_for_student_pricing": False,
            "current_plan": current_user.plan,
            "student_price": 499.0,
            "discounted_price": 99.0,
        }

    is_approved = verification.status == StudentVerificationStatus.APPROVED.value
    is_pending = verification.status == StudentVerificationStatus.PENDING_REVIEW.value
    status_message = (
        "Student ID approved! You can now subscribe to the ₹99 Student Plan."
        if is_approved
        else (
            "Your Student ID application is pending Admin review. Please wait 2 to 4 hours and continue using your Free plan until approved."
            if is_pending
            else (verification.rejection_reason or "Student ID verification was rejected by Admin.")
        )
    )
    return {
        "verified": is_approved,
        "status": verification.status,
        "is_eligible_for_9_rupees": is_approved,
        "is_eligible_for_student_pricing": is_approved,
        "current_plan": current_user.plan,
        "student_price": 99.0 if is_approved else 499.0,
        "discounted_price": 99.0,
        "message": status_message,
        "verification_details": {
            "id": verification.id,
            "student_name": verification.student_name,
            "college_name": verification.college_name,
            "student_id_number": verification.student_id_number,
            "graduation_year": verification.graduation_year,
            "ai_confidence": verification.ai_confidence_score,
            "rejection_reason": verification.rejection_reason,
            "valid_until": verification.valid_until.isoformat() if verification.valid_until else None,
            "created_at": verification.created_at.isoformat() if verification.created_at else None,
        },
    }


@router.get("/id-card/{verification_id}")
async def get_student_id_card_document(
    verification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    storage_service: StorageProvider = Depends(get_storage_service),
):
    """View/Download the uploaded student ID card image (Restricted to owner or Admin)."""
    stmt = select(StudentVerification).where(StudentVerification.id == verification_id)
    res = await db.execute(stmt)
    record = res.scalars().first()

    if not record:
        raise HTTPException(status_code=404, detail="Student verification record not found")

    # Access control: Must be owner or admin
    if record.user_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Forbidden: You cannot access this student ID card")

    try:
        data = await storage_service.download(record.id_card_path)
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"File could not be retrieved: {e}")

    from app.security.file_validation import build_safe_document_response

    return build_safe_document_response(
        data,
        record.id_card_filename,
        record.mime_type,
        default_filename="student-id",
    )
