"""
ConvertXAI — Employee Onboarding, Validation & Directory Service
Shared normalization, auto-ID generation (CXAI-EMP-XXX), ID document upload & AI text scoring,
validity date management, and CRUD persistence.
"""

import json
import logging
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.employee import CompanyEmployee, EmployeeStatus, EmployeeVerificationStatus
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.employees")

EMPLOYEE_ID_PREFIX = "CXAI-EMP-"
EMPLOYEE_ID_REGEX = re.compile(r"^[A-Z0-9][A-Z0-9_-]{1,48}$")
PREFIX_NUM_REGEX = re.compile(r"^CXAI-EMP-(\d+)$")
VALID_STATUSES = {s.value for s in EmployeeStatus}
VALID_VERIFICATION_STATUSES = {s.value for s in EmployeeVerificationStatus}

ALLOWED_EMPLOYEE_DOC_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
}
ALLOWED_EMPLOYEE_DOC_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
MAX_EMPLOYEE_DOC_SIZE = 10 * 1024 * 1024  # 10 MB

WORK_KEYWORDS = [
    "convertxai",
    "employee",
    "employment",
    "identity",
    "id card",
    "staff",
    "offer",
    "joining",
    "appointment",
    "department",
    "designation",
    "company",
    "authorized",
    "badge",
    "human resources",
]

VALIDITY_KEYWORDS = [
    "valid",
    "valid until",
    "expires",
    "expiry",
    "issued",
    "effective",
    "2025",
    "2026",
    "2027",
    "2028",
    "2029",
    "2030",
]


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _today_utc() -> date:
    return datetime.now(timezone.utc).date()


def normalize_full_name(raw_name: str) -> str:
    """Collapse redundant spaces and verify name has at least 2 characters."""
    cleaned = " ".join((raw_name or "").split())
    if len(cleaned) < 2:
        raise HTTPException(status_code=400, detail="Employee full name must be at least 2 characters.")
    return cleaned


def normalize_email(raw_email: str) -> str:
    """Trim and lowercase email for consistent unique storage."""
    cleaned = (raw_email or "").strip().lower()
    if "@" not in cleaned or len(cleaned) < 5:
        raise HTTPException(status_code=400, detail="Please enter a valid employee email address.")
    return cleaned


def normalize_phone(raw_phone: str) -> str:
    """Validate and trim phone number containing 7 to 20 digits."""
    cleaned = " ".join((raw_phone or "").split())
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) < 7 or len(digits) > 20:
        raise HTTPException(status_code=400, detail="Please enter a valid phone number (7 to 20 digits).")
    return cleaned


def normalize_employee_id(raw_id: Optional[str]) -> Optional[str]:
    """Normalize custom Employee ID to uppercase, returning None when omitted/blank."""
    if raw_id is None:
        return None
    cleaned = raw_id.strip().upper()
    if not cleaned:
        return None
    if not EMPLOYEE_ID_REGEX.match(cleaned):
        raise HTTPException(
            status_code=400,
            detail="Employee ID must be 2-49 characters using letters, numbers, hyphens, or underscores.",
        )
    return cleaned


def normalize_joining_date(raw_date: Optional[str]) -> str:
    """Validate ISO YYYY-MM-DD joining date or default to today UTC."""
    if raw_date is None or not raw_date.strip():
        return _today_utc().isoformat()
    cleaned = raw_date.strip()
    try:
        parsed = date.fromisoformat(cleaned)
    except ValueError:
        raise HTTPException(status_code=400, detail="Joining date must use YYYY-MM-DD format.")
    return parsed.isoformat()


def normalize_valid_until(raw_date: Optional[str]) -> Optional[str]:
    """Validate optional ISO YYYY-MM-DD validity expiration date."""
    if raw_date is None or not raw_date.strip():
        return None
    cleaned = raw_date.strip()
    try:
        parsed = date.fromisoformat(cleaned)
    except ValueError:
        raise HTTPException(status_code=400, detail="Valid until date must use YYYY-MM-DD format.")
    return parsed.isoformat()


def normalize_status(raw_status: Optional[str], default: str) -> str:
    """Validate employment lifecycle status against allowed values."""
    if raw_status is None or not raw_status.strip():
        return default
    cleaned = raw_status.strip().lower()
    if cleaned not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid employee status '{cleaned}'. Must be one of: active, onboarding, inactive.",
        )
    return cleaned


