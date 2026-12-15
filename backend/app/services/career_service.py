"""
ConvertXAI — Careers, Recruitment Postings & Applicant Verification Service
"""

import io
import json
import logging
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.career import CareerApplication, CareerApplicationStatus, CareerPosting
from app.models.employee import CompanyEmployee, EmployeeStatus, EmployeeVerificationStatus
from app.services.employee_service import (
    ALLOWED_EMPLOYEE_DOC_EXTENSIONS,
    ALLOWED_EMPLOYEE_DOC_MIME_TYPES,
    MAX_EMPLOYEE_DOC_SIZE,
    _has_valid_image_header,
    create_employee_record,
    default_valid_until_iso,
    extract_document_text,
    normalize_email,
    normalize_full_name,
    normalize_phone,
    normalize_valid_until,
)
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.careers")

ALLOWED_RESUME_MIME_TYPES = {
    *ALLOWED_EMPLOYEE_DOC_MIME_TYPES,
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
ALLOWED_RESUME_EXTENSIONS = {*ALLOWED_EMPLOYEE_DOC_EXTENSIONS, ".doc", ".docx"}
VALID_APPLICATION_STATUSES = {s.value for s in CareerApplicationStatus}
APP_CODE_REGEX = re.compile(r"^CXAI-APP-(\d+)$")

SEED_CAREER_POSTINGS: List[Dict[str, Any]] = [
    {
        "job_code": "CXAI-JOB-ENG-01",
        "title": "Software Development Engineer (Full Stack)",
        "department": "Engineering",
        "location": "Hyderabad, India (Hybrid)",
        "employment_type": "Full-Time",
        "experience_range": "0-2 Years (Freshers & Early Career)",
        "eligible_colleges": "B.Tech / B.E. / M.Tech / MCA (CS, IT, ECE & Allied Colleges)",
        "eligible_degrees": "B.Tech, B.E., M.Tech, MCA",
        "min_age": 18,
        "max_age": 28,
        "min_tenth_percentage": 60.0,
        "min_twelfth_percentage": 60.0,
        "min_cgpa": 6.5,
        "compensation": "₹8 – ₹14 LPA",
        "openings_count": 5,
        "application_deadline": "2026-12-31",
        "summary": "Build high-throughput PDF, media conversion microservices and modern React/TypeScript workspaces for millions of monthly workflows.",
        "responsibilities": [
            "Architect fast REST APIs with FastAPI, SQLAlchemy, and asynchronous task pipelines.",
            "Build accessible, responsive React + TypeScript interfaces with Tailwind CSS.",
            "Write automated integration tests across backend endpoints and UI components.",
        ],
        "requirements": [
            "Currently pursuing or graduated in B.Tech / B.E. / MCA from an accredited college.",
            "Strong foundation in Python/TypeScript, data structures, SQL, and REST APIs.",
            "Minimum 60% in 10th & 12th and 6.5+ CGPA (or equivalent).",
        ],
        "skills": ["Python", "FastAPI", "React", "TypeScript", "SQLAlchemy", "PostgreSQL"],
    },
    {
        "job_code": "CXAI-JOB-AI-02",
        "title": "AI & Document Intelligence Engineer",
        "department": "AI Research",
        "location": "Bengaluru / Hyderabad (Hybrid)",
        "employment_type": "Full-Time",
        "experience_range": "1-4 Years",
        "eligible_colleges": "B.Tech / M.Tech / B.Sc Data Science (Accredited Technical Colleges)",
        "eligible_degrees": "B.Tech, B.E., M.Tech, B.Sc, Degree",
        "min_age": 20,
        "max_age": 30,
        "min_tenth_percentage": 65.0,
        "min_twelfth_percentage": 65.0,
        "min_cgpa": 7.0,
        "compensation": "₹12 – ₹20 LPA",
        "openings_count": 3,
        "application_deadline": "2026-12-31",
        "summary": "Advance RAG retrieval, OCR accuracy, invoice parsing, and multi-modal document classification engines across ConvertXAI.",
        "responsibilities": [
            "Design semantic chunking, embedding pipelines, and vision-language extraction workflows.",
            "Benchmark OCR accuracy and latency on enterprise PDFs, invoices, and scanned IDs.",
            "Deploy scalable model inference pipelines with strict privacy and audit guarantees.",
        ],
        "requirements": [
            "Degree/B.Tech in Computer Science, AI/ML, or related quantitative discipline.",
            "Hands-on experience with Python, NLP/RAG pipelines, PyMuPDF, and evaluation suites.",
            "Candidate age between 20 and 30 years with strong academic consistency (7.0+ CGPA).",
        ],
        "skills": ["Python", "RAG", "LLM Eval", "OCR", "PyMuPDF", "Vector DB"],
    },
    {
        "job_code": "CXAI-JOB-QA-03",
        "title": "Graduate Engineer Trainee — QA & Automation",
        "department": "Quality & Operations",
        "location": "Hyderabad, India (On-Site)",
        "employment_type": "Graduate Trainee",
        "experience_range": "0-1 Year (2025/2026 Graduates)",
        "eligible_colleges": "B.Tech / B.E. / B.Sc / BCA (All Recognized Engineering & Degree Colleges)",
        "eligible_degrees": "B.Tech, B.E., Degree, B.Sc, BCA",
        "min_age": 18,
        "max_age": 25,
        "min_tenth_percentage": 60.0,
        "min_twelfth_percentage": 60.0,
        "min_cgpa": 6.0,
        "compensation": "₹4.8 – ₹6.5 LPA",
        "openings_count": 6,
        "application_deadline": "2026-12-31",
        "summary": "Join our structured 6-month Graduate Trainee program mastering automated API/UI verification, release gates, and reliability engineering.",
        "responsibilities": [
            "Develop automated Vitest, Playwright, and pytest regression suites.",
            "Verify PDF conversion fidelity, file security checks, and responsive mobile layouts.",
            "Collaborate with Engineering teams to triage and reproduce edge-case defects.",
        ],
        "requirements": [
            "B.Tech / B.E. / Degree / BCA graduate or final-year student.",
            "Age between 18 and 25 years on the date of application.",
            "Minimum 60% in 10th & 12th and 6.0+ CGPA.",
        ],
        "skills": ["Pytest", "Vitest", "API Testing", "TypeScript", "SQL", "Linux"],
    },
    {
        "job_code": "CXAI-JOB-FIN-04",
        "title": "Finance, Billing & Enterprise Operations Analyst",
        "department": "Finance & Commerce",
        "location": "Hyderabad, India (Hybrid)",
        "employment_type": "Full-Time",
        "experience_range": "0-3 Years",
        "eligible_colleges": "B.Com / BBA / MBA Finance / Commerce & Management Colleges",
        "eligible_degrees": "B.Com, BBA, MBA, Degree",
        "min_age": 19,
        "max_age": 28,
        "min_tenth_percentage": 55.0,
        "min_twelfth_percentage": 60.0,
        "min_cgpa": 6.0,
        "compensation": "₹5.5 – ₹9 LPA",
        "openings_count": 3,
        "application_deadline": "2026-12-31",
        "summary": "Own GST invoicing verification, subscription revenue reconciliation, refund audits, and enterprise billing compliance.",
        "responsibilities": [
            "Audit Razorpay/UPI subscription settlements, GST tax invoices, and refund workflows.",
            "Validate enterprise billing agreements and maintain clean financial MIS reports.",
            "Partner with Engineering and Legal teams on compliance and SOC-2 audit trails.",
        ],
        "requirements": [
            "B.Com / BBA / MBA Finance from an accredited commerce or management college.",
            "Age between 19 and 28 years with solid Excel, GST, and accounting fundamentals.",
            "Minimum 55% in 10th, 60% in 12th, and 6.0+ CGPA.",
        ],
        "skills": ["Tally / ERP", "GST Billing", "Excel Analytics", "Reconciliation", "MIS Reporting"],
    },
    {
        "job_code": "CXAI-JOB-DES-05",
        "title": "Product Designer (UI/UX & Design Systems)",
        "department": "Product & Design",
        "location": "Remote / Hyderabad, India",
        "employment_type": "Full-Time",
        "experience_range": "1-3 Years",
        "eligible_colleges": "B.Des / B.Tech / Any Degree College with Strong Portfolio",
        "eligible_degrees": "B.Tech, Degree, B.Des, B.Sc, Other",
        "min_age": 18,
        "max_age": 30,
        "min_tenth_percentage": 55.0,
        "min_twelfth_percentage": 55.0,
        "min_cgpa": 6.0,
        "compensation": "₹7 – ₹12 LPA",
        "openings_count": 2,
        "application_deadline": "2026-12-31",
        "summary": "Craft intuitive, accessible conversion studios, multi-step enterprise workflows, and responsive light/dark design tokens.",
        "responsibilities": [
            "Design clean high-contrast UI systems across desktop web and mobile breakpoints.",
            "Run usability reviews and deliver production-ready Figma specs with Tailwind tokens.",
            "Improve accessibility (WCAG AA) and onboarding clarity across AI workflows.",
        ],
        "requirements": [
            "Graduate in B.Des / B.Tech / Degree with a public UI/UX portfolio.",
            "Age between 18 and 30 years.",
        ],
        "skills": ["Figma", "Design Systems", "UX Research", "Tailwind CSS", "WCAG Accessibility"],
    },
    {
        "job_code": "CXAI-JOB-CS-06",
        "title": "Enterprise Customer Success & Solutions Associate",
        "department": "Customer Success",
        "location": "Hyderabad / Remote (India)",
        "employment_type": "Full-Time",
        "experience_range": "0-2 Years",
        "eligible_colleges": "Degree (B.A / B.Sc / B.Com / BBA) & B.Tech Colleges",
        "eligible_degrees": "Degree, B.Com, B.Tech, B.A, B.Sc, BBA",
        "min_age": 18,
        "max_age": 27,
        "min_tenth_percentage": 55.0,
        "min_twelfth_percentage": 55.0,
        "min_cgpa": 6.0,
        "compensation": "₹4.5 – ₹7.2 LPA",
        "openings_count": 4,
        "application_deadline": "2026-12-31",
        "summary": "Guide enterprise teams onboarding ConvertXAI document APIs, troubleshoot workflows, and drive high retention.",
        "responsibilities": [
            "Onboard organization workspaces, Student/Enterprise accounts, and API developers.",
            "Resolve priority support tickets and author clear knowledge base guides.",
            "Track customer health and collect feature feedback for Product & Engineering.",
        ],
        "requirements": [
            "Any recognized Degree, B.Com, or B.Tech graduate aged 18–27 years.",
            "Excellent written and verbal communication with analytical troubleshooting.",
        ],
        "skills": ["Customer Onboarding", "REST APIs", "Technical Support", "CRM", "Documentation"],
    },
]


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _today_utc() -> date:
    return datetime.now(timezone.utc).date()


def _parse_json_list(raw: Optional[str]) -> List[Any]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def compute_age_from_dob(raw_dob: str) -> int:
    """Validate YYYY-MM-DD DOB and compute current age in completed years."""
    cleaned = (raw_dob or "").strip()
    try:
        dob = date.fromisoformat(cleaned)
    except ValueError:
        raise HTTPException(status_code=400, detail="Date of birth must use YYYY-MM-DD format.")

    today = _today_utc()
    if dob >= today:
        raise HTTPException(status_code=400, detail="Date of birth must be in the past.")

    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    if age < 16 or age > 75:
        raise HTTPException(status_code=400, detail="Applicant age must be between 16 and 75 years.")
    return age


def validate_percentage(val: float, label: str) -> float:
    try:
        num = round(float(val), 2)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail=f"{label} must be a valid percentage.")
    if num < 0 or num > 100:
        raise HTTPException(status_code=400, detail=f"{label} must be between 0 and 100%.")
    return num


