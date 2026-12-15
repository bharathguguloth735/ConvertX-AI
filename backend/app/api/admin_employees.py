"""
ConvertXAI — Admin Employee Management & Validation Router
Provides directory listing, search/filtering, employee creation (auto-ID or custom),
document upload/viewing, Admin validation with custom Valid Until dates, updates, and removal.
"""

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AuditLog, User
from app.models.employee import CompanyEmployee, EmployeeStatus, EmployeeVerificationStatus
from app.security.dependencies import require_admin
from app.services.employee_service import (
    apply_employee_validation,
    compute_validity_metadata,
    create_employee_record,
    generate_next_employee_id,
    normalize_employee_id,
    process_employee_document_upload,
    serialize_employee,
    update_employee_record,
)
from app.services.storage.storage_service import storage

router = APIRouter(tags=["Admin Employees"])


def _record_audit(db: AsyncSession, admin_id: str, action: str, details: str) -> None:
    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


class AdminEmployeeCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    phone: str = Field(..., min_length=7, max_length=50)
    employee_id: Optional[str] = Field(None, max_length=50)
    department: Optional[str] = Field("Engineering", max_length=120)
    role_title: Optional[str] = Field("Team Member", max_length=120)
    joining_date: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(EmployeeStatus.ACTIVE.value, max_length=30)
    verification_status: Optional[str] = Field(EmployeeVerificationStatus.UNVERIFIED.value, max_length=50)
    valid_until: Optional[str] = Field(None, max_length=20)
    notes: Optional[str] = Field(None, max_length=1000)


class AdminEmployeeUpdateRequest(BaseModel):
    employee_id: Optional[str] = Field(None, max_length=50)
    full_name: Optional[str] = Field(None, min_length=2, max_length=255)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, min_length=7, max_length=50)
    department: Optional[str] = Field(None, max_length=120)
    role_title: Optional[str] = Field(None, max_length=120)
    joining_date: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, max_length=30)
    verification_status: Optional[str] = Field(None, max_length=50)
    valid_until: Optional[str] = Field(None, max_length=20)
    rejection_reason: Optional[str] = Field(None, max_length=1000)
    notes: Optional[str] = Field(None, max_length=1000)


class AdminEmployeeValidateRequest(BaseModel):
    action: str = Field(..., max_length=30)  # approve | reject | expire | reset
    valid_until: Optional[str] = Field(None, max_length=20)
    reason: Optional[str] = Field(None, max_length=1000)
    activate_employee: bool = True