def normalize_verification_status(raw_status: Optional[str], default: str) -> str:
    """Validate employee verification status against allowed values."""
    if raw_status is None or not raw_status.strip():
        return default
    cleaned = raw_status.strip().lower()
    if cleaned not in VALID_VERIFICATION_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid verification status '{cleaned}'. "
                "Must be one of: unverified, pending_review, verified, rejected."
            ),
        )
    return cleaned


def default_valid_until_iso(days: int = 365) -> str:
    """Return an ISO date string N days in the future."""
    return (_today_utc() + timedelta(days=days)).isoformat()


def compute_validity_metadata(emp: CompanyEmployee) -> Dict[str, Any]:
    """Compute effective verification status, expiration state, and days remaining."""
    today = _today_utc()
    is_expired = False
    days_until_expiry: Optional[int] = None

    if emp.valid_until:
        try:
            valid_date = date.fromisoformat(emp.valid_until)
            days_until_expiry = (valid_date - today).days
            is_expired = days_until_expiry < 0
        except ValueError:
            days_until_expiry = None
            is_expired = False

    raw_ver = (emp.verification_status or EmployeeVerificationStatus.UNVERIFIED.value).lower()
    effective_ver = "expired" if (raw_ver == EmployeeVerificationStatus.VERIFIED.value and is_expired) else raw_ver
    is_valid = bool(
        emp.status != EmployeeStatus.INACTIVE.value
        and effective_ver == EmployeeVerificationStatus.VERIFIED.value
        and not is_expired
    )
    return {
        "effective_verification_status": effective_ver,
        "raw_verification_status": raw_ver,
        "is_expired": is_expired,
        "days_until_expiry": days_until_expiry,
        "is_valid": is_valid,
    }


def _parse_keywords(raw_json: Optional[str]) -> List[str]:
    if not raw_json:
        return []
    try:
        parsed = json.loads(raw_json)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def serialize_employee(emp: CompanyEmployee) -> Dict[str, Any]:
    """Serialize CompanyEmployee ORM object cleanly for Admin API responses."""
    validity = compute_validity_metadata(emp)
    return {
        "id": emp.id,
        "employee_id": emp.employee_id,
        "full_name": emp.full_name,
        "email": emp.email,
        "phone": emp.phone,
        "department": emp.department,
        "role_title": emp.role_title,
        "joining_date": emp.joining_date,
        "status": emp.status,
        "notes": emp.notes,
        "created_by": emp.created_by,
        "has_document": bool(emp.id_document_path),
        "id_document_filename": emp.id_document_filename,
        "id_document_mime_type": emp.id_document_mime_type,
        "id_document_size": int(emp.id_document_size or 0),
        "verification_status": validity["effective_verification_status"],
        "raw_verification_status": validity["raw_verification_status"],
        "is_valid": validity["is_valid"],
        "is_expired": validity["is_expired"],
        "days_until_expiry": validity["days_until_expiry"],
        "valid_until": emp.valid_until,
        "ai_confidence_score": round(float(emp.ai_confidence_score or 0.0), 2),
        "detected_keywords": _parse_keywords(emp.detected_keywords),
        "extracted_text": (emp.extracted_text or "")[:1000] if emp.extracted_text else None,
        "rejection_reason": emp.rejection_reason,
        "reviewed_by": emp.reviewed_by,
        "validated_at": emp.validated_at.isoformat() if emp.validated_at else None,
        "created_at": emp.created_at.isoformat() if emp.created_at else None,
        "updated_at": emp.updated_at.isoformat() if emp.updated_at else None,
    }


def serialize_public_validation(emp: CompanyEmployee) -> Dict[str, Any]:
    """Serialize non-PII public validation badge state for GET /api/employees/validate."""
    validity = compute_validity_metadata(emp)
    return {
        "found": True,
        "valid": validity["is_valid"],
        "employee_id": emp.employee_id,
        "full_name": emp.full_name,
        "department": emp.department,
        "role_title": emp.role_title,
        "joining_date": emp.joining_date,
        "status": emp.status,
        "verification_status": validity["effective_verification_status"],
        "valid_until": emp.valid_until,
        "is_expired": validity["is_expired"],
        "days_until_expiry": validity["days_until_expiry"],
        "has_document": bool(emp.id_document_path),
        "id_document_filename": emp.id_document_filename,
        "ai_confidence_score": round(float(emp.ai_confidence_score or 0.0), 2),
        "reviewed_by": emp.reviewed_by,
        "validated_at": emp.validated_at.isoformat() if emp.validated_at else None,
        "rejection_reason": emp.rejection_reason,
    }


