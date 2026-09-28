"""
DocuFlow AI — Student Verification & ₹9 Plan Tests
"""
import pytest
from app.services.student.student_verification_service import StudentVerificationService
from app.models.student import StudentVerificationStatus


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
    from app.database import create_tables, AsyncSessionLocal
    from app.models.student import StudentVerification, StudentVerificationStatus
    import uuid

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