def validate_cgpa(val: float) -> float:
    try:
        num = round(float(val), 2)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="CGPA must be a valid number.")
    if num < 0 or num > 10:
        raise HTTPException(status_code=400, detail="CGPA must be between 0.0 and 10.0.")
    return num


async def ensure_seed_career_postings(db: AsyncSession) -> None:
    """Populate realistic department recruitments when career_postings is empty."""
    existing_count = await db.scalar(select(func.count(CareerPosting.id))) or 0
    if existing_count > 0:
        return

    for item in SEED_CAREER_POSTINGS:
        db.add(
            CareerPosting(
                id=str(uuid.uuid4()),
                job_code=item["job_code"],
                title=item["title"],
                department=item["department"],
                location=item["location"],
                employment_type=item["employment_type"],
                experience_range=item["experience_range"],
                eligible_colleges=item["eligible_colleges"],
                eligible_degrees=item["eligible_degrees"],
                min_age=item["min_age"],
                max_age=item["max_age"],
                min_tenth_percentage=item["min_tenth_percentage"],
                min_twelfth_percentage=item["min_twelfth_percentage"],
                min_cgpa=item["min_cgpa"],
                compensation=item["compensation"],
                openings_count=item["openings_count"],
                summary=item["summary"],
                responsibilities_json=json.dumps(item["responsibilities"]),
                requirements_json=json.dumps(item["requirements"]),
                skills_json=json.dumps(item["skills"]),
                application_deadline=item["application_deadline"],
                is_active=True,
            )
        )
    await db.flush()


