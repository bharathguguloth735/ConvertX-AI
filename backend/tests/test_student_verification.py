"""
ConvertXAI — Student Verification & ₹9 Plan Tests
"""

import pytest
from app.models.student import StudentVerificationStatus
from app.services.student.student_verification_service import StudentVerificationService


def test_evaluate_ocr_text_high_confidence():
    sample_ocr = """
    NATIONAL INSTITUTE OF TECHNOLOGY
    STUDENT IDENTITY CARD
    Name: Rahul Sharma
    Roll No: 21BCE0412
    Valid Up To: 2026
    Department of Computer Science & Engineering
    """
    confidence, keywords, breakdown = StudentVerificationService.evaluate_ocr_text(
        ocr_text=sample_ocr,
        student_name="Rahul Sharma",
        college_name="National Institute of Technology",
        student_id_number="21BCE0412",
    )
    assert confidence >= 0.60
    assert "student" in keywords
    assert "college" in keywords or "institute" in keywords or "technology" in keywords
    assert any("name_match" in k for k in keywords)
    assert any("id_number_match" in k for k in keywords)


def test_evaluate_ocr_text_low_confidence():
    random_ocr = "Grocery receipt milk bread apples total $15.00 thank you visit again"
    confidence, keywords, breakdown = StudentVerificationService.evaluate_ocr_text(
        ocr_text=random_ocr,
        student_name="Priya Patel",
        college_name="Delhi University",
        student_id_number="DU-2024-889",
    )
    assert confidence < 0.35


@pytest.mark.asyncio
async def test_duplicate_student_id_detection():
    import uuid

    from app.database import AsyncSessionLocal, create_tables
    from app.models.student import StudentVerification

    await create_tables()

    async with AsyncSessionLocal() as db:
        user_a = str(uuid.uuid4())
        user_b = str(uuid.uuid4())
        roll_num = f"ROLL_{uuid.uuid4().hex[:8]}"

        # Insert approved record for user_a
        rec_a = StudentVerification(
            id=str(uuid.uuid4()),
            user_id=user_a,
            student_name="Student One",
            college_name="IIT Madras",
            student_id_number=roll_num,
            id_card_filename="id.jpg",
            id_card_path="student_ids/test.jpg",
            status=StudentVerificationStatus.APPROVED.value,
        )
        db.add(rec_a)
        await db.commit()

        # Check duplicate for user_b
        dup = await StudentVerificationService.check_duplicate_id(db, roll_num, user_b)
        assert dup is not None
        assert dup.user_id == user_a

        # Check for same user (should not flag duplicate against themselves)
        self_check = await StudentVerificationService.check_duplicate_id(db, roll_num, user_a)
        assert self_check is None


