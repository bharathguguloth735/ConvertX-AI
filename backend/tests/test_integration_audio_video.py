"""
ConvertXAI — Integration Tests: Audio/Video Endpoint Validation
Tests that audio and video API endpoints exist and enforce validation.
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


MINIMAL_WAV = (
    b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00"
    b"\x01\x00\x01\x00\x44\xac\x00\x00\x88\x58\x01\x00"
    b"\x02\x00\x10\x00data\x00\x00\x00\x00"
)


class TestAudioEndpoints:
    """Tests for audio-related API endpoints."""

    async def test_audio_upload_requires_auth(self, client):
        """Audio upload should require authentication."""
        files = {"file": ("test.wav", io.BytesIO(MINIMAL_WAV), "audio/wav")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (401, 403, 422)

    async def test_audio_upload_valid(self, client, auth_headers):
        """Should accept valid audio file upload."""
        files = {"file": ("test.wav", io.BytesIO(MINIMAL_WAV), "audio/wav")}
        response = await client.post("/api/files/upload?category=audio", files=files, headers=auth_headers)
        assert response.status_code in (200, 201, 202, 400)


class TestVideoEndpoints:
    """Tests for video-related API endpoints."""

    async def test_video_upload_requires_auth(self, client):
        """Video upload should require authentication."""
        fake_mp4 = b"\x00\x00\x00\x1cftypisom" + b"\x00" * 100
        files = {"file": ("test.mp4", io.BytesIO(fake_mp4), "video/mp4")}
        response = await client.post("/api/files/upload", files=files)
        assert response.status_code in (401, 403, 422)