def serialize_posting(posting: CareerPosting) -> Dict[str, Any]:
    return {
        "id": posting.id,
        "job_code": posting.job_code,
        "title": posting.title,
        "department": posting.department,
        "location": posting.location,
        "employment_type": posting.employment_type,
        "experience_range": posting.experience_range,
        "eligible_colleges": posting.eligible_colleges,
        "eligible_degrees": posting.eligible_degrees,
        "min_age": posting.min_age,
        "max_age": posting.max_age,
        "min_tenth_percentage": posting.min_tenth_percentage,
        "min_twelfth_percentage": posting.min_twelfth_percentage,
        "min_cgpa": posting.min_cgpa,
        "compensation": posting.compensation,
        "openings_count": posting.openings_count,
        "summary": posting.summary,
        "responsibilities": _parse_json_list(posting.responsibilities_json),
        "requirements": _parse_json_list(posting.requirements_json),
        "skills": _parse_json_list(posting.skills_json),
        "application_deadline": posting.application_deadline,
        "is_active": posting.is_active,
        "created_at": posting.created_at.isoformat() if posting.created_at else None,
    }


def serialize_application(
    app: CareerApplication,
    *,
    hired_employee_id: Optional[str] = None,
) -> Dict[str, Any]:
    return {
        "id": app.id,
        "application_code": app.application_code,
        "posting_id": app.posting_id,
        "job_code": app.job_code,
        "job_title": app.job_title,
        "department": app.department,
        "full_name": app.full_name,
        "email": app.email,
        "phone": app.phone,
        "date_of_birth": app.date_of_birth,
        "age_years": app.age_years,
        "city_location": app.city_location,
        "tenth_school": app.tenth_school,
        "tenth_board": app.tenth_board,
        "tenth_year": app.tenth_year,
        "tenth_percentage": app.tenth_percentage,
        "twelfth_college": app.twelfth_college,
        "twelfth_stream": app.twelfth_stream,
        "twelfth_year": app.twelfth_year,
        "twelfth_percentage": app.twelfth_percentage,
        "studied_colleges": _parse_json_list(app.studied_colleges_json),
        "current_program": app.current_program,
        "current_college_name": app.current_college_name,
        "specialization": app.specialization,
        "graduation_year": app.graduation_year,
        "current_cgpa": app.current_cgpa,
        "additional_educations": _parse_json_list(app.additional_educations_json),
        "id_type": app.id_type,
        "id_number": app.id_number,
        "portfolio_url": app.portfolio_url,
        "cover_note": app.cover_note,
        "resume_filename": app.resume_filename,
        "resume_mime_type": app.resume_mime_type,
        "resume_size": app.resume_size,
        "resume_extracted_text": (app.resume_extracted_text or "")[:1200] if app.resume_extracted_text else None,
        "id_doc_filename": app.id_doc_filename,
        "id_doc_mime_type": app.id_doc_mime_type,
        "id_doc_size": app.id_doc_size,
        "id_extracted_text": (app.id_extracted_text or "")[:1200] if app.id_extracted_text else None,
        "ai_confidence_score": round(float(app.ai_confidence_score or 0.0), 2),
        "detected_keywords": _parse_json_list(app.detected_keywords),
        "eligibility_passed": app.eligibility_passed,
        "eligibility_notes": app.eligibility_notes,
        "status": app.status,
        "rejection_reason": app.rejection_reason,
        "admin_notes": app.admin_notes,
        "reviewed_by": app.reviewed_by,
        "validated_at": app.validated_at.isoformat() if app.validated_at else None,
        "valid_until": app.valid_until,
        "dpdp_consent_given": bool(getattr(app, "dpdp_consent_given", True)),
        "dpdp_consent_version": getattr(app, "dpdp_consent_version", "2026-DPDP-v1"),
        "dpdp_consent_at": app.dpdp_consent_at.isoformat() if getattr(app, "dpdp_consent_at", None) else None,
        "hired_employee_id": hired_employee_id,
        "created_at": app.created_at.isoformat() if app.created_at else None,
        "updated_at": app.updated_at.isoformat() if app.updated_at else None,
    }


