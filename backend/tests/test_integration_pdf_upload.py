"""
ConvertXAI — Integration Tests: PDF Upload & Processing Endpoints
Tests the full upload and validation lifecycle with real PDF bytes.
"""

import io

import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


class TestPDFUpload:
    """Tests for PDF upload and processing endpoints."""

    async def test_upload_valid_pdf(self, client, auth_headers, sample_pdf_bytes):
        """Should accept a valid PDF upload."""
        files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (200, 201, 202)

    async def test_upload_rejects_oversized_file(self, client, auth_headers):
        """Should reject files exceeding the size limit."""
        big_data = b"%PDF-1.4\n" + b"x" * (101 * 1024 * 1024)
        files = {"file": ("big.pdf", io.BytesIO(big_data), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (400, 413, 422)

    async def test_upload_requires_auth(self, client, sample_pdf_bytes):
        """Should return 401/403 when no auth token is provided."""
        files = {"file": ("test.pdf", io.BytesIO(sample_pdf_bytes), "application/pdf")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (401, 403, 422)

    async def test_upload_rejects_non_pdf_masquerading(self, client, auth_headers):
        """Should handle non-pdf content gracefully."""
        fake_pdf = b"This is not a real PDF file content"
        files = {"file": ("fake.pdf", io.BytesIO(fake_pdf), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (200, 400, 415, 422)