async def generate_next_employee_id(db: AsyncSession) -> str:
    """Compute the next sequential formatted ID (e.g. CXAI-EMP-001)."""
    result = await db.execute(select(CompanyEmployee.employee_id))
    existing_ids = {row[0].upper() for row in result.all() if row[0]}

    max_num = 0
    for emp_id in existing_ids:
        match = PREFIX_NUM_REGEX.match(emp_id)
        if match:
            max_num = max(max_num, int(match.group(1)))

    candidate_num = max_num + 1
    while f"{EMPLOYEE_ID_PREFIX}{candidate_num:03d}" in existing_ids:
        candidate_num += 1
    return f"{EMPLOYEE_ID_PREFIX}{candidate_num:03d}"


def _clean_match_text(val: str) -> str:
    return re.sub(r"[^\w\s]", " ", (val or "").lower()).strip()


def _has_valid_image_header(file_bytes: bytes) -> bool:
    return (
        file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        or file_bytes.startswith(b"\xff\xd8\xff")
        or (file_bytes.startswith(b"RIFF") and len(file_bytes) >= 12 and file_bytes[8:12] == b"WEBP")
    )


def extract_document_text(file_bytes: bytes, filename: str, mime_type: str) -> str:
    """Extract readable text from PDF ID documents and verify image readability cleanly."""
    is_pdf = mime_type == "application/pdf" or filename.lower().endswith(".pdf")
    if is_pdf:
        try:
            import fitz

            doc = fitz.open(stream=file_bytes, filetype="pdf")
            text = " ".join(page.get_text() for page in doc)
            doc.close()
            return text.strip()
        except Exception as exc:
            logger.warning(f"PDF text extraction failed for employee document '{filename}': {exc}")
            return ""

    # Verify image via Pillow when decodable, or valid binary magic bytes; run OCR if pytesseract available.
    try:
        import io

        from PIL import Image

        with Image.open(io.BytesIO(file_bytes)) as img:
            img.verify()
        try:
            import pytesseract  # type: ignore

            with Image.open(io.BytesIO(file_bytes)) as img_ocr:
                return pytesseract.image_to_string(img_ocr).strip()
        except Exception:
            return ""
    except Exception as exc:
        if _has_valid_image_header(file_bytes):
            return ""
        logger.warning(f"Image verification failed for employee document '{filename}': {exc}")
        raise HTTPException(
            status_code=400,
            detail="Uploaded image appears corrupted or unreadable. Please upload a valid PNG, JPG, WebP, or PDF.",
        )


def evaluate_employee_document_text(
    extracted_text: str,
    full_name: str,
    employee_id: str,
    department: str,
    role_title: str,
) -> Tuple[float, List[str]]:
    """Score uploaded document text against employee identity metadata (0.0 - 1.0)."""
    normalized_text = _clean_match_text(extracted_text)
    if not normalized_text:
        return 0.0, []

    detected: List[str] = []
    score = 0.0

    work_matches = [kw for kw in WORK_KEYWORDS if kw in normalized_text]
    if work_matches:
        detected.extend(work_matches)
        score += min(35.0, len(work_matches) * 10.0)

    valid_matches = [kw for kw in VALIDITY_KEYWORDS if kw in normalized_text]
    if valid_matches:
        detected.extend(valid_matches)
        score += min(10.0, len(valid_matches) * 5.0)

    name_tokens = [tok for tok in _clean_match_text(full_name).split() if len(tok) > 2]
    matched_names = [tok for tok in name_tokens if tok in normalized_text]
    if name_tokens and matched_names:
        score += (len(matched_names) / len(name_tokens)) * 25.0
        detected.append(f"name_match:{','.join(matched_names)}")

    compact_id = re.sub(r"[\s\-_]", "", employee_id.lower())
    compact_text = re.sub(r"[\s\-_]", "", normalized_text)
    if compact_id and len(compact_id) >= 3 and compact_id in compact_text:
        score += 20.0
        detected.append(f"id_match:{employee_id}")

    role_tokens = [tok for tok in _clean_match_text(f"{department} {role_title}").split() if len(tok) > 2]
    matched_role = [tok for tok in role_tokens if tok in normalized_text]
    if role_tokens and matched_role:
        score += min(10.0, (len(matched_role) / len(role_tokens)) * 10.0)
        detected.append(f"role_match:{','.join(matched_role)}")

    return round(min(1.0, score / 100.0), 2), sorted(set(detected))