async def generate_next_application_code(db: AsyncSession) -> str:
    """Compute next sequential ConvertXAI Application Reference Code (CXAI-APP-001)."""
    result = await db.execute(select(CareerApplication.application_code))
    existing = {row[0].upper() for row in result.all() if row[0]}

    max_num = 0
    for code in existing:
        m = APP_CODE_REGEX.match(code)
        if m:
            max_num = max(max_num, int(m.group(1)))

    candidate = max_num + 1
    while f"CXAI-APP-{candidate:03d}" in existing:
        candidate += 1
    return f"CXAI-APP-{candidate:03d}"


def extract_resume_text(file_bytes: bytes, filename: str, mime_type: str) -> str:
    """Validate Resume document bytes (PDF/DOCX/DOC/image) and extract searchable text."""
    ext = Path(filename or "").suffix.lower()
    clean_mime = (mime_type or "").split(";")[0].strip().lower()
    if clean_mime not in ALLOWED_RESUME_MIME_TYPES and ext not in ALLOWED_RESUME_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported resume format. Please upload PDF, DOCX, DOC, PNG, JPG, or WebP.",
        )
    if not file_bytes or len(file_bytes) < 16:
        raise HTTPException(status_code=400, detail="Uploaded resume file is empty or corrupted.")
    if len(file_bytes) > MAX_EMPLOYEE_DOC_SIZE:
        raise HTTPException(status_code=400, detail="Resume file exceeds the 10MB limit.")

    if ext == ".docx" or "wordprocessingml" in clean_mime:
        try:
            with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
                if "word/document.xml" in zf.namelist():
                    xml_data = zf.read("word/document.xml")
                    root = ET.fromstring(xml_data)  # noqa: S314
                    texts = [elem.text for elem in root.iter() if elem.text]
                    return " ".join(texts).strip()
        except Exception:
            return ""
        return ""

    if ext == ".doc" or clean_mime == "application/msword":
        return ""

    if clean_mime == "application/pdf" or ext == ".pdf":
        return extract_document_text(file_bytes, filename, "application/pdf")

    return extract_document_text(file_bytes, filename, clean_mime)


def validate_and_extract_id_proof(file_bytes: bytes, filename: str, mime_type: str) -> Tuple[str, str]:
    """Validate applicant identity proof (PNG/JPG/WebP/PDF) and return (effective_mime, extracted_text)."""
    ext = Path(filename or "").suffix.lower()
    clean_mime = (mime_type or "").split(";")[0].strip().lower()
    if clean_mime not in ALLOWED_EMPLOYEE_DOC_MIME_TYPES and ext not in ALLOWED_EMPLOYEE_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported ID document format. Please upload PNG, JPG, WebP, or PDF.",
        )
    if not file_bytes or len(file_bytes) < 16:
        raise HTTPException(status_code=400, detail="Uploaded ID document is empty or corrupted.")
    if len(file_bytes) > MAX_EMPLOYEE_DOC_SIZE:
        raise HTTPException(status_code=400, detail="ID document exceeds the 10MB limit.")

    from app.security.file_validation_hardening import detect_mime_from_magic_bytes

    detected_mime, is_dangerous = detect_mime_from_magic_bytes(file_bytes[:512])
    if is_dangerous:
        raise HTTPException(status_code=400, detail="Uploaded ID document failed security content validation.")

    effective_mime = (
        detected_mime
        if detected_mime in ALLOWED_EMPLOYEE_DOC_MIME_TYPES
        else (
            clean_mime
            if clean_mime in ALLOWED_EMPLOYEE_DOC_MIME_TYPES
            else ("application/pdf" if ext == ".pdf" else "image/png")
        )
    )
    if effective_mime != "application/pdf" and _has_valid_image_header(file_bytes):
        # Also runs Pillow OCR when available
        extracted = extract_document_text(file_bytes, filename, effective_mime)
    else:
        extracted = extract_document_text(file_bytes, filename, effective_mime)
    return effective_mime, extracted


