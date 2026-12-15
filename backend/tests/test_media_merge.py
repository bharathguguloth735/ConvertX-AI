"""
Unit and integration tests for ConvertXAI Audio & Video Merge & Convert Suite.
Tests Audio Merger, Video Merger, and Video Format Converter endpoints.
"""

import io
import subprocess

import pytest
from app.main import app
from app.services.audio.audio_service import AudioService
from app.services.video.video_service import VideoService
from httpx import ASGITransport, AsyncClient


@pytest.fixture(scope="module")
def sample_audio_bytes():
    """Generate a valid 2-second test MP3 file using FFmpeg."""
    ffmpeg = AudioService._get_ffmpeg()
    cmd = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=2",
        "-c:a",
        "libmp3lame",
        "-f",
        "mp3",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return proc.stdout


@pytest.fixture(scope="module")
def sample_video_bytes():
    """Generate a valid 2-second test MP4 video with lavfi."""
    ffmpeg = AudioService._get_ffmpeg()
    cmd = [
        ffmpeg,
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc=duration=2:size=320x240:rate=10",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=1000:duration=2",
        "-c:v",
        "libx264",
        "-c:a",
        "aac",
        "-pix_fmt",
        "yuv420p",
        "-f",
        "mp4",
        "-movflags",
        "+frag_keyframe+empty_moov",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return proc.stdout


def test_audio_service_merge(sample_audio_bytes):
    """Verify AudioService merges 2 audio files and produces valid output."""
    merged = AudioService.merge_audio([sample_audio_bytes, sample_audio_bytes], ["mp3", "mp3"], "mp3")
    assert len(merged) > 0
    info = AudioService.get_audio_info(merged, "mp3")
    assert info["duration_seconds"] >= 3.0


def test_video_service_merge(sample_video_bytes):
    """Verify VideoService merges 2 video clips and produces valid output."""
    merged = VideoService.merge_videos([sample_video_bytes, sample_video_bytes], "mp4")
    assert len(merged) > 0


def test_video_service_convert(sample_video_bytes):
    """Verify VideoService converts mp4 video to webm."""
    converted = VideoService.convert_video(sample_video_bytes, "mp4", "webm")
    assert len(converted) > 0


@pytest.mark.asyncio
async def test_api_audio_merge(sample_audio_bytes):
    """Integration test for POST /api/audio/merge endpoint."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = [
            ("files", ("track1.mp3", io.BytesIO(sample_audio_bytes), "audio/mpeg")),
            ("files", ("track2.mp3", io.BytesIO(sample_audio_bytes), "audio/mpeg")),
        ]
        res = await client.post("/api/audio/merge", files=files, data={"output_format": "mp3"})
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["status"] == "completed"
        assert "output_file_id" in data
        assert data["filename"].endswith(".mp3")
        assert "download_url" in data


@pytest.mark.asyncio
async def test_api_video_merge(sample_video_bytes):
    """Integration test for POST /api/video/merge endpoint."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = [
            ("files", ("clip1.mp4", io.BytesIO(sample_video_bytes), "video/mp4")),
            ("files", ("clip2.mp4", io.BytesIO(sample_video_bytes), "video/mp4")),
        ]
        res = await client.post("/api/video/merge", files=files, data={"output_format": "mp4"})
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["status"] == "completed"
        assert "output_file_id" in data
        assert data["filename"].endswith(".mp4")
        assert "download_url" in data


@pytest.mark.asyncio
async def test_api_video_convert(sample_video_bytes):
    """Integration test for POST /api/video/convert endpoint."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        files = {
            "file": ("test.mp4", io.BytesIO(sample_video_bytes), "video/mp4"),
        }
        res = await client.post("/api/video/convert", files=files, data={"output_format": "webm"})
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["status"] == "completed"
        assert "output_file_id" in data
        assert data["filename"].endswith(".webm")
        assert "download_url" in data
