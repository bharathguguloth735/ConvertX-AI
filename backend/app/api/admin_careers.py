"""
ConvertXAI — Admin Careers & Applicant Verification Router
Provides Admin review of all career applicants, uploaded Resumes & Valid ID proofs,
verification / shortlisting / rejection / Valid Until dates, and recruitment posting management.
"""

import json
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AuditLog, User
from app.models.career import CareerApplication, CareerApplicationStatus, CareerPosting
from app.models.employee import CompanyEmployee
from app.security.dependencies import require_admin
from app.services.career_service import (
    apply_application_verification,
    ensure_seed_career_postings,
    onboard_hired_applicant_to_employee,
    serialize_application,
    serialize_posting,
)
from app.services.employee_service import serialize_employee
from app.services.storage.storage_service import storage

router = APIRouter(tags=["Admin Careers"])


def _record_audit(db: AsyncSession, admin_id: str, action: str, details: str) -> None:
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


class AdminCareerVerifyRequest(BaseModel):
    action: str = Field(..., max_length=30)  # verify | shortlist | hire | reject | reset
    valid_until: Optional[str] = Field(None, max_length=20)
    reason: Optional[str] = Field(None, max_length=1000)
    admin_notes: Optional[str] = Field(None, max_length=1500)
    onboard_employee: bool = True
    employee_id: Optional[str] = Field(None, max_length=50)


class AdminCareerPostingCreateRequest(BaseModel):
    job_code: Optional[str] = Field(None, max_length=40)
    title: str = Field(..., min_length=3, max_length=200)
    department: str = Field(..., min_length=2, max_length=120)
    location: str = Field("Hyderabad, India (Hybrid)", max_length=120)
    employment_type: str = Field("Full-Time", max_length=60)
    experience_range: str = Field("0-2 Years", max_length=80)
    eligible_colleges: str = Field(..., min_length=3, max_length=255)
    eligible_degrees: str = Field("B.Tech, Degree, B.Com", max_length=255)
    min_age: int = Field(18, ge=16, le=60)
    max_age: int = Field(28, ge=18, le=70)
    min_tenth_percentage: float = Field(60.0, ge=0.0, le=100.0)
    min_twelfth_percentage: float = Field(60.0, ge=0.0, le=100.0)
    min_cgpa: float = Field(6.0, ge=0.0, le=10.0)
    compensation: str = Field("Competitive Package", max_length=120)
    openings_count: int = Field(1, ge=1, le=500)
    summary: str = Field(..., min_length=10, max_length=3000)
    responsibilities: List[str] = Field(default_factory=list)
    requirements: List[str] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    application_deadline: Optional[str] = Field("2026-12-31", max_length=20)


class AdminCareerPostingUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    department: Optional[str] = Field(None, min_length=2, max_length=120)
    location: Optional[str] = Field(None, max_length=120)
    employment_type: Optional[str] = Field(None, max_length=60)
    experience_range: Optional[str] = Field(None, max_length=80)
    is_active: Optional[bool] = None
    openings_count: Optional[int] = Field(None, ge=1, le=500)
    compensation: Optional[str] = Field(None, max_length=120)
    application_deadline: Optional[str] = Field(None, max_length=20)
    eligible_colleges: Optional[str] = Field(None, min_length=3, max_length=255)
    eligible_degrees: Optional[str] = Field(None, max_length=255)
    min_age: Optional[int] = Field(None, ge=16, le=60)
    max_age: Optional[int] = Field(None, ge=18, le=70)
    min_tenth_percentage: Optional[float] = Field(None, ge=0.0, le=100.0)
    min_twelfth_percentage: Optional[float] = Field(None, ge=0.0, le=100.0)
    min_cgpa: Optional[float] = Field(None, ge=0.0, le=10.0)
    summary: Optional[str] = Field(None, min_length=10, max_length=3000)
    responsibilities: Optional[List[str]] = None
    requirements: Optional[List[str]] = None
    skills: Optional[List[str]] = None