def _score_applicant_documents(
    resume_text: str,
    id_text: str,
    full_name: str,
    id_number: str,
    current_college: str,
) -> Tuple[float, List[str]]:
    combined = re.sub(r"[^\w\s]", " ", f"{resume_text} {id_text}".lower())
    if not combined.strip():
        return 0.0, []

    detected: List[str] = []
    score = 0.0

    name_tokens = [tok for tok in full_name.lower().split() if len(tok) > 2]
    matched_names = [tok for tok in name_tokens if tok in combined]
    if name_tokens and matched_names:
        score += (len(matched_names) / len(name_tokens)) * 35.0
        detected.append(f"name_match:{','.join(matched_names)}")

    compact_id = re.sub(r"[\s\-_]", "", (id_number or "").lower())
    compact_text = re.sub(r"[\s\-_]", "", combined)
    if compact_id and len(compact_id) >= 4 and compact_id in compact_text:
        score += 30.0
        detected.append("id_number_match")

    college_tokens = [tok for tok in re.sub(r"[^\w\s]", " ", current_college.lower()).split() if len(tok) > 2]
    matched_college = [tok for tok in college_tokens if tok in combined]
    if college_tokens and matched_college:
        score += 15.0
        detected.append("college_match")

    resume_kws = [
        kw
        for kw in ("education", "experience", "skills", "project", "cgpa", "b.tech", "b.com", "degree", "resume")
        if kw in combined
    ]
    if resume_kws:
        detected.extend(resume_kws)
        score += min(20.0, len(resume_kws) * 5.0)

    return round(min(1.0, score / 100.0), 2), sorted(set(detected))


def _sanitize_json_entries(raw_json: Optional[str], max_items: int = 10) -> str:
    if not raw_json or not raw_json.strip():
        return "[]"
    try:
        parsed = json.loads(raw_json)
        if not isinstance(parsed, list):
            return "[]"
        cleaned = [item for item in parsed[:max_items] if isinstance(item, dict)]
        return json.dumps(cleaned)
    except Exception:
        return "[]"


