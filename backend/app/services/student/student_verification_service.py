"""
ConvertXAI — Student Verification Service
Extracts text from student ID cards, scores academic validity,
detects anti-fraud duplicates, and handles auto-approval.
"""

import json
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.student import StudentVerification, StudentVerificationStatus
from app.services.storage.storage_service import generate_storage_path, storage

logger = logging.getLogger("convertxai.student")


class StudentVerificationService:
    """Service to process student ID cards, extract text, verify student status and manage plan eligibility."""

    ACADEMIC_KEYWORDS = [
        "student",
        "identity card",
        "id card",
        "college",
        "university",
        "institute",
        "school",
        "campus",
        "department",
        "polytechnic",
        "academy",
        "engineering",
        "technology",
        "vidyalaya",
        "faculty",
        "institution",
        "degree",
        "bachelor",
        "master",
    ]

    ROLL_KEYWORDS = [
        "roll",
        "enrollment",
        "registration",
        "reg no",
        "reg.",
        "hall ticket",
        "id no",
        "admission",
        "scholar",
        "prn",
        "usn",
        "matric",
        "card no",
        "pin",
    ]

    VALIDITY_KEYWORDS = [
        "valid",
        "expires",
        "expiry",
        "batch",
        "academic year",
        "session",
        "semester",
        "year",
        "2023",
        "2024",
        "2025",
        "2026",
        "2027",
        "2028",
        "2029",
        "2030",
    ]

    @classmethod
    def normalize_str(cls, val: str) -> str:
        """Strip punctuation and whitespace for fuzzy comparison."""
        if not val:
            return ""
        return re.sub(r"[^\w\s]", " ", val.lower()).strip()

    @classmethod
    def evaluate_extracted_text(
        cls,
        extracted_text: str = "",
        student_name: str = "",
        college_name: str = "",
        student_id_number: str = "",
        ocr_text: Optional[str] = None,
    ) -> Tuple[float, List[str], Dict[str, Any]]:
        """
        Calculates confidence score (0.0 - 1.0) and matches keywords against submitted details.
        Returns: (confidence_score, detected_keywords_list, score_breakdown)
        """
        raw = ocr_text if ocr_text is not None else extracted_text
        normalized_text = cls.normalize_str(raw)
        detected_keywords = []
        score = 0.0

        # 1. Academic terms evaluation (Max 30%)
        academic_matches = [kw for kw in cls.ACADEMIC_KEYWORDS if kw in normalized_text]
        if academic_matches:
            detected_keywords.extend(academic_matches)
            academic_score = min(30.0, len(academic_matches) * 10.0)
            score += academic_score
        else:
            academic_score = 0.0

        # 2. Roll / ID card context keywords (Max 15%)
        roll_matches = [kw for kw in cls.ROLL_KEYWORDS if kw in normalized_text]
        if roll_matches:
            detected_keywords.extend(roll_matches)
            roll_score = min(15.0, len(roll_matches) * 7.5)
            score += roll_score
        else:
            roll_score = 0.0

        # 3. Validity / Year keywords (Max 10%)
        valid_matches = [kw for kw in cls.VALIDITY_KEYWORDS if kw in normalized_text]
        if valid_matches:
            detected_keywords.extend(valid_matches)
            valid_score = min(10.0, len(valid_matches) * 5.0)
            score += valid_score
        else:
            valid_score = 0.0

        # 4. Student Name Matching (Max 25%)
        name_tokens = [tok for tok in cls.normalize_str(student_name).split() if len(tok) > 2]
        matched_name_tokens = [tok for tok in name_tokens if tok in normalized_text]
        if name_tokens:
            name_match_ratio = len(matched_name_tokens) / len(name_tokens)
            name_score = name_match_ratio * 25.0
            score += name_score
            if matched_name_tokens:
                detected_keywords.append(f"name_match:{','.join(matched_name_tokens)}")
        else:
            name_score = 15.0  # neutral if user name is very short
            score += name_score

        # 5. College Name Matching (Max 10%)
        college_tokens = [tok for tok in cls.normalize_str(college_name).split() if len(tok) > 3]
        matched_college_tokens = [tok for tok in college_tokens if tok in normalized_text]
        if college_tokens:
            college_match_ratio = len(matched_college_tokens) / len(college_tokens)
            college_score = college_match_ratio * 10.0
            score += college_score
            if matched_college_tokens:
                detected_keywords.append(f"college_match:{','.join(matched_college_tokens)}")
        else:
            college_score = 5.0
            score += college_score

        # 6. Student ID / Roll Number Matching (Max 10%)
        clean_id = re.sub(r"[\s\-_]", "", student_id_number.lower())
        text_no_spaces = re.sub(r"[\s\-_]", "", normalized_text)
        if clean_id and len(clean_id) >= 3 and clean_id in text_no_spaces:
            id_score = 10.0
            score += id_score
            detected_keywords.append(f"id_number_match:{clean_id}")
        else:
            id_score = 0.0

        confidence = round(min(1.0, score / 100.0), 2)
        breakdown = {
            "academic_score": academic_score,
            "roll_score": roll_score,
            "valid_score": valid_score,
            "name_score": name_score,
            "college_score": college_score,
            "id_score": id_score,
            "raw_total": score,
        }
        return confidence, list(set(detected_keywords)), breakdown

    evaluate_ocr_text = evaluate_extracted_text

    @classmethod
    async def check_duplicate_id(
        cls, db: AsyncSession, student_id_number: str, current_user_id: str
    ) -> Optional[StudentVerification]:
        """Check if this student ID number has already been registered by a different account."""
        clean_id = student_id_number.strip().lower()
        stmt = select(StudentVerification).where(
            and_(
                func.lower(StudentVerification.student_id_number) == clean_id,
                StudentVerification.user_id != current_user_id,
                StudentVerification.status.in_(
                    [StudentVerificationStatus.APPROVED.value, StudentVerificationStatus.PENDING_REVIEW.value]
                ),
            )
        )
        result = await db.execute(stmt)
        return result.scalars().first()

    @classmethod
    def _extract_document_text(cls, file_bytes: bytes, filename: str, mime_type: str) -> str:
        """Extract text from PDFs (with scanned-page OCR fallback) and ID card images via RapidOCR."""
        is_pdf = mime_type == "application/pdf" or filename.lower().endswith(".pdf")
        if is_pdf:
            try:
                from app.api.ai_common import _extract_pdf_text_with_ocr_fallback

                raw = _extract_pdf_text_with_ocr_fallback(file_bytes, filename, min_native_words=3)
                cleaned = re.sub(
                    r"---\s*Page\s*\d+\s*---|\[No text detected on page\]|No recognizable text found in document\.",
                    " ",
                    raw or "",
                ).strip()
                return cleaned
            except Exception as e:
                logger.warning(f"PDF extraction failed for student ID '{filename}': {e}")
                return ""

        # Image ID card (JPEG / PNG / WebP): normalize orientation/resolution and run OCR
        try:
            import io

            from PIL import Image, ImageEnhance, ImageOps

            from app.api.ocr import _perform_ocr_on_image_bytes

            img = Image.open(io.BytesIO(file_bytes))
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            w, h = img.size
            if w > 0 and w < 800:
                scale = min(2.5, 800 / w)
                img = img.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
            elif max(w, h) > 2400:
                img.thumbnail((2400, 2400), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            img.save(buf, format="PNG")
            ocr_text, _, _, _ = _perform_ocr_on_image_bytes(buf.getvalue())

            if len((ocr_text or "").split()) < 3:
                enhanced = ImageEnhance.Contrast(img.convert("RGB")).enhance(1.8)
                enh_buf = io.BytesIO()
                enhanced.save(enh_buf, format="PNG")
                retry_text, _, _, _ = _perform_ocr_on_image_bytes(enh_buf.getvalue())
                if len((retry_text or "").split()) > len((ocr_text or "").split()):
                    ocr_text = retry_text

            return (ocr_text or "").strip()
        except Exception as e:
            logger.warning(f"Image OCR failed for student ID '{filename}': {e}")
            return ""

    @classmethod
    async def process_student_id_upload(
        cls,
        db: AsyncSession,
        user_id: str,
        student_name: str,
        college_name: str,
        student_id_number: str,
        graduation_year: Optional[int],
        file_bytes: bytes,
        filename: str,
        mime_type: str,
    ) -> Dict[str, Any]:
        """
        Uploads the ID card, executes text extraction, checks anti-fraud deduplication,
        evaluates confidence, and returns/updates verification record.
        """
        # 1. Anti-abuse check: Check if same student ID number is used by another user
        duplicate = await cls.check_duplicate_id(db, student_id_number, user_id)
        if duplicate:
            return {
                "success": False,
                "error": "DUPLICATE_ID",
                "message": f"Student ID '{student_id_number}' is already registered under another account.",
                "status": StudentVerificationStatus.REJECTED.value,
            }

        # 2. Save ID document securely to storage
        storage_path = generate_storage_path(user_id=user_id, filename=filename, subfolder="student_ids")
        await storage.upload(file_bytes=file_bytes, path=storage_path, content_type=mime_type)

        # 3. Extract text from uploaded PDF (with OCR fallback) or ID card image
        extracted_text = cls._extract_document_text(
            file_bytes=file_bytes,
            filename=filename,
            mime_type=mime_type,
        )

        # 4. Evaluate extracted text & compute confidence score
        confidence, detected_keywords, breakdown = cls.evaluate_extracted_text(
            extracted_text=extracted_text,
            student_name=student_name,
            college_name=college_name,
            student_id_number=student_id_number,
        )

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        valid_until = now + timedelta(days=365)  # 1 year verification validity

        # 5. Status determination:
        # High confidence (>= 0.60) -> Auto Approved
        # Moderate confidence (0.30 - 0.59) -> Pending Manual Review
        # Low confidence (< 0.30) -> Rejected (Prompt for clearer image)
        rejection_reason = None
        reviewed_by = None

        if confidence >= 0.60:
            status = StudentVerificationStatus.APPROVED.value
            reviewed_by = "AI_AUTO_VERIFIER"
            message = (
                "Congratulations! Your student ID card has been verified automatically. ₹99 Student Plan unlocked!"
            )
        elif confidence >= 0.30 or (student_name and college_name and student_id_number):
            status = StudentVerificationStatus.PENDING_REVIEW.value
            reviewed_by = "PENDING_ADMIN_REVIEW"
            message = "Your student ID was received. It is pending quick verification by our team (typically under 10 minutes)."
        else:
            status = StudentVerificationStatus.REJECTED.value
            rejection_reason = "Unable to detect student identity marks or institutional name. Please upload a clear photo of your student ID card."
            message = rejection_reason

        # 6. Check existing verification for this user
        existing_stmt = select(StudentVerification).where(StudentVerification.user_id == user_id)
        res = await db.execute(existing_stmt)
        record = res.scalars().first()

        if record:
            record.student_name = student_name
            record.college_name = college_name
            record.student_id_number = student_id_number
            record.graduation_year = graduation_year
            record.id_card_filename = filename
            record.id_card_path = storage_path
            record.file_size = len(file_bytes)
            record.mime_type = mime_type
            record.extracted_text = extracted_text[:4000] if extracted_text else ""
            record.ai_confidence_score = confidence
            record.detected_keywords = json.dumps(detected_keywords)
            record.status = status
            record.rejection_reason = rejection_reason
            record.reviewed_by = reviewed_by
            record.valid_until = valid_until if status == StudentVerificationStatus.APPROVED.value else None
            record.updated_at = now
        else:
            record = StudentVerification(
                id=str(uuid.uuid4()),
                user_id=user_id,
                student_name=student_name,
                college_name=college_name,
                student_id_number=student_id_number,
                graduation_year=graduation_year,
                id_card_filename=filename,
                id_card_path=storage_path,
                file_size=len(file_bytes),
                mime_type=mime_type,
                extracted_text=extracted_text[:4000] if extracted_text else "",
                ai_confidence_score=confidence,
                detected_keywords=json.dumps(detected_keywords),
                status=status,
                rejection_reason=rejection_reason,
                reviewed_by=reviewed_by,
                valid_until=valid_until if status == StudentVerificationStatus.APPROVED.value else None,
                created_at=now,
                updated_at=now,
            )
            db.add(record)

        await db.commit()
        await db.refresh(record)

        return {
            "success": True,
            "verification_id": record.id,
            "status": record.status,
            "confidence": record.ai_confidence_score,
            "message": message,
            "student_name": record.student_name,
            "college_name": record.college_name,
            "valid_until": record.valid_until.isoformat() if record.valid_until else None,
            "breakdown": breakdown,
        }

    @classmethod
    async def get_user_verification(cls, db: AsyncSession, user_id: str) -> Optional[StudentVerification]:
        """Fetch latest student verification status for user."""
        stmt = select(StudentVerification).where(StudentVerification.user_id == user_id)
        result = await db.execute(stmt)
        return result.scalars().first()