@pytest.mark.asyncio
async def test_student_id_upload_stays_pending_blocks_subscription_until_admin_approves(
    mock_user, auth_headers, mock_admin, admin_auth_headers, async_client, monkeypatch
):
    """Uploading Student ID sends it to Admin as pending_review, blocks Student subscription until approved, then unlocks ₹99."""
    import io
    import shutil
    import uuid

    from app.api.ocr import get_rapid_ocr
    from PIL import Image, ImageDraw

    roll_no = f"22BCE{uuid.uuid4().hex[:6].upper()}"
    img = Image.new("RGB", (900, 420), "white")
    draw = ImageDraw.Draw(img)
    draw.text(
        (40, 40),
        f"NATIONAL UNIVERSITY\nSTUDENT IDENTITY CARD\nName: Mock Student\nRoll No: {roll_no}\nValid 2026",
        fill="black",
    )
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    if get_rapid_ocr() is None and shutil.which("tesseract") is None:
        mock_text = f"NATIONAL UNIVERSITY\nSTUDENT IDENTITY CARD\nName: Mock Student\nRoll No: {roll_no}\nValid 2026"
        monkeypatch.setattr(
            "app.api.ocr._perform_ocr_on_image_bytes",
            lambda _bytes: (mock_text, mock_text, 0.92, []),
        )

    res = await async_client.post(
        "/api/student/verify-id",
        headers=auth_headers,
        data={
            "student_name": "Mock Student",
            "college_name": "National University",
            "student_id_number": roll_no,
            "graduation_year": "2027",
            "dpdp_consent": "true",
        },
        files={"file": ("student_id.png", buf.getvalue(), "image/png")},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["status"] == "pending_review"
    assert payload["confidence"] >= 0.60
    assert "2 to 4 hours" in payload["message"]
    assert "Free plan" in payload["message"]
    verif_id = payload["verification_id"]

    # Student status remains unverified / locked while pending Admin review
    status_res = await async_client.get("/api/student/status", headers=auth_headers)
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["verified"] is False
    assert status_data["status"] == "pending_review"
    assert status_data["is_eligible_for_9_rupees"] is False
    assert status_data["is_eligible_for_student_pricing"] is False

    # Subscribing / creating checkout order for Student Plan is blocked (403) while pending
    blocked_order = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "student", "billing_name": "Mock Student", "billing_email": mock_user.email},
    )
    assert blocked_order.status_code == 403
    assert "2 to 4 hours" in blocked_order.json()["detail"]

    blocked_stripe = await async_client.post(
        "/api/payments/stripe/create-checkout-session",
        headers=auth_headers,
        json={"plan_id": "student", "currency": "INR"},
    )
    assert blocked_stripe.status_code == 403

    # Application appears in Admin queue
    admin_queue = await async_client.get("/api/admin/student-verifications", headers=admin_auth_headers)
    assert admin_queue.status_code == 200
    assert any(item["id"] == verif_id and item["status"] == "pending_review" for item in admin_queue.json()["items"])

    # Admin approves the application -> unlocks Student Plan subscription
    approve_res = await async_client.post(
        f"/api/admin/student-verifications/{verif_id}/review",
        headers=admin_auth_headers,
        json={"action": "approve"},
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "approved"

    after_status = await async_client.get("/api/student/status", headers=auth_headers)
    assert after_status.status_code == 200
    assert after_status.json()["verified"] is True
    assert after_status.json()["status"] == "approved"
    assert after_status.json()["is_eligible_for_student_pricing"] is True
    assert after_status.json()["student_price"] == 99.0


@pytest.mark.asyncio
async def test_student_pricing_consistent_99_inr_across_payment_endpoints(
    mock_user, auth_headers, async_client
):
    """Unapproved students cannot subscribe to Student Plan (403); once approved, Razorpay prices Student Plan at ₹99.00 INR and rejects stale ₹9 orders."""
    import uuid

    from app.api.payments import GLOBAL_PLAN_PRICING, PLAN_PRICING
    from app.database import AsyncSessionLocal, create_tables
    from app.models.student import StudentVerification

    assert PLAN_PRICING["student"]["price"] == 99.0
    assert GLOBAL_PLAN_PRICING["student"]["prices"]["INR"] == 99.0

    # Without Admin approval, creating a student plan order must be rejected
    unapproved_order = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "student", "billing_name": "Student User", "billing_email": mock_user.email},
    )
    assert unapproved_order.status_code == 403

    await create_tables()
    async with AsyncSessionLocal() as db:
        db.add(
            StudentVerification(
                id=str(uuid.uuid4()),
                user_id=mock_user.id,
                student_name="Student User",
                college_name="IIT Madras",
                student_id_number=f"STU_{uuid.uuid4().hex[:6]}",
                id_card_filename="id.png",
                id_card_path="student_ids/id.png",
                status=StudentVerificationStatus.APPROVED.value,
            )
        )
        await db.commit()

    order_res = await async_client.post(
        "/api/payments/create-order",
        headers=auth_headers,
        json={"plan_id": "student", "billing_name": "Student User", "billing_email": mock_user.email},
    )
    assert order_res.status_code == 200
    order_data = order_res.json()
    assert order_data["amount"] == 99.0
    assert order_data["currency"] == "INR"

    bad_verify = await async_client.post(
        "/api/payments/verify",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "order_token": order_data["order_token"],
            "transaction_id": f"txn_bad_{order_data['order_id']}",
            "plan_id": "student",
            "amount": 9.0,
            "payment_method": "Razorpay",
        },
    )
    assert bad_verify.status_code == 400

    good_verify = await async_client.post(
        "/api/payments/verify",
        headers=auth_headers,
        json={
            "order_id": order_data["order_id"],
            "order_token": order_data["order_token"],
            "transaction_id": f"txn_ok_{order_data['order_id']}",
            "plan_id": "student",
            "amount": 99.0,
            "payment_method": "Razorpay",
        },
    )
    assert good_verify.status_code == 200
    assert good_verify.json()["plan"] == "student"
    assert good_verify.json()["amount"] == 99.0


