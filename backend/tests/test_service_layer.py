"""
ConvertXAI — Service Layer Unit Tests
Tests core functionality for PDFService, StorageService, and AIProvider.
"""

import io

import fitz  # PyMuPDF
import pytest
from app.services.ai.ai_provider import (
    ai_provider,
    compute_dense_embedding,
    cosine_similarity,
)
from app.services.pdf.pdf_service import PDFService
from app.services.storage.storage_service import (
    LocalStorageService,
    S3StorageService,
    generate_signed_download_token,
    generate_storage_path,
    verify_signed_download_token,
)


def _create_sample_pdf(num_pages: int = 3, text_prefix: str = "ConvertXAI Page") -> bytes:
    """Helper to generate a valid multi-page PDF in memory."""
    doc = fitz.open()
    for i in range(num_pages):
        page = doc.new_page(width=595, height=842)
        p1 = fitz.Point(72, 100)
        page.insert_text(p1, f"{text_prefix} {i + 1}\nConfidential report content here.", fontsize=14)
    out_buf = io.BytesIO()
    doc.save(out_buf)
    doc.close()
    return out_buf.getvalue()


# ── 1. PDFService Tests ────────────────────────────────────────────────────────


class TestPDFServiceLayer:
    def test_pdf_metadata_and_text(self):
        pdf_bytes = _create_sample_pdf(num_pages=2, text_prefix="Hello World Page")
        meta = PDFService.get_pdf_metadata(pdf_bytes)
        assert meta["page_count"] == 2
        assert "encryption" in meta
        assert meta["encryption"] is None

        text = PDFService.pdf_to_text(pdf_bytes)
        assert "Hello World Page 1" in text
        assert "Hello World Page 2" in text

        pages = PDFService.get_page_count(pdf_bytes)
        assert pages == 2

    def test_pdf_rotation_and_watermark(self):
        pdf_bytes = _create_sample_pdf(num_pages=2)
        rotated = PDFService.rotate_pdf(pdf_bytes, 90)
        assert len(rotated) > 0

        doc_rot = fitz.open(stream=rotated, filetype="pdf")
        assert doc_rot[0].rotation == 90
        doc_rot.close()

        watermarked = PDFService.add_watermark(pdf_bytes, "DRAFT COPY")
        assert len(watermarked) > 0
        wm_text = PDFService.pdf_to_text(watermarked)
        assert "DRAFT COPY" in wm_text

    def test_pdf_split_and_merge(self):
        pdf_bytes = _create_sample_pdf(num_pages=4)
        parts = PDFService.split_pdf(pdf_bytes, pages_per_split=2)
        assert len(parts) == 2

        # Verify page counts of parts
        doc1 = fitz.open(stream=parts[0], filetype="pdf")
        assert len(doc1) == 2
        doc1.close()

        # Merge them back
        merged = PDFService.merge_pdfs([parts[0], parts[1]])
        assert PDFService.get_page_count(merged) == 4

    def test_pdf_protect_and_unlock(self):
        pdf_bytes = _create_sample_pdf(num_pages=1)
        password = "SecurePassword123!"

        protected = PDFService.protect_pdf(pdf_bytes, password)
        doc_prot = fitz.open(stream=protected, filetype="pdf")
        assert doc_prot.is_encrypted is True
        doc_prot.close()

        unlocked = PDFService.unlock_pdf(protected, password)
        doc_unlocked = fitz.open(stream=unlocked, filetype="pdf")
        assert doc_unlocked.is_encrypted is False
        doc_unlocked.close()

        # Verify wrong password raises ValueError
        with pytest.raises(ValueError):
            PDFService.unlock_pdf(protected, "WrongPassword")

    def test_pdf_compress_and_repair(self):
        pdf_bytes = _create_sample_pdf(num_pages=3)
        compressed = PDFService.compress_pdf(pdf_bytes, quality=50)
        assert len(compressed) > 0
        assert PDFService.get_page_count(compressed) == 3

        repaired = PDFService.repair_pdf(pdf_bytes)
        assert len(repaired) > 0
        assert PDFService.get_page_count(repaired) == 3


# ── 2. StorageService Tests ───────────────────────────────────────────────────


class TestStorageServiceLayer:
    @pytest.mark.asyncio
    async def test_local_storage_lifecycle(self, tmp_path):
        service = LocalStorageService(base_path=str(tmp_path))

        # Health check
        healthy = await service.health_check()
        assert healthy is True

        # Upload
        content = b"ConvertXAI Storage Test File"
        path = "test_user/document.txt"
        stored_path = await service.upload(content, path, "text/plain")
        assert stored_path == path

        # Exists
        assert await service.exists(path) is True

        # Download
        downloaded = await service.download(path)
        assert downloaded == content

        # URL generation
        url = service.get_url(path, filename="document.txt")
        assert "/api/files/" in url
        assert "token=" in url

        # Delete
        deleted = await service.delete(path)
        assert deleted is True
        assert await service.exists(path) is False

    def test_signed_download_token_security(self):
        path = "users/123/file.pdf"
        token = generate_signed_download_token(path, expires_in=3600)
        assert token is not None

        # Valid token
        assert verify_signed_download_token(path, token) is True

        # Tampered path
        assert verify_signed_download_token("users/123/other.pdf", token) is False

        # Expired token (expires_in = -1)
        expired_token = generate_signed_download_token(path, expires_in=-1)
        assert verify_signed_download_token(path, expired_token) is False

    @pytest.mark.asyncio
    async def test_s3_storage_health_check_fallback(self):
        # Even when AWS S3 is unconfigured, health_check shouldn't throw an unhandled exception
        s3_service = S3StorageService()
        result = await s3_service.health_check()
        assert isinstance(result, bool)

    def test_generate_storage_path(self):
        p = generate_storage_path("user_99", "my invoice.pdf", "invoices")
        assert p.startswith("invoices/user_99/")
        assert p.endswith(".pdf")


# ── 3. AIProvider Tests ───────────────────────────────────────────────────────


class TestAIProviderLayer:
    def test_vector_embeddings_and_cosine_similarity(self):
        vec1 = compute_dense_embedding("Financial revenue growth in quarterly report")
        vec2 = compute_dense_embedding("Financial earnings increase this quarter")
        vec3 = compute_dense_embedding("A delicious recipe for chocolate cake")

        sim_related = cosine_similarity(vec1, vec2)
        sim_unrelated = cosine_similarity(vec1, vec3)

        # Semantically related text should score higher similarity
        assert sim_related > sim_unrelated
        assert -1.0 <= sim_related <= 1.0

    @pytest.mark.asyncio
    async def test_heuristic_summary_and_qna_fallback(self):
        text = "ConvertXAI provides intelligent document workflow automation and batch conversions."
        summary = await ai_provider.summarize(text, style="short")
        assert len(summary) > 0

        # Ask question fallback
        answer = await ai_provider.answer_question("What does ConvertXAI provide?", [text])
        assert len(answer) > 0