@router.get("/employees/next-id")
async def get_next_admin_employee_id(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return the next sequential ConvertXAI Employee ID preview inside the Admin Panel."""
    return {"next_employee_id": await generate_next_employee_id(db)}


@router.get("/employees/validate")
async def validate_company_employee_lookup(
    employee_id: str = Query(..., min_length=2, max_length=50),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Validate an Employee ID inside the Admin Panel and inspect validity, proof, and Valid Until date."""
    normalized_id = normalize_employee_id(employee_id)
    if not normalized_id:
        raise HTTPException(status_code=400, detail="Employee ID is required.")

    record = (
        await db.execute(select(CompanyEmployee).where(CompanyEmployee.employee_id == normalized_id))
    ).scalar_one_or_none()
    if not record:
        raise HTTPException(
            status_code=404,
            detail=f"Employee ID '{normalized_id}' was not found in the ConvertXAI directory.",
        )

    validity = compute_validity_metadata(record)
    return {
        "found": True,
        "valid": validity["is_valid"],
        "employee": serialize_employee(record),
    }


@router.get("/employees")
async def list_company_employees(
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    search: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    verification_status: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List company employees with search, lifecycle/verification filters, and validity metadata."""
    today_iso = datetime.now(timezone.utc).date().isoformat()
    filters = []
    if status_filter and status_filter.strip() and status_filter.lower() != "all":
        filters.append(CompanyEmployee.status == status_filter.strip().lower())

    if verification_status and verification_status.strip() and verification_status.lower() != "all":
        clean_ver = verification_status.strip().lower()
        if clean_ver == "expired":
            filters.append(
                and_(
                    CompanyEmployee.verification_status == EmployeeVerificationStatus.VERIFIED.value,
                    CompanyEmployee.valid_until.isnot(None),
                    CompanyEmployee.valid_until < today_iso,
                )
            )
        elif clean_ver == EmployeeVerificationStatus.VERIFIED.value:
            filters.append(
                and_(
                    CompanyEmployee.verification_status == EmployeeVerificationStatus.VERIFIED.value,
                    or_(CompanyEmployee.valid_until.is_(None), CompanyEmployee.valid_until >= today_iso),
                )
            )
        else:
            filters.append(CompanyEmployee.verification_status == clean_ver)

    if search and search.strip():
        from app.security.input_sanitizer import escape_like

        term = f"%{escape_like(search.strip())}%"
        filters.append(
            or_(
                CompanyEmployee.employee_id.ilike(term, escape="\\"),
                CompanyEmployee.full_name.ilike(term, escape="\\"),
                CompanyEmployee.email.ilike(term, escape="\\"),
                CompanyEmployee.phone.ilike(term, escape="\\"),
                CompanyEmployee.department.ilike(term, escape="\\"),
                CompanyEmployee.role_title.ilike(term, escape="\\"),
            )
        )

    stmt = select(CompanyEmployee)
    count_stmt = select(func.count(CompanyEmployee.id))
    for cond in filters:
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    stmt = (
        stmt.order_by(desc(CompanyEmployee.joining_date), desc(CompanyEmployee.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    items = (await db.execute(stmt)).scalars().all()
    filtered_total = await db.scalar(count_stmt) or 0

    status_counts_rows = (
        await db.execute(
            select(CompanyEmployee.status, func.count(CompanyEmployee.id)).group_by(CompanyEmployee.status)
        )
    ).all()
    counts_map = {row[0]: int(row[1]) for row in status_counts_rows}
    active_count = counts_map.get(EmployeeStatus.ACTIVE.value, 0)
    onboarding_count = counts_map.get(EmployeeStatus.ONBOARDING.value, 0)
    inactive_count = counts_map.get(EmployeeStatus.INACTIVE.value, 0)

    all_rows = (
        await db.execute(
            select(
                CompanyEmployee.verification_status,
                CompanyEmployee.valid_until,
                CompanyEmployee.id_document_path,
            )
        )
    ).all()
    ver_counts = {
        "verified": 0,
        "pending_review": 0,
        "unverified": 0,
        "rejected": 0,
        "expired": 0,
        "with_documents": 0,
    }
    for ver_status, valid_until, doc_path in all_rows:
        if doc_path:
            ver_counts["with_documents"] += 1
        st = (ver_status or EmployeeVerificationStatus.UNVERIFIED.value).lower()
        if st == EmployeeVerificationStatus.VERIFIED.value and valid_until and valid_until < today_iso:
            ver_counts["expired"] += 1
        elif st in ver_counts:
            ver_counts[st] += 1

    next_employee_id = await generate_next_employee_id(db)

    return {
        "total": filtered_total,
        "summary": {
            "total": active_count + onboarding_count + inactive_count,
            "active": active_count,
            "onboarding": onboarding_count,
            "inactive": inactive_count,
        },
        "verification_summary": ver_counts,
        "next_employee_id": next_employee_id,
        "items": [serialize_employee(emp) for emp in items],
    }


@router.post("/employees", status_code=status.HTTP_201_CREATED)
async def create_company_employee(
    payload: AdminEmployeeCreateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new company employee from the Admin Portal."""
    record = await create_employee_record(
        db,
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        employee_id=payload.employee_id,
        department=payload.department,
        role_title=payload.role_title,
        joining_date=payload.joining_date,
        status=payload.status,
        verification_status=payload.verification_status,
        valid_until=payload.valid_until,
        notes=payload.notes,
        default_status=EmployeeStatus.ACTIVE.value,
        default_verification_status=EmployeeVerificationStatus.UNVERIFIED.value,
        created_by=admin.email,
    )
    _record_audit(
        db,
        admin.id,
        "employee.created",
        (
            f"employee_id={record.employee_id}; name={record.full_name}; "
            f"status={record.status}; verification={record.verification_status}; valid_until={record.valid_until}"
        ),
    )
    await db.commit()
    await db.refresh(record)
    return {
        "message": f"Employee {record.employee_id} ({record.full_name}) added successfully.",
        "employee": serialize_employee(record),
    }


@router.patch("/employees/{record_id}")
async def update_company_employee(
    record_id: str,
    payload: AdminEmployeeUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update an existing employee's details, Employee ID, lifecycle status, or validity date."""
    record = (await db.execute(select(CompanyEmployee).where(CompanyEmployee.id == record_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Employee record not found")

    await update_employee_record(
        db,
        record,
        employee_id=payload.employee_id,
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        department=payload.department,
        role_title=payload.role_title,
        joining_date=payload.joining_date,
        status=payload.status,
        notes=payload.notes,
        valid_until=payload.valid_until,
        verification_status=payload.verification_status,
        rejection_reason=payload.rejection_reason,
        reviewer=f"ADMIN:{admin.email}",
    )
    _record_audit(
        db,
        admin.id,
        "employee.updated",
        (
            f"employee_id={record.employee_id}; name={record.full_name}; "
            f"status={record.status}; verification={record.verification_status}; valid_until={record.valid_until}"
        ),
    )
    await db.commit()
    await db.refresh(record)
    return {
        "message": f"Employee {record.employee_id} updated successfully.",
        "employee": serialize_employee(record),
    }


@router.post("/employees/{record_id}/validate")
async def validate_company_employee_admin(
    record_id: str,
    payload: AdminEmployeeValidateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Approve, reject, reset, or expire an employee credential and set Valid Until date."""
    record = (await db.execute(select(CompanyEmployee).where(CompanyEmployee.id == record_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Employee record not found")

    apply_employee_validation(
        record,
        action=payload.action,
        valid_until=payload.valid_until,
        reason=payload.reason,
        reviewer=f"ADMIN:{admin.email}",
        activate_employee=payload.activate_employee,
    )
    _record_audit(
        db,
        admin.id,
        f"employee.validation_{payload.action.strip().lower()}",
        (
            f"employee_id={record.employee_id}; verification={record.verification_status}; "
            f"valid_until={record.valid_until}; reason={record.rejection_reason}"
        ),
    )
    await db.commit()
    await db.refresh(record)
    serialized = serialize_employee(record)
    return {
        "message": f"Employee {record.employee_id} validation updated ({serialized['verification_status']}).",
        "employee": serialized,
    }


@router.post("/employees/{record_id}/upload-document")
async def upload_employee_document_admin(
    record_id: str,
    file: UploadFile = File(...),
    valid_until: Optional[str] = Form(None),
    auto_verify: bool = Form(True),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Upload or replace an employee's ID card or proof document from the Admin Portal."""
    record = (await db.execute(select(CompanyEmployee).where(CompanyEmployee.id == record_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Employee record not found")

    if not file.filename:
        raise HTTPException(status_code=400, detail="No document file provided.")

    file_bytes = await file.read()
    updated = await process_employee_document_upload(
        db,
        record,
        file_bytes=file_bytes,
        filename=file.filename,
        mime_type=file.content_type or "application/octet-stream",
        uploaded_by=f"ADMIN:{admin.email}",
        auto_verify=auto_verify,
        valid_until=valid_until,
    )
    _record_audit(
        db,
        admin.id,
        "employee.document_uploaded",
        (
            f"employee_id={updated.employee_id}; file={updated.id_document_filename}; "
            f"verification={updated.verification_status}; valid_until={updated.valid_until}"
        ),
    )
    await db.commit()
    await db.refresh(updated)
    return {
        "message": f"ID document uploaded for {updated.employee_id}.",
        "employee": serialize_employee(updated),
    }


@router.get("/employees/{record_id}/document")
async def get_employee_document_admin(
    record_id: str,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Stream the uploaded employee ID card / verification document inline for Admin inspection."""
    record = (await db.execute(select(CompanyEmployee).where(CompanyEmployee.id == record_id))).scalar_one_or_none()
    if not record or not record.id_document_path:
        raise HTTPException(status_code=404, detail="Employee verification document not found")

    try:
        data = await storage.download(record.id_document_path)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Document file could not be retrieved: {exc}")

    from app.security.file_validation import build_safe_document_response

    return build_safe_document_response(
        data,
        record.id_document_filename,
        record.id_document_mime_type,
        default_filename="employee-id",
    )


@router.delete("/employees/{record_id}")
async def delete_company_employee(
    record_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Remove an employee record and any attached verification document."""
    record = (await db.execute(select(CompanyEmployee).where(CompanyEmployee.id == record_id))).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=404, detail="Employee record not found")

    emp_id = record.employee_id
    full_name = record.full_name
    doc_path = record.id_document_path
    await db.delete(record)
    _record_audit(db, admin.id, "employee.deleted", f"employee_id={emp_id}; name={full_name}")
    await db.commit()

    if doc_path:
        try:
            await storage.delete(doc_path)
        except Exception:
            pass

    return {"message": f"Employee {emp_id} removed from directory.", "id": record_id}