async def process_employee_document_upload(
    db: AsyncSession,
    record: CompanyEmployee,
    *,
    file_bytes: bytes,
    filename: str,
    mime_type: str,
    uploaded_by: str,
    auto_verify: bool = False,
    valid_until: Optional[str] = None,
) -> CompanyEmployee:
    """Validate, store, and score an uploaded employee ID / verification document."""
    ext = Path(filename or "").suffix.lower()
    normalized_mime = (mime_type or "").split(";")[0].strip().lower()
    if normalized_mime not in ALLOWED_EMPLOYEE_DOC_MIME_TYPES and ext not in ALLOWED_EMPLOYEE_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported format. Please upload a PNG, JPG, WebP image or PDF document.",
        )

    if not file_bytes or len(file_bytes) < 16:
        raise HTTPException(status_code=400, detail="Uploaded document is empty or corrupted.")
    if len(file_bytes) > MAX_EMPLOYEE_DOC_SIZE:
        raise HTTPException(status_code=400, detail="Employee ID document exceeds the 10MB limit.")

    from app.security.file_validation_hardening import detect_mime_from_magic_bytes

    detected_mime, is_dangerous = detect_mime_from_magic_bytes(file_bytes[:512])
    if is_dangerous:
        raise HTTPException(status_code=400, detail="Uploaded document failed security content validation.")

    effective_mime = (
        detected_mime
        if detected_mime in ALLOWED_EMPLOYEE_DOC_MIME_TYPES
        else (
            normalized_mime
            if normalized_mime in ALLOWED_EMPLOYEE_DOC_MIME_TYPES
            else ("application/pdf" if ext == ".pdf" else "image/png")
        )
    )
    safe_filename = Path(filename or f"{record.employee_id}{ext or '.bin'}").name

    extracted_text = extract_document_text(file_bytes, safe_filename, effective_mime)
    confidence, keywords = evaluate_employee_document_text(
        extracted_text=extracted_text,
        full_name=record.full_name,
        employee_id=record.employee_id,
        department=record.department,
        role_title=record.role_title,
    )

    storage_path = generate_storage_path(
        user_id=record.id,
        filename=safe_filename,
        subfolder="employee_ids",
    )
    old_path = record.id_document_path
    await storage.upload(file_bytes=file_bytes, path=storage_path, content_type=effective_mime)
    if old_path and old_path != storage_path:
        try:
            await storage.delete(old_path)
        except Exception:
            pass

    now = _utcnow_naive()
    resolved_valid_until = normalize_valid_until(valid_until)

    record.id_document_filename = safe_filename
    record.id_document_path = storage_path
    record.id_document_mime_type = effective_mime
    record.id_document_size = len(file_bytes)
    record.extracted_text = extracted_text[:4000] if extracted_text else None
    record.ai_confidence_score = confidence
    record.detected_keywords = json.dumps(keywords)
    record.rejection_reason = None

    if auto_verify:
        record.verification_status = EmployeeVerificationStatus.VERIFIED.value
        record.reviewed_by = uploaded_by
        record.validated_at = now
        if resolved_valid_until:
            record.valid_until = resolved_valid_until
        elif not record.valid_until or record.valid_until < _today_utc().isoformat():
            record.valid_until = default_valid_until_iso(365)
        if record.status == EmployeeStatus.ONBOARDING.value:
            record.status = EmployeeStatus.ACTIVE.value
    elif confidence >= 0.55:
        record.verification_status = EmployeeVerificationStatus.VERIFIED.value
        record.reviewed_by = "AI_AUTO_VERIFIER"
        record.validated_at = now
        if resolved_valid_until:
            record.valid_until = resolved_valid_until
        elif not record.valid_until or record.valid_until < _today_utc().isoformat():
            record.valid_until = default_valid_until_iso(365)
    else:
        record.verification_status = EmployeeVerificationStatus.PENDING_REVIEW.value
        record.reviewed_by = "PENDING_ADMIN_REVIEW"
        if resolved_valid_until:
            record.valid_until = resolved_valid_until

    record.updated_at = now
    await db.flush()
    return record


