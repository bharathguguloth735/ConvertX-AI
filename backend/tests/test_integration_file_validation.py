"""
ConvertXAI — Integration Tests: File Validation & Security
Tests content-type validation, file extension checks, and upload security.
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


class TestFileValidation:
    """Tests for file upload validation and security."""

    async def test_rejects_empty_file(self, client, auth_headers):
        """Should handle empty file upload gracefully."""
        files = {"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (400, 422)

    async def test_upload_no_file_field(self, client, auth_headers):
        """Should return error when no file field is in request."""
        response = await client.post("/api/files/upload", headers=auth_headers)
        assert response.status_code in (400, 422)