async def submit_career_application(
    db: AsyncSession,
    *,
    posting_id: str,
    full_name: str,
    email: str,
    phone: str,
    date_of_birth: str,
    city_location: str,
    tenth_school: str,
    tenth_board: str,
    tenth_year: str,
    tenth_percentage: float,
    twelfth_college: str,
    twelfth_stream: str,
    twelfth_year: str,
    twelfth_percentage: float,
    studied_colleges_json: Optional[str],
    current_program: str,
    current_college_name: str,
    specialization: str,
    graduation_year: str,
    current_cgpa: float,
    additional_educations_json: Optional[str],
    id_type: str,
    id_number: str,
    portfolio_url: Optional[str],
    cover_note: Optional[str],
    resume_bytes: bytes,
    resume_filename: str,
    resume_mime_type: str,
    id_bytes: bytes,
    id_filename: str,
    id_mime_type: str,
    dpdp_consent: Optional[bool] = None,
    guardian_name: Optional[str] = None,
    guardian_email: Optional[str] = None,
) -> CareerApplication:
    """Validate 4-step candidate details & uploads, check eligibility, and persist application."""
    if dpdp_consent is False:
        raise HTTPException(
            status_code=400,
            detail="Explicit affirmative consent under the DPDP Act is required to process your career application, resume, and ID proof.",
        )

    await ensure_seed_career_postings(db)

    posting = (await db.execute(select(CareerPosting).where(CareerPosting.id == posting_id))).scalar_one_or_none()
    if not posting or not posting.is_active:
        raise HTTPException(status_code=404, detail="Selected career position is no longer active.")

    clean_name = normalize_full_name(full_name)
    clean_email = normalize_email(email)
    clean_phone = normalize_phone(phone)
    age_years = compute_age_from_dob(date_of_birth)
    clean_guardian_name: Optional[str] = None
    clean_guardian_email: Optional[str] = None
    if age_years < 18:
        g_name = (guardian_name or "").strip()
        g_email = (guardian_email or "").strip().lower()
        if len(g_name) < 2 or "@" not in g_email or "." not in g_email.split("@")[-1]:
            raise HTTPException(
                status_code=400,
                detail="Under DPDP Act Section 9, applicants under 18 years require parent or legal guardian name and email consent.",
            )
        clean_guardian_name = g_name
        clean_guardian_email = g_email
    tenth_pct = validate_percentage(tenth_percentage, "10th percentage")
    twelfth_pct = validate_percentage(twelfth_percentage, "12th percentage")
    cgpa_val = validate_cgpa(current_cgpa)

    dup = await db.execute(
        select(CareerApplication.id).where(
            CareerApplication.posting_id == posting.id,
            CareerApplication.email == clean_email,
        )
    )
    if dup.scalar_one_or_none():
        raise HTTPException(
            status_code=409,
            detail=f"You have already applied for {posting.title} with '{clean_email}'.",
        )

    if len((current_college_name or "").strip()) < 2:
        raise HTTPException(status_code=400, detail="Please enter your present college/university name.")
    if len((id_number or "").strip()) < 3:
        raise HTTPException(status_code=400, detail="Please enter a valid identity document number.")

    resume_text = extract_resume_text(resume_bytes, resume_filename, resume_mime_type)
    eff_id_mime, id_text = validate_and_extract_id_proof(id_bytes, id_filename, id_mime_type)

    app_id = str(uuid.uuid4())
    app_code = await generate_next_application_code(db)
    safe_resume_name = Path(resume_filename or "resume.pdf").name
    safe_id_name = Path(id_filename or "id-proof.png").name
    eff_resume_mime = (resume_mime_type or "").split(";")[0].strip().lower() or "application/pdf"

    resume_path = generate_storage_path(user_id=app_id, filename=safe_resume_name, subfolder="career_resumes")
    id_doc_path = generate_storage_path(user_id=app_id, filename=safe_id_name, subfolder="career_ids")

    await storage.upload(file_bytes=resume_bytes, path=resume_path, content_type=eff_resume_mime)
    await storage.upload(file_bytes=id_bytes, path=id_doc_path, content_type=eff_id_mime)

    confidence, keywords = _score_applicant_documents(
        resume_text=resume_text,
        id_text=id_text,
        full_name=clean_name,
        id_number=id_number,
        current_college=current_college_name,
    )

    # Evaluate eligibility vs posting criteria
    eligibility_issues: List[str] = []
    if age_years < posting.min_age or age_years > posting.max_age:
        eligibility_issues.append(f"Age {age_years} outside {posting.min_age}-{posting.max_age} yrs range")
    if tenth_pct < posting.min_tenth_percentage:
        eligibility_issues.append(f"10th {tenth_pct}% below {posting.min_tenth_percentage}% minimum")
    if twelfth_pct < posting.min_twelfth_percentage:
        eligibility_issues.append(f"12th {twelfth_pct}% below {posting.min_twelfth_percentage}% minimum")
    if cgpa_val < posting.min_cgpa:
        eligibility_issues.append(f"CGPA {cgpa_val} below {posting.min_cgpa} minimum")

    eligibility_passed = len(eligibility_issues) == 0
    eligibility_notes = (
        "Meets all age, percentage, and CGPA eligibility rules."
        if eligibility_passed
        else "; ".join(eligibility_issues)
    )

    record = CareerApplication(
        id=app_id,
        application_code=app_code,
        posting_id=posting.id,
        job_code=posting.job_code,
        job_title=posting.title,
        department=posting.department,
        full_name=clean_name,
        email=clean_email,
        phone=clean_phone,
        date_of_birth=date_of_birth.strip(),
        age_years=age_years,
        city_location=(city_location or "").strip() or "India",
        tenth_school=(tenth_school or "").strip(),
        tenth_board=(tenth_board or "CBSE / State Board").strip(),
        tenth_year=(tenth_year or "").strip(),
        tenth_percentage=tenth_pct,
        twelfth_college=(twelfth_college or "").strip(),
        twelfth_stream=(twelfth_stream or "Intermediate / 12th").strip(),
        twelfth_year=(twelfth_year or "").strip(),
        twelfth_percentage=twelfth_pct,
        studied_colleges_json=_sanitize_json_entries(studied_colleges_json),
        current_program=(current_program or "B.Tech").strip(),
        current_college_name=current_college_name.strip(),
        specialization=(specialization or "").strip() or "General",
        graduation_year=(graduation_year or "").strip(),
        current_cgpa=cgpa_val,
        additional_educations_json=_sanitize_json_entries(additional_educations_json),
        id_type=(id_type or "Government / College ID").strip(),
        id_number=id_number.strip().upper(),
        portfolio_url=portfolio_url.strip() if portfolio_url and portfolio_url.strip() else None,
        cover_note=cover_note.strip() if cover_note and cover_note.strip() else None,
        resume_filename=safe_resume_name,
        resume_path=resume_path,
        resume_mime_type=eff_resume_mime,
        resume_size=len(resume_bytes),
        resume_extracted_text=resume_text[:4000] if resume_text else None,
        id_doc_filename=safe_id_name,
        id_doc_path=id_doc_path,
        id_doc_mime_type=eff_id_mime,
        id_doc_size=len(id_bytes),
        id_extracted_text=id_text[:4000] if id_text else None,
        ai_confidence_score=confidence,
        detected_keywords=json.dumps(keywords),
        eligibility_passed=eligibility_passed,
        eligibility_notes=eligibility_notes,
        status=CareerApplicationStatus.PENDING_VERIFICATION.value,
        dpdp_consent_given=True if dpdp_consent is None else bool(dpdp_consent),
        dpdp_consent_version="2026-DPDP-v1",
        dpdp_consent_at=datetime.now(timezone.utc).replace(tzinfo=None),
        guardian_name=clean_guardian_name,
        guardian_email=clean_guardian_email,
    )
    db.add(record)
    await db.flush()
    return record