def apply_employee_validation(
    record: CompanyEmployee,
    *,
    action: str,
    valid_until: Optional[str] = None,
    reason: Optional[str] = None,
    reviewer: str,
    activate_employee: bool = True,
) -> CompanyEmployee:
    """Apply Admin approval, rejection, validity date assignment, or expiration."""
    clean_action = (action or "").strip().lower()
    now = _utcnow_naive()
    parsed_valid_until = normalize_valid_until(valid_until) if valid_until and valid_until.strip() else None

    if clean_action == "approve":
        today_iso = _today_utc().isoformat()
        if parsed_valid_until and parsed_valid_until < today_iso:
            raise HTTPException(
                status_code=400,
                detail="Valid Until date cannot be in the past when approving an Employee ID. Choose today or a future date.",
            )
        record.verification_status = EmployeeVerificationStatus.VERIFIED.value
        record.reviewed_by = reviewer
        record.validated_at = now
        record.rejection_reason = None
        if parsed_valid_until:
            record.valid_until = parsed_valid_until
        else:
            if not record.valid_until or record.valid_until < today_iso:
                record.valid_until = default_valid_until_iso(365)
        if activate_employee and record.status == EmployeeStatus.ONBOARDING.value:
            record.status = EmployeeStatus.ACTIVE.value
    elif clean_action == "reject":
        record.verification_status = EmployeeVerificationStatus.REJECTED.value
        record.reviewed_by = reviewer
        record.validated_at = now
        record.rejection_reason = (reason or "Employee ID document rejected by administrator.").strip()
        if valid_until is not None and not valid_until.strip():
            record.valid_until = None
    elif clean_action == "expire":
        record.verification_status = EmployeeVerificationStatus.VERIFIED.value
        record.reviewed_by = reviewer
        record.validated_at = now
        yesterday_iso = (_today_utc() - timedelta(days=1)).isoformat()
        record.valid_until = (
            parsed_valid_until
            if (parsed_valid_until and parsed_valid_until < _today_utc().isoformat())
            else yesterday_iso
        )
    elif clean_action == "reset":
        record.verification_status = (
            EmployeeVerificationStatus.PENDING_REVIEW.value
            if record.id_document_path
            else EmployeeVerificationStatus.UNVERIFIED.value
        )
        record.reviewed_by = None
        record.validated_at = None
        record.rejection_reason = None
        record.valid_until = parsed_valid_until
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid validation action. Must be one of: approve, reject, expire, reset.",
        )

    record.updated_at = now
    return record


async def create_employee_record(
    db: AsyncSession,
    *,
    full_name: str,
    email: str,
    phone: str,
    employee_id: Optional[str] = None,
    department: Optional[str] = None,
    role_title: Optional[str] = None,
    joining_date: Optional[str] = None,
    status: Optional[str] = None,
    notes: Optional[str] = None,
    valid_until: Optional[str] = None,
    verification_status: Optional[str] = None,
    default_status: str = EmployeeStatus.ONBOARDING.value,
    default_verification_status: str = EmployeeVerificationStatus.UNVERIFIED.value,
    created_by: str = "self_onboarding",
) -> CompanyEmployee:
    """Validate, resolve auto/custom Employee ID, check uniqueness, and insert record."""
    clean_name = normalize_full_name(full_name)
    clean_email = normalize_email(email)
    clean_phone = normalize_phone(phone)
    clean_joining_date = normalize_joining_date(joining_date)
    clean_status = normalize_status(status, default_status)
    clean_verification = normalize_verification_status(verification_status, default_verification_status)
    clean_valid_until = normalize_valid_until(valid_until)
    clean_dept = " ".join((department or "Engineering").split()) or "Engineering"
    clean_role = " ".join((role_title or "Team Member").split()) or "Team Member"
    clean_notes = notes.strip() if notes and notes.strip() else None

    existing_email = await db.execute(select(CompanyEmployee.id).where(CompanyEmployee.email == clean_email))
    if existing_email.scalar_one_or_none():
        raise HTTPException(
            status_code=409,
            detail=f"An employee with email '{clean_email}' is already registered.",
        )

    resolved_emp_id = normalize_employee_id(employee_id)
    if resolved_emp_id:
        existing_emp_id = await db.execute(
            select(CompanyEmployee.id).where(CompanyEmployee.employee_id == resolved_emp_id)
        )
        if existing_emp_id.scalar_one_or_none():
            raise HTTPException(
                status_code=409,
                detail=f"Employee ID '{resolved_emp_id}' is already assigned.",
            )
    else:
        resolved_emp_id = await generate_next_employee_id(db)

    now = _utcnow_naive()
    validated_at: Optional[datetime] = None
    reviewed_by: Optional[str] = None
    if clean_verification == EmployeeVerificationStatus.VERIFIED.value:
        validated_at = now
        reviewed_by = created_by
        if not clean_valid_until:
            clean_valid_until = default_valid_until_iso(365)

    record = CompanyEmployee(
        id=str(uuid.uuid4()),
        employee_id=resolved_emp_id,
        full_name=clean_name,
        email=clean_email,
        phone=clean_phone,
        department=clean_dept,
        role_title=clean_role,
        joining_date=clean_joining_date,
        status=clean_status,
        verification_status=clean_verification,
        valid_until=clean_valid_until,
        validated_at=validated_at,
        reviewed_by=reviewed_by,
        notes=clean_notes,
        created_by=created_by,
    )
    db.add(record)
    await db.flush()
    return record


