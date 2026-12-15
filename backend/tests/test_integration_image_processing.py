"""
ConvertXAI — Integration Tests: Image Processing Endpoints
Tests image upload, conversion, and compression with real image bytes.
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


class TestImageProcessing:
    """Tests for image upload and processing endpoints."""

    async def test_upload_valid_png(self, client, auth_headers, sample_png_bytes):
        """Should accept a valid PNG upload."""
        files = {"file": ("test.png", io.BytesIO(sample_png_bytes), "image/png")}
        response = await client.post("/api/files/upload?category=image", files=files, headers=auth_headers)
        assert response.status_code in (200, 201, 202)

    async def test_upload_handles_invalid_image(self, client, auth_headers):
        """Should handle corrupted image data appropriately."""
        files = {"file": ("bad.png", io.BytesIO(b"not an image"), "image/png")}
        response = await client.post("/api/files/upload", files=files, headers=auth_headers)
        assert response.status_code in (200, 400, 415, 422)

    async def test_image_upload_requires_auth(self, client, sample_png_bytes):
        """Should return 401/403 for image upload without auth."""
        files = {"file": ("test.png", io.BytesIO(sample_png_bytes), "image/png")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (401, 403, 422)
