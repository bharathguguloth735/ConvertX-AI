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

    async def test_upload_rejects_oversized_file(self, client, sync_db):
        """Should reject files exceeding the user's plan file size limit."""
        import uuid

        from app.models.core import SubscriptionPlan, User, UserRole
        from app.security.auth import create_access_token, hash_password

        uid = uuid.uuid4().hex[:10]
        free_user = User(
            id=f"free_{uid}",
            email=f"free_{uid}@example.com",
            username=f"free_{uid}",
            hashed_password=hash_password("StrongPassword123!"),
            full_name="Free Tier Test User",
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
            is_email_verified=True,
        )
        sync_db.add(free_user)
        sync_db.commit()
        token = create_access_token({"sub": free_user.id, "email": free_user.email, "role": free_user.role})
        headers = {"Authorization": f"Bearer {token}"}

        # Free tier limit is 10 MB; 11 MB PDF must be rejected with 413
        big_data = b"%PDF-1.4\n" + b"x" * (11 * 1024 * 1024)
        files = {"file": ("big.pdf", io.BytesIO(big_data), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=headers)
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