async def update_employee_record(
    db: AsyncSession,
    record: CompanyEmployee,
    *,
    employee_id: Optional[str] = None,
    full_name: Optional[str] = None,
    email: Optional[str] = None,
    phone: Optional[str] = None,
    department: Optional[str] = None,
    role_title: Optional[str] = None,
    joining_date: Optional[str] = None,
    status: Optional[str] = None,
    notes: Optional[str] = None,
    valid_until: Optional[str] = None,
    verification_status: Optional[str] = None,
    rejection_reason: Optional[str] = None,
    reviewer: Optional[str] = None,
) -> CompanyEmployee:
    """Update fields on an existing CompanyEmployee while enforcing uniqueness invariants."""
    if employee_id is not None:
        normalized_id = normalize_employee_id(employee_id)
        if not normalized_id:
            raise HTTPException(status_code=400, detail="Employee ID cannot be blank.")
        if normalized_id != record.employee_id:
            conflict = await db.execute(
                select(CompanyEmployee.id).where(
                    CompanyEmployee.employee_id == normalized_id,
                    CompanyEmployee.id != record.id,
                )
            )
            if conflict.scalar_one_or_none():
                raise HTTPException(
                    status_code=409,
                    detail=f"Employee ID '{normalized_id}' is already assigned.",
                )
            record.employee_id = normalized_id

    if full_name is not None:
        record.full_name = normalize_full_name(full_name)

    if email is not None:
        normalized_email = normalize_email(email)
        if normalized_email != record.email:
            conflict = await db.execute(
                select(CompanyEmployee.id).where(
                    CompanyEmployee.email == normalized_email,
                    CompanyEmployee.id != record.id,
                )
            )
            if conflict.scalar_one_or_none():
                raise HTTPException(
                    status_code=409,
                    detail=f"An employee with email '{normalized_email}' is already registered.",
                )
            record.email = normalized_email

    if phone is not None:
        record.phone = normalize_phone(phone)

    if department is not None:
        cleaned_dept = " ".join(department.split())
        if cleaned_dept:
            record.department = cleaned_dept

    if role_title is not None:
        cleaned_role = " ".join(role_title.split())
        if cleaned_role:
            record.role_title = cleaned_role

    if joining_date is not None:
        record.joining_date = normalize_joining_date(joining_date)

    if status is not None:
        record.status = normalize_status(status, record.status)

    if notes is not None:
        record.notes = notes.strip() or None

    if valid_until is not None:
        record.valid_until = normalize_valid_until(valid_until)

    if verification_status is not None:
        clean_ver = normalize_verification_status(verification_status, record.verification_status)
        record.verification_status = clean_ver
        if clean_ver == EmployeeVerificationStatus.VERIFIED.value:
            record.validated_at = _utcnow_naive()
            if reviewer:
                record.reviewed_by = reviewer
            record.rejection_reason = None
            if not record.valid_until:
                record.valid_until = default_valid_until_iso(365)
        elif clean_ver == EmployeeVerificationStatus.REJECTED.value and reviewer:
            record.reviewed_by = reviewer

    if rejection_reason is not None:
        record.rejection_reason = rejection_reason.strip() or None

    record.updated_at = _utcnow_naive()
    await db.flush()
    return record