def apply_application_verification(
    record: CareerApplication,
    *,
    action: str,
    reviewer: str,
    valid_until: Optional[str] = None,
    reason: Optional[str] = None,
    admin_notes: Optional[str] = None,
) -> CareerApplication:
    """Apply Admin verification / shortlist / reject / hire transition on an application."""
    clean_action = (action or "").strip().lower()
    now = _utcnow_naive()
    parsed_valid_until = normalize_valid_until(valid_until) if valid_until and valid_until.strip() else None

    if clean_action == "verify":
        record.status = CareerApplicationStatus.VERIFIED.value
        record.rejection_reason = None
        record.valid_until = parsed_valid_until or record.valid_until or default_valid_until_iso(90)
    elif clean_action == "shortlist":
        record.status = CareerApplicationStatus.SHORTLISTED.value
        record.rejection_reason = None
        record.valid_until = parsed_valid_until or record.valid_until or default_valid_until_iso(90)
    elif clean_action == "hire":
        record.status = CareerApplicationStatus.HIRED.value
        record.rejection_reason = None
        record.valid_until = parsed_valid_until or record.valid_until or default_valid_until_iso(365)
    elif clean_action == "reject":
        record.status = CareerApplicationStatus.REJECTED.value
        record.rejection_reason = (reason or "Application or documents could not be verified.").strip()
    elif clean_action == "reset":
        record.status = CareerApplicationStatus.PENDING_VERIFICATION.value
        record.rejection_reason = None
        record.valid_until = parsed_valid_until
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid verification action. Must be: verify, shortlist, hire, reject, or reset.",
        )

    if admin_notes is not None:
        record.admin_notes = admin_notes.strip() or None
    record.reviewed_by = reviewer
    record.validated_at = now
    record.updated_at = now
    return record


async def onboard_hired_applicant_to_employee(
    db: AsyncSession,
    app_record: CareerApplication,
    *,
    reviewer: str,
    valid_until: Optional[str] = None,
    employee_id: Optional[str] = None,
) -> CompanyEmployee:
    """Create or link a verified CompanyEmployee profile when Admin hires an applicant."""
    clean_email = normalize_email(app_record.email)
    existing = (
        await db.execute(select(CompanyEmployee).where(CompanyEmployee.email == clean_email))
    ).scalar_one_or_none()
    resolved_valid_until = (
        normalize_valid_until(valid_until)
        if valid_until and valid_until.strip()
        else (app_record.valid_until or default_valid_until_iso(365))
    )
    now = _utcnow_naive()

    if existing:
        existing.status = EmployeeStatus.ACTIVE.value
        existing.verification_status = EmployeeVerificationStatus.VERIFIED.value
        existing.reviewed_by = reviewer
        existing.validated_at = now
        existing.valid_until = resolved_valid_until or existing.valid_until
        existing.role_title = app_record.job_title
        existing.department = app_record.department
        existing.updated_at = now
        await db.flush()
        return existing

    employee = await create_employee_record(
        db,
        full_name=app_record.full_name,
        email=clean_email,
        phone=app_record.phone or "",
        employee_id=employee_id,
        department=app_record.department,
        role_title=app_record.job_title,
        joining_date=date.today().isoformat(),
        status=EmployeeStatus.ACTIVE.value,
        verification_status=EmployeeVerificationStatus.VERIFIED.value,
        valid_until=resolved_valid_until,
        notes=f"Hired from Career Application {app_record.application_code} ({app_record.job_code}).",
        default_status=EmployeeStatus.ACTIVE.value,
        default_verification_status=EmployeeVerificationStatus.VERIFIED.value,
        created_by=reviewer,
    )

    if app_record.id_doc_path:
        try:
            doc_bytes = await storage.download(app_record.id_doc_path)
            emp_doc_path = generate_storage_path(
                user_id=employee.id,
                filename=app_record.id_doc_filename or f"{employee.employee_id}_id.png",
                subfolder="employee_ids",
            )
            await storage.upload(
                file_bytes=doc_bytes,
                path=emp_doc_path,
                content_type=app_record.id_doc_mime_type or "image/png",
            )
            employee.id_document_filename = app_record.id_doc_filename
            employee.id_document_path = emp_doc_path
            employee.id_document_mime_type = app_record.id_doc_mime_type
            employee.id_document_size = app_record.id_doc_size
            employee.extracted_text = app_record.id_extracted_text
            employee.ai_confidence_score = app_record.ai_confidence_score
            employee.detected_keywords = app_record.detected_keywords
        except Exception as exc:
            logger.warning(f"Could not clone verified ID document to hired employee {employee.employee_id}: {exc}")

    await db.flush()
    return employee