@pytest.mark.asyncio
async def test_admin_reject_hides_from_default_queue_blocks_reapprove_and_notifies_student(
    mock_user, auth_headers, mock_admin, admin_auth_headers, async_client, monkeypatch
):
    """Rejecting removes the row from the default admin list, blocks approve after reject, and notifies the student."""
    import uuid

    from app.database import AsyncSessionLocal, create_tables
    from app.models.core import UserNotification
    from app.models.student import StudentVerification
    from app.services.email.email_service import email_service
    from sqlalchemy import select

    await create_tables()

    verif_id = str(uuid.uuid4())
    roll_num = f"21OSM{uuid.uuid4().hex[:6].upper()}"
    async with AsyncSessionLocal() as db:
        db.add(
            StudentVerification(
                id=verif_id,
                user_id=mock_user.id,
                student_name="Guguloth Bharath",
                college_name="Osmania University",
                student_id_number=roll_num,
                id_card_filename="card.png",
                id_card_path="student_ids/card.png",
                ai_confidence_score=0.72,
                status=StudentVerificationStatus.PENDING_REVIEW.value,
            )
        )
        await db.commit()

    sent_emails = []

    async def fake_send_student_email(**kwargs):
        sent_emails.append(kwargs)
        return {"success": True}

    monkeypatch.setattr(email_service, "send_student_verification_result_email", fake_send_student_email)

    # Pending record appears in default admin queue before rejection
    before_list = await async_client.get("/api/admin/student-verifications", headers=admin_auth_headers)
    assert before_list.status_code == 200
    assert any(item["id"] == verif_id for item in before_list.json()["items"])

    custom_reason = "ID photo is too blurry; please upload a clear front scan."
    reject_res = await async_client.post(
        f"/api/admin/student-verifications/{verif_id}/review",
        headers=admin_auth_headers,
        json={"action": "reject", "reason": custom_reason},
    )
    assert reject_res.status_code == 200
    reject_payload = reject_res.json()
    assert reject_payload["status"] == "rejected"
    assert reject_payload["rejection_reason"] == custom_reason
    assert reject_payload["notification_sent"] is True
    assert reject_payload["email_sent"] is True

    # Default list excludes rejected records completely
    after_list = await async_client.get("/api/admin/student-verifications", headers=admin_auth_headers)
    assert after_list.status_code == 200
    assert all(item["id"] != verif_id for item in after_list.json()["items"])

    # Rejected record cannot be approved directly afterward
    approve_after_reject = await async_client.post(
        f"/api/admin/student-verifications/{verif_id}/review",
        headers=admin_auth_headers,
        json={"action": "approve"},
    )
    assert approve_after_reject.status_code == 400

    # Student received both email + in-app notification + status details with rejection message
    assert len(sent_emails) == 1
    assert sent_emails[0]["to_email"] == mock_user.email
    assert sent_emails[0]["status"] == "rejected"
    assert sent_emails[0]["reason"] == custom_reason

    notif_res = await async_client.get("/api/jobs/notifications", headers=auth_headers)
    assert notif_res.status_code == 200
    notifs = notif_res.json()["items"]
    assert any(
        n.get("event_type") == "student.verification.rejected" and custom_reason in n.get("message", "")
        for n in notifs
    )

    async with AsyncSessionLocal() as db:
        db_notif = (
            await db.execute(
                select(UserNotification).where(
                    UserNotification.user_id == mock_user.id,
                    UserNotification.event_type == "student.verification.rejected",
                )
            )
        ).scalar_one_or_none()
        assert db_notif is not None
        assert custom_reason in db_notif.message

    student_status_res = await async_client.get("/api/student/status", headers=auth_headers)
    assert student_status_res.status_code == 200
    assert student_status_res.json()["status"] == "rejected"
    assert student_status_res.json()["verification_details"]["rejection_reason"] == custom_reason
