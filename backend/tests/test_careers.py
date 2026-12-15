"""
Tests for ConvertXAI Enterprise Careers Portal, 4-Step Job Applications,
Resume + Valid ID Uploads, and Admin Panel Applicant Verification.
"""

import io
import json

import fitz
import pytest
from app.database import create_tables
from app.models.career import CareerApplication, CareerPosting
from app.models.employee import CompanyEmployee


@pytest.fixture(autouse=True)
async def _prepare_and_clean_careers(sync_db):
    """Ensure career tables exist and isolate applications/custom postings/hired employees per test."""
    await create_tables()
    sync_db.query(CareerApplication).delete()
    sync_db.query(CareerPosting).filter(CareerPosting.job_code == "CXAI-JOB-SEC-99").delete()
    sync_db.query(CompanyEmployee).filter(CompanyEmployee.email == "aarav.reddy@example.com").delete()
    sync_db.commit()
    yield
    sync_db.query(CareerApplication).delete()
    sync_db.query(CareerPosting).filter(CareerPosting.job_code == "CXAI-JOB-SEC-99").delete()
    sync_db.query(CompanyEmployee).filter(CompanyEmployee.email == "aarav.reddy@example.com").delete()
    sync_db.commit()


@pytest.mark.asyncio
async def test_public_careers_postings_departments_college_and_age_filters(async_client):
    """Public Careers endpoint seeds roles with Department, Eligible Colleges, and Age criteria."""
    res = await async_client.get("/api/careers/postings")
    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["total_roles"] >= 6
    assert "Engineering" in data["departments"]
    assert "Finance & Commerce" in data["departments"]

    first = data["postings"][0]
    assert first["eligible_colleges"]
    assert first["min_age"] >= 18
    assert first["max_age"] >= first["min_age"]

    bcom_res = await async_client.get("/api/careers/postings", params={"degree": "b.com"})
    assert bcom_res.status_code == 200
    assert any("B.Com" in p["eligible_colleges"] for p in bcom_res.json()["postings"])