@router.get("/careers/applications")
async def list_admin_career_applications(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    search: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    department: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List submitted career applications for Admin document & academic verification."""
    filters = []
    if status_filter and status_filter.strip() and status_filter.lower() != "all":
        filters.append(CareerApplication.status == status_filter.strip().lower())
    if department and department.strip() and department.lower() != "all":
        filters.append(CareerApplication.department == department.strip())
    if search and search.strip():
        from app.security.input_sanitizer import escape_like

        term = f"%{escape_like(search.strip())}%"
        filters.append(
            or_(
                CareerApplication.application_code.ilike(term, escape="\\"),
                CareerApplication.full_name.ilike(term, escape="\\"),
                CareerApplication.email.ilike(term, escape="\\"),
                CareerApplication.phone.ilike(term, escape="\\"),
                CareerApplication.job_title.ilike(term, escape="\\"),
                CareerApplication.department.ilike(term, escape="\\"),
                CareerApplication.current_college_name.ilike(term, escape="\\"),
                CareerApplication.current_program.ilike(term, escape="\\"),
            )
        )

    stmt = select(CareerApplication)
    count_stmt = select(func.count(CareerApplication.id))
    for cond in filters:
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    stmt = stmt.order_by(desc(CareerApplication.created_at)).offset((page - 1) * per_page).limit(per_page)
    items = (await db.execute(stmt)).scalars().all()
    filtered_total = await db.scalar(count_stmt) or 0

    grouped = (
        await db.execute(
            select(CareerApplication.status, func.count(CareerApplication.id)).group_by(CareerApplication.status)
        )
    ).all()
    counts = {row[0]: int(row[1]) for row in grouped}

    email_to_emp_id: dict[str, str] = {}
    app_emails = sorted({(app.email or "").strip().lower() for app in items if app.email})
    if app_emails:
        emp_rows = (
            await db.execute(
                select(CompanyEmployee.email, CompanyEmployee.employee_id).where(
                    func.lower(CompanyEmployee.email).in_(app_emails)
                )
            )
        ).all()
        email_to_emp_id = {str(em).lower(): str(eid) for em, eid in emp_rows if em and eid}

    return {
        "total": filtered_total,
        "summary": {
            "total": sum(counts.values()),
            "pending_verification": counts.get(CareerApplicationStatus.PENDING_VERIFICATION.value, 0),
            "verified": counts.get(CareerApplicationStatus.VERIFIED.value, 0),
            "shortlisted": counts.get(CareerApplicationStatus.SHORTLISTED.value, 0),
            "hired": counts.get(CareerApplicationStatus.HIRED.value, 0),
            "rejected": counts.get(CareerApplicationStatus.REJECTED.value, 0),
        },
        "items": [
            serialize_application(
                app,
                hired_employee_id=email_to_emp_id.get((app.email or "").strip().lower()),
            )
            for app in items
        ],
    }


@router.post("/careers/applications/{app_id}/verify")
async def verify_admin_career_application(
    app_id: str,
    payload: AdminCareerVerifyRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Admin verifies, shortlists, hires (with optional employee onboarding), or rejects an applicant."""
    record = (await db.execute(select(CareerApplication).where(CareerApplication.id == app_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Career application not found")

    clean_action = payload.action.strip().lower()
    apply_application_verification(
        record,
        action=clean_action,
        reviewer=f"ADMIN:{admin.email}",
        valid_until=payload.valid_until,
        reason=payload.reason,
        admin_notes=payload.admin_notes,
    )

    hired_employee_payload = None
    hired_employee_id: Optional[str] = None
    if clean_action == "hire" and payload.onboard_employee:
        emp_record = await onboard_hired_applicant_to_employee(
            db,
            record,
            reviewer=f"ADMIN:{admin.email}",
            valid_until=record.valid_until,
            employee_id=payload.employee_id,
        )
        hired_employee_id = emp_record.employee_id
        hired_employee_payload = serialize_employee(emp_record)
    else:
        existing_emp_id = (
            await db.execute(
                select(CompanyEmployee.employee_id).where(
                    func.lower(CompanyEmployee.email) == (record.email or "").strip().lower()
                )
            )
        ).scalar_one_or_none()
        if existing_emp_id:
            hired_employee_id = existing_emp_id

    _record_audit(
        db,
        admin.id,
        f"career.application_{clean_action}",
        (
            f"application_code={record.application_code}; candidate={record.full_name}; "
            f"status={record.status}; valid_until={record.valid_until}; employee_id={hired_employee_id}"
        ),
    )
    await db.commit()
    await db.refresh(record)
    return {
        "message": (
            f"Candidate {record.full_name} hired & assigned Employee ID {hired_employee_id}."
            if hired_employee_id and clean_action == "hire"
            else f"Application {record.application_code} updated ({record.status})."
        ),
        "application": serialize_application(record, hired_employee_id=hired_employee_id),
        "hired_employee": hired_employee_payload,
    }


async def _stream_application_file(
    app_id: str,
    file_kind: str,
    db: AsyncSession,
) -> Response:
    record = (await db.execute(select(CareerApplication).where(CareerApplication.id == app_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Career application not found")

    if file_kind == "resume":
        storage_path = record.resume_path
        filename = record.resume_filename
        mime = record.resume_mime_type
    else:
        storage_path = record.id_doc_path
        filename = record.id_doc_filename
        mime = record.id_doc_mime_type

    if not storage_path:
        raise HTTPException(status_code=404, detail=f"Applicant {file_kind} not found")

    try:
        data = await storage.download(storage_path)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Uploaded {file_kind} could not be loaded: {exc}")

    from app.security.file_validation import build_safe_document_response

    return build_safe_document_response(
        data,
        filename,
        mime,
        default_filename=f"{file_kind}.bin",
    )


@router.get("/careers/applications/{app_id}/resume")
async def get_admin_career_applicant_resume(
    app_id: str,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Stream the candidate's uploaded Resume file for Admin verification."""
    return await _stream_application_file(app_id, "resume", db)


@router.get("/careers/applications/{app_id}/id-document")
async def get_admin_career_applicant_id_document(
    app_id: str,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Stream the candidate's uploaded Valid ID proof document for Admin verification."""
    return await _stream_application_file(app_id, "id_document", db)


@router.delete("/careers/applications/{app_id}")
async def delete_admin_career_application(
    app_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete a career application and clean up uploaded Resume & ID files."""
    record = (await db.execute(select(CareerApplication).where(CareerApplication.id == app_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Career application not found")

    code = record.application_code
    name = record.full_name
    paths = [p for p in (record.resume_path, record.id_doc_path) if p]
    await db.delete(record)
    _record_audit(db, admin.id, "career.application_deleted", f"application_code={code}; candidate={name}")
    await db.commit()

    for path in paths:
        try:
            await storage.delete(path)
        except Exception:
            pass

    return {"message": f"Application {code} removed.", "id": app_id}


@router.get("/careers/postings")
async def list_admin_career_postings(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all career recruitment postings (active and paused) for Admin management."""
    await ensure_seed_career_postings(db)
    await db.commit()
    postings = (
        (await db.execute(select(CareerPosting).order_by(asc(CareerPosting.department), asc(CareerPosting.job_code))))
        .scalars()
        .all()
    )
    return {"items": [serialize_posting(p) for p in postings]}


@router.post("/careers/postings", status_code=status.HTTP_201_CREATED)
async def create_admin_career_posting(
    payload: AdminCareerPostingCreateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new recruitment opening with department, college eligibility, and age rules."""
    if payload.max_age < payload.min_age:
        raise HTTPException(status_code=400, detail="Maximum age must be greater than or equal to minimum age.")

    await ensure_seed_career_postings(db)
    raw_code = (payload.job_code or "").strip().upper()
    if raw_code:
        if len(raw_code) < 3:
            raise HTTPException(status_code=400, detail="Job code must be at least 3 characters.")
        code = raw_code
    else:
        existing_codes = {
            str(row[0]).upper() for row in (await db.execute(select(CareerPosting.job_code))).all() if row[0]
        }
        seq = len(existing_codes) + 1
        while f"CXAI-JOB-{seq:03d}" in existing_codes:
            seq += 1
        code = f"CXAI-JOB-{seq:03d}"

    existing = (await db.execute(select(CareerPosting.id).where(CareerPosting.job_code == code))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail=f"Job code '{code}' already exists.")

    posting = CareerPosting(
        id=str(uuid.uuid4()),
        job_code=code,
        title=payload.title.strip(),
        department=payload.department.strip(),
        location=payload.location.strip(),
        employment_type=payload.employment_type.strip(),
        experience_range=payload.experience_range.strip(),
        eligible_colleges=payload.eligible_colleges.strip(),
        eligible_degrees=payload.eligible_degrees.strip(),
        min_age=payload.min_age,
        max_age=payload.max_age,
        min_tenth_percentage=payload.min_tenth_percentage,
        min_twelfth_percentage=payload.min_twelfth_percentage,
        min_cgpa=payload.min_cgpa,
        compensation=payload.compensation.strip(),
        openings_count=payload.openings_count,
        summary=payload.summary.strip(),
        responsibilities_json=json.dumps([r.strip() for r in payload.responsibilities if r.strip()]),
        requirements_json=json.dumps([r.strip() for r in payload.requirements if r.strip()]),
        skills_json=json.dumps([s.strip() for s in payload.skills if s.strip()]),
        application_deadline=payload.application_deadline,
        is_active=True,
    )
    db.add(posting)
    _record_audit(db, admin.id, "career.posting_created", f"job_code={code}; title={posting.title}")
    await db.commit()
    await db.refresh(posting)
    return {"message": f"Career posting {code} created.", "posting": serialize_posting(posting)}


@router.patch("/careers/postings/{posting_id}")
async def update_admin_career_posting(
    posting_id: str,
    payload: AdminCareerPostingUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Pause/activate or edit recruitment posting details, eligibility rules, and openings."""
    posting = (await db.execute(select(CareerPosting).where(CareerPosting.id == posting_id))).scalar_one_or_none()
    if not posting:
        raise HTTPException(status_code=404, detail="Career posting not found")

    if payload.title is not None and payload.title.strip():
        posting.title = payload.title.strip()
    if payload.department is not None and payload.department.strip():
        posting.department = payload.department.strip()
    if payload.location is not None and payload.location.strip():
        posting.location = payload.location.strip()
    if payload.employment_type is not None and payload.employment_type.strip():
        posting.employment_type = payload.employment_type.strip()
    if payload.experience_range is not None and payload.experience_range.strip():
        posting.experience_range = payload.experience_range.strip()
    if payload.is_active is not None:
        posting.is_active = payload.is_active
    if payload.openings_count is not None:
        posting.openings_count = payload.openings_count
    if payload.compensation is not None and payload.compensation.strip():
        posting.compensation = payload.compensation.strip()
    if payload.application_deadline is not None:
        posting.application_deadline = payload.application_deadline
    if payload.eligible_colleges is not None and payload.eligible_colleges.strip():
        posting.eligible_colleges = payload.eligible_colleges.strip()
    if payload.eligible_degrees is not None and payload.eligible_degrees.strip():
        posting.eligible_degrees = payload.eligible_degrees.strip()
    if payload.min_age is not None:
        posting.min_age = payload.min_age
    if payload.max_age is not None:
        posting.max_age = payload.max_age
    if payload.min_tenth_percentage is not None:
        posting.min_tenth_percentage = payload.min_tenth_percentage
    if payload.min_twelfth_percentage is not None:
        posting.min_twelfth_percentage = payload.min_twelfth_percentage
    if payload.min_cgpa is not None:
        posting.min_cgpa = payload.min_cgpa
    if payload.summary is not None and payload.summary.strip():
        posting.summary = payload.summary.strip()
    if payload.responsibilities is not None:
        posting.responsibilities_json = json.dumps([r.strip() for r in payload.responsibilities if r.strip()])
    if payload.requirements is not None:
        posting.requirements_json = json.dumps([r.strip() for r in payload.requirements if r.strip()])
    if payload.skills is not None:
        posting.skills_json = json.dumps([s.strip() for s in payload.skills if s.strip()])
    if posting.max_age < posting.min_age:
        raise HTTPException(status_code=400, detail="Maximum age cannot be lower than minimum age.")

    _record_audit(db, admin.id, "career.posting_updated", f"job_code={posting.job_code}; active={posting.is_active}")
    await db.commit()
    await db.refresh(posting)
    return {"message": f"Career posting {posting.job_code} updated.", "posting": serialize_posting(posting)}


@router.delete("/careers/postings/{posting_id}")
async def delete_admin_career_posting(
    posting_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete a career recruitment posting from the directory."""
    posting = (await db.execute(select(CareerPosting).where(CareerPosting.id == posting_id))).scalar_one_or_none()
    if not posting:
        raise HTTPException(status_code=404, detail="Career posting not found")

    code = posting.job_code
    title = posting.title
    await db.delete(posting)
    _record_audit(db, admin.id, "career.posting_deleted", f"job_code={code}; title={title}")
    await db.commit()
    return {"message": f"Career posting {code} removed.", "id": posting_id}