def serialize_public_hiring_status(app: CareerApplication) -> Dict[str, Any]:
    """Serialize candidate's own non-PII hiring process stage for /api/careers/track."""
    status_val = (app.status or CareerApplicationStatus.PENDING_VERIFICATION.value).lower()
    stage_order = {
        CareerApplicationStatus.PENDING_VERIFICATION.value: 1,
        CareerApplicationStatus.VERIFIED.value: 2,
        CareerApplicationStatus.SHORTLISTED.value: 3,
        CareerApplicationStatus.HIRED.value: 4,
    }
    current_step = stage_order.get(status_val, 2)
    is_rejected = status_val == CareerApplicationStatus.REJECTED.value

    def _stage_state(step_num: int) -> str:
        if is_rejected:
            if step_num == 1:
                return "completed"
            if step_num == 2:
                return "rejected"
            return "upcoming"
        if step_num < current_step or (step_num == 4 and status_val == CareerApplicationStatus.HIRED.value):
            return "completed"
        if step_num == current_step:
            return "current"
        return "upcoming"

    stages = [
        {
            "step": 1,
            "key": "submitted",
            "title": "Application Submitted",
            "detail": "4-step personal, academic & ID form received.",
            "state": _stage_state(1),
        },
        {
            "step": 2,
            "key": "verified",
            "title": "Document & Eligibility Verification",
            "detail": "Admin verification of Resume, Valid ID & marks.",
            "state": _stage_state(2),
        },
        {
            "step": 3,
            "key": "shortlisted",
            "title": "Shortlisted & Domain Assessment",
            "detail": "Technical/commerce evaluation and interview round.",
            "state": _stage_state(3),
        },
        {
            "step": 4,
            "key": "hired",
            "title": "Final Selection & Onboarding",
            "detail": "Offer confirmed and team onboarding initiated.",
            "state": _stage_state(4),
        },
    ]

    return {
        "found": True,
        "application_code": app.application_code,
        "job_code": app.job_code,
        "job_title": app.job_title,
        "department": app.department,
        "status": status_val,
        "eligibility_passed": app.eligibility_passed,
        "eligibility_notes": app.eligibility_notes,
        "valid_until": app.valid_until,
        "rejection_reason": app.rejection_reason if is_rejected else None,
        "submitted_at": app.created_at.isoformat() if app.created_at else None,
        "validated_at": app.validated_at.isoformat() if app.validated_at else None,
        "updated_at": app.updated_at.isoformat() if app.updated_at else None,
        "stages": stages,
    }


async def lookup_candidate_hiring_status(
    db: AsyncSession,
    *,
    application_code: str,
    email: str,
) -> Dict[str, Any]:
    """Verify both application code and email match before returning candidate hiring status."""
    clean_code = " ".join((application_code or "").split()).upper()
    clean_email = (email or "").strip().lower()
    if not clean_code or not clean_email or "@" not in clean_email:
        raise HTTPException(
            status_code=400,
            detail="Please provide both a valid Application Code (e.g. CXAI-APP-001) and registered Email.",
        )

    record = (
        await db.execute(
            select(CareerApplication).where(
                func.upper(CareerApplication.application_code) == clean_code,
                func.lower(CareerApplication.email) == clean_email,
            )
        )
    ).scalar_one_or_none()
    if not record:
        raise HTTPException(
            status_code=404,
            detail="No matching application found for that Application Code and Email address.",
        )
    return serialize_public_hiring_status(record)


async def withdraw_career_application(
    db: AsyncSession,
    *,
    application_code: str,
    email: str,
    reason: Optional[str] = None,
) -> Dict[str, Any]:
    """
    DPDP Act Section 6(4) & Section 12 — Candidate withdrawal and permanent erasure
    of career application record and uploaded resume/ID documents.
    """
    clean_code = " ".join((application_code or "").split()).upper()
    clean_email = (email or "").strip().lower()
    if not clean_code or not clean_email or "@" not in clean_email:
        raise HTTPException(
            status_code=400,
            detail="Please provide both your Application Code (e.g. CXAI-APP-001) and registered Email.",
        )

    record = (
        await db.execute(
            select(CareerApplication).where(
                func.upper(CareerApplication.application_code) == clean_code,
                func.lower(CareerApplication.email) == clean_email,
            )
        )
    ).scalar_one_or_none()
    if not record:
        raise HTTPException(
            status_code=404,
            detail="No matching application found for that Application Code and Email address.",
        )

    for key in (record.resume_path, record.id_doc_path):
        if key:
            try:
                await storage.delete(key)
            except Exception as err:
                logger.warning(f"[DPDP Careers] Storage cleanup warning for '{key}': {err}")

    code = record.application_code
    job_title = record.job_title
    await db.delete(record)
    await db.commit()
    logger.info(f"[DPDP Careers] Withdrew & erased application {code} reason='{reason or 'unspecified'}'")

    return {
        "success": True,
        "application_code": code,
        "job_title": job_title,
        "message": (
            f"Application {code} along with uploaded resume and identity proof has been permanently withdrawn "
            "and erased under the DPDP Act."
        ),
        "grievance_email": "grievance@ConvertXAI.com",
    }