@pytest.mark.asyncio
async def test_four_step_career_application_and_admin_verification_workflow(
    async_client, auth_headers, admin_auth_headers, admin_token, sample_png_bytes
):
    """Candidate submits 4-step application (DOB, 10th/12th, B.Tech/Degree/B.Com CGPA, Resume+ID) and Admin verifies."""
    postings_res = await async_client.get("/api/careers/postings", params={"department": "Engineering"})
    assert postings_res.status_code == 200
    eng_posting = postings_res.json()["postings"][0]

    # Build a valid PDF resume containing candidate name, degree, CGPA, and ID
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        fitz.Point(50, 72),
        "Resume: Aarav Reddy\nB.Tech Computer Science CGPA 8.65\nJNTU Hyderabad\nID: ABCDE1234F\nSkills Experience Education Projects",
        fontsize=12,
    )
    pdf_buf = io.BytesIO()
    doc.save(pdf_buf)
    doc.close()
    resume_bytes = pdf_buf.getvalue()

    apply_res = await async_client.post(
        "/api/careers/apply",
        data={
            "posting_id": eng_posting["id"],
            "full_name": "Aarav Reddy",
            "email": "aarav.reddy@example.com",
            "phone": "+91 98765 43210",
            "date_of_birth": "2003-05-14",
            "city_location": "Hyderabad, India",
            "tenth_school": "Bhashyam Public School",
            "tenth_board": "SSC",
            "tenth_year": "2019",
            "tenth_percentage": "92.4",
            "twelfth_college": "Narayana Junior College",
            "twelfth_stream": "MPC",
            "twelfth_year": "2021",
            "twelfth_percentage": "94.1",
            "studied_colleges_json": json.dumps(
                [{"institution_name": "Narayana Junior College", "level": "12th", "year_range": "2019-2021"}]
            ),
            "current_program": "B.Tech / B.E.",
            "current_college_name": "JNTU Hyderabad",
            "specialization": "Computer Science",
            "graduation_year": "2025",
            "current_cgpa": "8.65",
            "additional_educations_json": json.dumps(
                [{"program": "Cloud Architecture", "institution_name": "NPTEL", "score_or_cgpa": "91%", "year": "2024"}]
            ),
            "id_type": "PAN Card",
            "id_number": "abcde1234f",
            "portfolio_url": "https://github.com/aarav-dev",
            "cover_note": "Immediate joiner passionate about AI systems.",
        },
        files={
            "resume": ("aarav_resume.pdf", resume_bytes, "application/pdf"),
            "id_document": ("aarav_pan.png", sample_png_bytes, "image/png"),
        },
    )
    assert apply_res.status_code == 201
    app_data = apply_res.json()["application"]
    app_id = app_data["id"]
    assert app_data["application_code"] == "CXAI-APP-001"
    assert app_data["eligibility_passed"] is True
    assert app_data["tenth_percentage"] == 92.4
    assert app_data["twelfth_percentage"] == 94.1
    assert app_data["current_cgpa"] == 8.65
    assert app_data["studied_colleges"][0]["institution_name"] == "Narayana Junior College"
    assert app_data["additional_educations"][0]["program"] == "Cloud Architecture"
    assert app_data["id_number"] == "ABCDE1234F"
    assert app_data["ai_confidence_score"] >= 0.50
    assert app_data["status"] == "pending_verification"

    # Duplicate application to same job rejected with 409
    dup_res = await async_client.post(
        "/api/careers/apply",
        data={
            "posting_id": eng_posting["id"],
            "full_name": "Aarav Reddy",
            "email": "aarav.reddy@example.com",
            "phone": "+91 98765 43210",
            "date_of_birth": "2003-05-14",
            "city_location": "Hyderabad",
            "tenth_school": "School",
            "tenth_board": "SSC",
            "tenth_year": "2019",
            "tenth_percentage": "90",
            "twelfth_college": "College",
            "twelfth_stream": "MPC",
            "twelfth_year": "2021",
            "twelfth_percentage": "90",
            "current_program": "B.Tech / B.E.",
            "current_college_name": "JNTU Hyderabad",
            "specialization": "CSE",
            "graduation_year": "2025",
            "current_cgpa": "8.5",
            "id_type": "PAN Card",
            "id_number": "ABCDE1234F",
        },
        files={
            "resume": ("aarav_resume.pdf", resume_bytes, "application/pdf"),
            "id_document": ("aarav_pan.png", sample_png_bytes, "image/png"),
        },
    )
    assert dup_res.status_code == 409

    # Security guard: unauthenticated & non-admin blocked from viewing applicants or documents
    assert (await async_client.get("/api/admin/careers/applications")).status_code == 401
    assert (await async_client.get("/api/admin/careers/applications", headers=auth_headers)).status_code == 403
    assert (
        await async_client.get(f"/api/admin/careers/applications/{app_id}/resume", headers=auth_headers)
    ).status_code == 403

    # Admin lists, views Resume + ID Document, and verifies candidate with Valid Until date
    admin_list = await async_client.get("/api/admin/careers/applications", headers=admin_auth_headers)
    assert admin_list.status_code == 200
    assert admin_list.json()["summary"]["pending_verification"] == 1

    resume_view = await async_client.get(
        f"/api/admin/careers/applications/{app_id}/resume",
        params={"token": admin_token},
    )
    assert resume_view.status_code == 200
    assert resume_view.content == resume_bytes

    id_view = await async_client.get(
        f"/api/admin/careers/applications/{app_id}/id-document",
        headers=admin_auth_headers,
    )
    assert id_view.status_code == 200
    assert id_view.content == sample_png_bytes

    verify_res = await async_client.post(
        f"/api/admin/careers/applications/{app_id}/verify",
        headers=admin_auth_headers,
        json={
            "action": "verify",
            "valid_until": "2027-06-30",
            "admin_notes": "All marksheets and PAN verified",
        },
    )
    assert verify_res.status_code == 200
    verified = verify_res.json()["application"]
    assert verified["status"] == "verified"
    assert verified["valid_until"] == "2027-06-30"
    assert verified["admin_notes"] == "All marksheets and PAN verified"

    # Candidate tracks their own non-PII hiring stage progression safely; wrong email rejected
    bad_track = await async_client.get(
        "/api/careers/track",
        params={"application_code": "CXAI-APP-001", "email": "stranger@example.com"},
    )
    assert bad_track.status_code == 404

    track_res = await async_client.get(
        "/api/careers/track",
        params={"application_code": "CXAI-APP-001", "email": "aarav.reddy@example.com"},
    )
    assert track_res.status_code == 200
    track_data = track_res.json()
    assert track_data["status"] == "verified"
    assert "id_number" not in track_data
    assert "phone" not in track_data
    assert len(track_data["stages"]) == 4
    assert track_data["stages"][1]["state"] == "current"

    # Admin shortlists then hires candidate & auto-onboards to Company Employee directory
    shortlist_res = await async_client.post(
        f"/api/admin/careers/applications/{app_id}/verify",
        headers=admin_auth_headers,
        json={"action": "shortlist", "admin_notes": "Cleared technical screening"},
    )
    assert shortlist_res.status_code == 200
    assert shortlist_res.json()["application"]["status"] == "shortlisted"

    hire_res = await async_client.post(
        f"/api/admin/careers/applications/{app_id}/verify",
        headers=admin_auth_headers,
        json={
            "action": "hire",
            "valid_until": "2027-12-31",
            "admin_notes": "Offer accepted and Employee ID assigned",
            "onboard_employee": True,
        },
    )
    assert hire_res.status_code == 200
    hire_payload = hire_res.json()
    assert hire_payload["application"]["status"] == "hired"
    assert hire_payload["application"]["hired_employee_id"].startswith("CXAI-EMP-")
    assert hire_payload["hired_employee"]["email"] == "aarav.reddy@example.com"
    assert hire_payload["hired_employee"]["verification_status"] == "verified"

    final_track = await async_client.get(
        "/api/careers/track",
        params={"application_code": "CXAI-APP-001", "email": "aarav.reddy@example.com"},
    )
    assert final_track.status_code == 200
    assert final_track.json()["status"] == "hired"
    assert final_track.json()["stages"][3]["state"] == "completed"
    assert "hired_employee_id" not in final_track.json()

    # Admin creates a custom job posting, edits it, creates an auto-coded posting, and deletes custom postings
    create_job = await async_client.post(
        "/api/admin/careers/postings",
        headers=admin_auth_headers,
        json={
            "job_code": "cxai-job-sec-99",
            "title": "Application Security Trainee",
            "department": "Security",
            "eligible_colleges": "B.Tech / MCA / B.Sc Cyber Security",
            "min_age": 19,
            "max_age": 27,
            "summary": "Perform application security audits and verify enterprise file pipelines.",
            "responsibilities": ["Run API threat reviews"],
            "requirements": ["B.Tech in CS/Security"],
            "skills": ["AppSec", "Python"],
        },
    )
    assert create_job.status_code == 201
    sec_posting = create_job.json()["posting"]
    assert sec_posting["job_code"] == "CXAI-JOB-SEC-99"

    patch_job = await async_client.patch(
        f"/api/admin/careers/postings/{sec_posting['id']}",
        headers=admin_auth_headers,
        json={
            "title": "Cloud & AppSec Analyst",
            "location": "Remote (India)",
            "compensation": "₹9 – ₹13 LPA",
            "openings_count": 4,
            "skills": ["AppSec", "OWASP", "Python"],
        },
    )
    assert patch_job.status_code == 200
    assert patch_job.json()["posting"]["title"] == "Cloud & AppSec Analyst"
    assert patch_job.json()["posting"]["location"] == "Remote (India)"

    # Verify auto-generated job code when omitted + live visibility on /api/careers/postings
    auto_job = await async_client.post(
        "/api/admin/careers/postings",
        headers=admin_auth_headers,
        json={
            "title": "Operations & Vendor Analyst",
            "department": "Operations",
            "eligible_colleges": "B.Com / BBA / Degree Colleges",
            "summary": "Manage enterprise operations workflows and SLA audits.",
        },
    )
    assert auto_job.status_code == 201
    auto_posting = auto_job.json()["posting"]
    assert auto_posting["job_code"].startswith("CXAI-JOB-")

    public_check = await async_client.get("/api/careers/postings")
    public_codes = {p["job_code"] for p in public_check.json()["postings"]}
    assert "CXAI-JOB-SEC-99" in public_codes
    assert auto_posting["job_code"] in public_codes

    assert (
        await async_client.delete(f"/api/admin/careers/postings/{sec_posting['id']}", headers=admin_auth_headers)
    ).status_code == 200
    assert (
        await async_client.delete(f"/api/admin/careers/postings/{auto_posting['id']}", headers=admin_auth_headers)
    ).status_code == 200

    # Clean up applicant record
    del_res = await async_client.delete(
        f"/api/admin/careers/applications/{app_id}",
        headers=admin_auth_headers,
    )
    assert del_res.status_code == 200
