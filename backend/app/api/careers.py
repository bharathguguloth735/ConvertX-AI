"""
ConvertXAI — Public Enterprise Careers Portal Router
Exposes active department recruitments (with college & age requirements) and
the 4-step job application submission with Resume + Valid ID uploads.
"""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from pydantic import BaseModel
from sqlalchemy import asc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.career import CareerPosting
from app.services.career_service import (
    ensure_seed_career_postings,
    lookup_candidate_hiring_status,
    serialize_application,
    serialize_posting,
    submit_career_application,
    withdraw_career_application,
)

router = APIRouter(prefix="/api/careers", tags=["Careers"])


class WithdrawCareerApplicationRequest(BaseModel):
    application_code: str
    email: str
    reason: Optional[str] = None


@router.get("/postings")
async def list_public_career_postings(
    department: Optional[str] = None,
    search: Optional[str] = None,
    degree: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """List open department recruitments with college, degree, and age eligibility details."""
    await ensure_seed_career_postings(db)
    await db.commit()

    all_active = (
        (
            await db.execute(
                select(CareerPosting)
                .where(CareerPosting.is_active.is_(True))
                .order_by(asc(CareerPosting.department), asc(CareerPosting.job_code))
            )
        )
        .scalars()
        .all()
    )

    filtered = []
    dept_filter = (department or "").strip().lower()
    search_term = (search or "").strip().lower()
    degree_filter = (degree or "").strip().lower()

    for p in all_active:
        if dept_filter and dept_filter != "all" and p.department.lower() != dept_filter:
            continue
        if degree_filter and degree_filter != "all":
            haystack_deg = f"{p.eligible_colleges} {p.eligible_degrees}".lower()
            if degree_filter not in haystack_deg:
                continue
        if search_term:
            haystack = (
                f"{p.job_code} {p.title} {p.department} {p.eligible_colleges} {p.summary} {p.skills_json}"
            ).lower()
            if search_term not in haystack:
                continue
        filtered.append(p)

    departments = sorted({p.department for p in all_active})
    total_openings = sum(int(p.openings_count or 0) for p in all_active)

    return {
        "total": len(filtered),
        "departments": departments,
        "summary": {
            "total_roles": len(all_active),
            "total_openings": total_openings,
            "departments_count": len(departments),
        },
        "postings": [serialize_posting(p) for p in filtered],
        "dpdp_notice": {
            "act": "Digital Personal Data Protection Act, 2023 (India)",
            "consent_version": "2026-DPA-v1",
            "purpose": "Recruitment evaluation, academic eligibility verification, and identity screening only.",
            "retention": "Retained during active hiring cycle; permanently erased on withdrawal via /api/careers/withdraw.",
            "minor_rule": "Applicants under 18 require parent or legal guardian consent under Data Protection Act Section 9.",
            "privacy_contact_email": "support@ConvertXAI.com",
            "contact_portal": "/contact?subject=legal",
        },
    }


@router.post("/apply", status_code=status.HTTP_201_CREATED)
async def apply_for_career_posting(
    posting_id: str = Form(...),
    # Step 1: Personal Details
    full_name: str = Form(...),
    email: str = Form(...),
    phone: str = Form(...),
    date_of_birth: str = Form(...),
    city_location: str = Form("India"),
    # Step 2: 10th, 12th & Studied Colleges
    tenth_school: str = Form(...),
    tenth_board: str = Form("CBSE / State Board"),
    tenth_year: str = Form(...),
    tenth_percentage: float = Form(...),
    twelfth_college: str = Form(...),
    twelfth_stream: str = Form("MPC / Science / Commerce"),
    twelfth_year: str = Form(...),
    twelfth_percentage: float = Form(...),
    studied_colleges_json: Optional[str] = Form("[]"),
    # Step 3: Present College (B.Tech / Degree / B.Com / etc.) & Other Education
    current_program: str = Form(...),
    current_college_name: str = Form(...),
    specialization: str = Form(""),
    graduation_year: str = Form(...),
    current_cgpa: float = Form(...),
    additional_educations_json: Optional[str] = Form("[]"),
    # Step 4: Resume Upload, Valid ID Upload & Candidate Info
    id_type: str = Form(...),
    id_number: str = Form(...),
    portfolio_url: Optional[str] = Form(None),
    cover_note: Optional[str] = Form(None),
    dpdp_consent: Optional[bool] = Form(None),
    guardian_name: Optional[str] = Form(None),
    guardian_email: Optional[str] = Form(None),
    resume: UploadFile = File(...),
    id_document: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Submit a 4-step ConvertXAI career application with Resume and Valid ID proof."""
    resume_bytes = await resume.read()
    id_bytes = await id_document.read()

    record = await submit_career_application(
        db,
        posting_id=posting_id,
        full_name=full_name,
        email=email,
        phone=phone,
        date_of_birth=date_of_birth,
        city_location=city_location,
        tenth_school=tenth_school,
        tenth_board=tenth_board,
        tenth_year=tenth_year,
        tenth_percentage=tenth_percentage,
        twelfth_college=twelfth_college,
        twelfth_stream=twelfth_stream,
        twelfth_year=twelfth_year,
        twelfth_percentage=twelfth_percentage,
        studied_colleges_json=studied_colleges_json,
        current_program=current_program,
        current_college_name=current_college_name,
        specialization=specialization,
        graduation_year=graduation_year,
        current_cgpa=current_cgpa,
        additional_educations_json=additional_educations_json,
        id_type=id_type,
        id_number=id_number,
        portfolio_url=portfolio_url,
        cover_note=cover_note,
        resume_bytes=resume_bytes,
        resume_filename=resume.filename or "resume.pdf",
        resume_mime_type=resume.content_type or "application/pdf",
        id_bytes=id_bytes,
        id_filename=id_document.filename or "id-proof.png",
        id_mime_type=id_document.content_type or "image/png",
        dpdp_consent=dpdp_consent,
        guardian_name=guardian_name,
        guardian_email=guardian_email,
    )
    await db.commit()
    await db.refresh(record)
    return {
        "message": f"Application {record.application_code} submitted successfully for {record.job_title}.",
        "application": serialize_application(record),
    }


@router.get("/track")
async def track_career_application_hiring_process(
    application_code: str = Query(..., min_length=4, max_length=40),
    email: str = Query(..., min_length=3, max_length=255),
    db: AsyncSession = Depends(get_db),
):
    """Self-service non-PII hiring stage tracker requiring matching application code and email."""
    return await lookup_candidate_hiring_status(
        db,
        application_code=application_code,
        email=email,
    )


@router.post("/withdraw")
async def withdraw_career_application_data(
    payload: WithdrawCareerApplicationRequest,
    db: AsyncSession = Depends(get_db),
):
    """Data Protection Act Section 6(4) & 12 — Withdraw application consent and delete uploaded resume & ID files."""
    return await withdraw_career_application(
        db,
        application_code=payload.application_code,
        email=payload.email,
        reason=payload.reason,
    )
