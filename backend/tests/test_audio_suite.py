"""
Unit and integration tests for DocuFlow AI Audio Suite.
Tests all audio transformations from upload to download.
"""
import io
import os
import subprocess
import pytest
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.services.audio.audio_service import AudioService
from app.services.storage.storage_service import storage


@pytest.fixture(scope="module")
def sample_mp3_bytes():
    """Generate a valid 3-second test MP3 file using FFmpeg."""
    ffmpeg = AudioService._get_ffmpeg()
    cmd = [
        ffmpeg, "-y",
        "-f", "lavfi",
        "-i", "sine=frequency=440:duration=3",
        "-c:a", "libmp3lame",
        "-f", "mp3",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return proc.stdout


def test_audio_service_convert_to_wav(sample_mp3_bytes):
    out = AudioService.convert_format(sample_mp3_bytes, "mp3", "wav")
    assert len(out) > 0
    assert out.startswith(b"RIFF")


def test_audio_service_convert_to_flac(sample_mp3_bytes):
    out = AudioService.convert_format(sample_mp3_bytes, "mp3", "flac")
    assert len(out) > 0
    assert out.startswith(b"fLaC")


def test_audio_service_convert_to_ogg(sample_mp3_bytes):
    out = AudioService.convert_format(sample_mp3_bytes, "mp3", "ogg")
    assert len(out) > 0
    assert out.startswith(b"OggS")


def test_audio_service_convert_to_aac(sample_mp3_bytes):
    out = AudioService.convert_format(sample_mp3_bytes, "mp3", "aac")
    assert len(out) > 0


def test_audio_service_cut_audio(sample_mp3_bytes):
    out = AudioService.cut_audio(sample_mp3_bytes, 0.5, 1.5, "mp3", "mp3")
    assert len(out) > 0
    info = AudioService.get_audio_info(out, "mp3")
    assert 0.8 <= info["duration_seconds"] <= 1.3


def test_audio_service_compress_audio(sample_mp3_bytes):
    out = AudioService.compress_audio(sample_mp3_bytes, "mp3", "64k")
    assert len(out) > 0


def test_audio_service_change_speed(sample_mp3_bytes):
    out = AudioService.change_speed(sample_mp3_bytes, 1.5, "mp3")
    assert len(out) > 0


def test_audio_service_change_volume(sample_mp3_bytes):
    out = AudioService.change_volume(sample_mp3_bytes, 3.0, "mp3")
    assert len(out) > 0


def test_audio_service_fade_effects(sample_mp3_bytes):
    faded_in = AudioService.fade_in(sample_mp3_bytes, 500, "mp3")
    assert len(faded_in) > 0
    faded_out = AudioService.fade_out(sample_mp3_bytes, 500, "mp3")
    assert len(faded_out) > 0


def test_audio_service_get_info(sample_mp3_bytes):
    info = AudioService.get_audio_info(sample_mp3_bytes, "mp3")
    assert "duration_seconds" in info
    assert info["duration_seconds"] > 2.5
    assert info["channels"] in (1, 2)
    assert info["sample_rate"] > 0


def test_audio_service_merge_audio(sample_mp3_bytes):
    merged = AudioService.merge_audio([sample_mp3_bytes, sample_mp3_bytes], ["mp3", "mp3"], "mp3")
    assert len(merged) > len(sample_mp3_bytes) * 0.8
    info = AudioService.get_audio_info(merged, "mp3")
    assert info["duration_seconds"] >= 5.0


@pytest.mark.asyncio
async def test_api_audio_convert_and_download_flow(sample_mp3_bytes):
    """End-to-end test: Upload MP3 -> Convert to WAV -> Download generated file."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Upload & Convert
        files = {"file": ("test_track.mp3", sample_mp3_bytes, "audio/mpeg")}
        data = {"output_format": "wav"}
        response = await client.post("/api/audio/convert", files=files, data=data)
        assert response.status_code == 200
        res_json = response.json()
        assert "output_file_id" in res_json
        assert res_json["filename"] == "test_track.wav"
        assert "download_url" in res_json

        download_url = res_json["download_url"]

        # 2. Download converted file
        dl_response = await client.get(download_url)
        assert dl_response.status_code == 200
        assert dl_response.content.startswith(b"RIFF")
        assert len(dl_response.content) > 0


@pytest.mark.asyncio
async def test_api_audio_cut_flow(sample_mp3_bytes):
    """End-to-end test: Upload MP3 -> Cut audio segment -> Download."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        files = {"file": ("podcast.mp3", sample_mp3_bytes, "audio/mpeg")}
        data = {"start_seconds": "0.5", "end_seconds": "2.0", "output_format": "mp3"}
        response = await client.post("/api/audio/cut", files=files, data=data)
        assert response.status_code == 200
        res_json = response.json()
        assert "output_file_id" in res_json
        assert "podcast_cut.mp3" in res_json["filename"]


@pytest.mark.asyncio
async def test_api_audio_compress_flow(sample_mp3_bytes):
    """End-to-end test: Upload MP3 -> Compress bitrate -> Download."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        files = {"file": ("recording.mp3", sample_mp3_bytes, "audio/mpeg")}
        data = {"bitrate": "64k"}
        response = await client.post("/api/audio/compress", files=files, data=data)
        assert response.status_code == 200
        res_json = response.json()
        assert "output_file_id" in res_json
        assert "recording_compressed.mp3" in res_json["filename"]
