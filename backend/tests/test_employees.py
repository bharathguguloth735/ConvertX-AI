"""
Tests for Admin-Only ConvertXAI Company Employee Directory, Validation, Document Upload & Valid Dates.
"""

import io

import fitz
import pytest
from app.database import create_tables
from app.models.employee import CompanyEmployee


@pytest.fixture(autouse=True)
async def _prepare_and_clean_employees(sync_db):
    """Ensure employee table exists and isolate test state per test function."""
    await create_tables()
    sync_db.query(CompanyEmployee).delete()
    sync_db.commit()
    yield
    sync_db.query(CompanyEmployee).delete()
    sync_db.commit()


@pytest.mark.asyncio
async def test_public_employee_endpoints_removed_and_admin_endpoints_guarded(async_client, auth_headers):
    """Public /api/employees/* routes must not exist and all /api/admin/employees/* require admin auth."""
    # Public routes removed (404 / 405 must never expose employee creation or validation)
    for method, path in [
        ("GET", "/api/employees/next-id"),
        ("GET", "/api/employees/validate?employee_id=CXAI-EMP-001"),
        ("POST", "/api/employees/join"),
        ("POST", "/api/employees/upload-document"),
    ]:
        res = await async_client.request(method, path)
        assert res.status_code == 404, f"Expected 404 for removed public route {method} {path}, got {res.status_code}"

    # Admin employee endpoints reject unauthenticated callers (401)
    assert (await async_client.get("/api/admin/employees")).status_code == 401
    assert (await async_client.get("/api/admin/employees/next-id")).status_code == 401
    assert (
        await async_client.get("/api/admin/employees/validate", params={"employee_id": "CXAI-EMP-001"})
    ).status_code == 401

    # Admin employee endpoints reject standard non-admin users (403)
    assert (await async_client.get("/api/admin/employees", headers=auth_headers)).status_code == 403
    assert (await async_client.get("/api/admin/employees/next-id", headers=auth_headers)).status_code == 403
    assert (
        await async_client.get(
            "/api/admin/employees/validate",
            params={"employee_id": "CXAI-EMP-001"},
            headers=auth_headers,
        )
    ).status_code == 403
    assert (
        await async_client.post(
            "/api/admin/employees",
            headers=auth_headers,
            json={
                "full_name": "Blocked User",
                "email": "blocked@convertxai.com",
                "phone": "+91 91111 22222",
            },
        )
    ).status_code == 403


@pytest.mark.asyncio
async def test_admin_sequential_custom_ids_and_conflicts(async_client, admin_auth_headers):
    """Admin can generate sequential CXAI-EMP-XXX IDs, use custom uppercase IDs, and reject duplicates."""
    preview_1 = await async_client.get("/api/admin/employees/next-id", headers=admin_auth_headers)
    assert preview_1.status_code == 200
    assert preview_1.json()["next_employee_id"] == "CXAI-EMP-001"

    create_1 = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "full_name": "Aarav Sharma",
            "email": "aarav@convertxai.com",
            "phone": "+91 98765 43210",
            "department": "Engineering",
            "role_title": "Full Stack Engineer",
            "joining_date": "2026-11-29",
        },
    )
    assert create_1.status_code == 201
    emp1 = create_1.json()["employee"]
    assert emp1["employee_id"] == "CXAI-EMP-001"
    assert emp1["status"] == "active"

    preview_2 = await async_client.get("/api/admin/employees/next-id", headers=admin_auth_headers)
    assert preview_2.status_code == 200
    assert preview_2.json()["next_employee_id"] == "CXAI-EMP-002"

    # Blank custom ID falls back to next sequential ID
    create_2 = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "employee_id": "   ",
            "full_name": "Meera Nair",
            "email": "meera@convertxai.com",
            "phone": "+91 90000 11111",
            "status": "onboarding",
        },
    )
    assert create_2.status_code == 201
    assert create_2.json()["employee"]["employee_id"] == "CXAI-EMP-002"
    assert create_2.json()["employee"]["status"] == "onboarding"

    # Custom lowercase ID normalizes uppercase
    custom_res = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "employee_id": "emp-custom-9",
            "full_name": "Rohan Verma",
            "email": "Rohan.Verma@ConvertXAI.com",
            "phone": "+91 98888 77777",
        },
    )
    assert custom_res.status_code == 201
    assert custom_res.json()["employee"]["employee_id"] == "EMP-CUSTOM-9"
    assert custom_res.json()["employee"]["email"] == "rohan.verma@convertxai.com"

    # Duplicate employee_id or email returns 409
    dup_id = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "employee_id": "EMP-CUSTOM-9",
            "full_name": "Duplicate ID",
            "email": "other@convertxai.com",
            "phone": "+91 97777 66666",
        },
    )
    assert dup_id.status_code == 409

    dup_email = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "full_name": "Duplicate Mail",
            "email": "rohan.verma@convertxai.com",
            "phone": "+91 96666 55555",
        },
    )
    assert dup_email.status_code == 409


@pytest.mark.asyncio
async def test_admin_validate_upload_document_and_valid_until_lifecycle(
    async_client, admin_auth_headers, admin_token, sample_png_bytes
):
    """Admin can lookup/validate Employee ID, upload/view PNG & PDF documents, set Valid Until dates, expire, and reject."""
    create_res = await async_client.post(
        "/api/admin/employees",
        headers=admin_auth_headers,
        json={
            "full_name": "Kavya Menon",
            "email": "kavya@convertxai.com",
            "phone": "+91 98111 22334",
            "department": "Operations",
            "role_title": "People Ops Lead",
            "joining_date": "2026-11-29",
            "status": "onboarding",
        },
    )
    assert create_res.status_code == 201
    emp = create_res.json()["employee"]
    rec_id = emp["id"]
    emp_id = emp["employee_id"]

    # Validate lookup inside Admin Panel before verification
    pre_val = await async_client.get(
        "/api/admin/employees/validate",
        params={"employee_id": emp_id},
        headers=admin_auth_headers,
    )
    assert pre_val.status_code == 200
    assert pre_val.json()["valid"] is False
    assert pre_val.json()["employee"]["verification_status"] == "unverified"

    # Admin uploads PNG badge with explicit Valid Until date -> auto-verified & activated
    png_upload = await async_client.post(
        f"/api/admin/employees/{rec_id}/upload-document",
        headers=admin_auth_headers,
        data={"valid_until": "2028-12-31", "auto_verify": "true"},
        files={"file": ("kavya-badge.png", sample_png_bytes, "image/png")},
    )
    assert png_upload.status_code == 200
    uploaded_emp = png_upload.json()["employee"]
    assert uploaded_emp["has_document"] is True
    assert uploaded_emp["verification_status"] == "verified"
    assert uploaded_emp["valid_until"] == "2028-12-31"
    assert uploaded_emp["is_valid"] is True
    assert uploaded_emp["status"] == "active"

    # View document bytes using Bearer AND ?token= query parameter
    doc_bearer = await async_client.get(f"/api/admin/employees/{rec_id}/document", headers=admin_auth_headers)
    assert doc_bearer.status_code == 200
    assert doc_bearer.content == sample_png_bytes

    doc_query = await async_client.get(f"/api/admin/employees/{rec_id}/document", params={"token": admin_token})
    assert doc_query.status_code == 200
    assert doc_query.content == sample_png_bytes

    # Upload rich PDF document -> AI scorer detects keywords and populates confidence score
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        fitz.Point(50, 72),
        f"ConvertXAI Employee Identity Card\nName: Kavya Menon\nEmployee ID: {emp_id}\nOperations",
        fontsize=12,
    )
    pdf_buf = io.BytesIO()
    doc.save(pdf_buf)
    doc.close()

    pdf_upload = await async_client.post(
        f"/api/admin/employees/{rec_id}/upload-document",
        headers=admin_auth_headers,
        data={"valid_until": "2029-01-15", "auto_verify": "true"},
        files={"file": ("kavya-id.pdf", pdf_buf.getvalue(), "application/pdf")},
    )
    assert pdf_upload.status_code == 200
    assert pdf_upload.json()["employee"]["ai_confidence_score"] >= 0.55
    assert pdf_upload.json()["employee"]["valid_until"] == "2029-01-15"

    # Approving with a past Valid Until date is rejected (400)
    past_approve_res = await async_client.post(
        f"/api/admin/employees/{rec_id}/validate",
        headers=admin_auth_headers,
        json={"action": "approve", "valid_until": "2020-01-01"},
    )
    assert past_approve_res.status_code == 400

    # Admin updates Valid Until date explicitly
    approve_res = await async_client.post(
        f"/api/admin/employees/{rec_id}/validate",
        headers=admin_auth_headers,
        json={"action": "approve", "valid_until": "2029-06-30"},
    )
    assert approve_res.status_code == 200
    assert "(verified)" in approve_res.json()["message"]
    assert approve_res.json()["employee"]["valid_until"] == "2029-06-30"
    assert approve_res.json()["employee"]["is_valid"] is True

    # Validate lookup now reports Valid
    post_val = await async_client.get(
        "/api/admin/employees/validate",
        params={"employee_id": emp_id},
        headers=admin_auth_headers,
    )
    assert post_val.status_code == 200
    assert post_val.json()["valid"] is True
    assert post_val.json()["employee"]["valid_until"] == "2029-06-30"

    # Admin marks expired & filters ?verification_status=expired
    expire_res = await async_client.post(
        f"/api/admin/employees/{rec_id}/validate",
        headers=admin_auth_headers,
        json={"action": "expire"},
    )
    assert expire_res.status_code == 200
    assert "(expired)" in expire_res.json()["message"]
    assert expire_res.json()["employee"]["verification_status"] == "expired"
    assert expire_res.json()["employee"]["is_expired"] is True
    assert expire_res.json()["employee"]["is_valid"] is False

    expired_list = await async_client.get(
        "/api/admin/employees",
        params={"verification_status": "expired"},
        headers=admin_auth_headers,
    )
    assert expired_list.status_code == 200
    assert expired_list.json()["total"] == 1
    assert expired_list.json()["verification_summary"]["expired"] == 1

    # Admin rejects credential and deletes record
    reject_res = await async_client.post(
        f"/api/admin/employees/{rec_id}/validate",
        headers=admin_auth_headers,
        json={"action": "reject", "reason": "Blurry ID photo"},
    )
    assert reject_res.status_code == 200
    assert "(rejected)" in reject_res.json()["message"]
    assert reject_res.json()["employee"]["verification_status"] == "rejected"
    assert reject_res.json()["employee"]["rejection_reason"] == "Blurry ID photo"

    del_res = await async_client.delete(f"/api/admin/employees/{rec_id}", headers=admin_auth_headers)
    assert del_res.status_code == 200
    assert (
        await async_client.get(
            "/api/admin/employees/validate", params={"employee_id": emp_id}, headers=admin_auth_headers
        )
    ).status_code == 404
