"""
ConvertXAI — Unit Tests for Hardened Bug Fixes and Security Features
Tests:
1. Job model fields & worker timing calculations (_update_job, started_at, processing_time_ms, celery_task_id).
2. Payment cryptographic verification & amount validation.
3. Social media clustered cache (Redis + in-memory fallback).
4. Rate limiter trusted proxy validation & anti-spoofing client IP extraction.
5. Storage sync download and upload methods for Celery workers.
6. Audio intelligence & Whisper transcription hardening (timestamps, hallucination filtering, empty segments fallback, Groq compatibility).
"""

import tempfile
import time
import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.payments import PLAN_PRICING, _generate_order_token, _verify_order_token
from app.api.social import get_analyzed_item, save_analyzed_item
from app.models.core import Job, JobStatus
from app.security.rate_limiter import extract_client_ip, is_trusted_proxy
from app.services.audio.audio_transcriber import (
    _clean_segment_text,
    _is_hallucination_segment,
    _srt_ts,
    _vtt_ts,
    format_duration,
    prepare_audio_chunks,
    transcribe_or_translate_audio,
    translate_existing_transcript,
)
from app.services.storage.storage_service import LocalStorageService
from app.workers.pdf_tasks import _get_sync_db, _update_job


def test_job_model_fields_and_worker_timing():
    """Verify Job model fields (celery_task_id, started_at, processing_time_ms) and worker timing."""
    db = _get_sync_db()
    job_id = str(uuid.uuid4())
    try:
        test_job = Job(
            id=job_id,
            user_id="test_user_timing",
            job_type="pdf.convert",
            status=JobStatus.PENDING.value,
            celery_task_id="celery-task-12345",
        )
        db.add(test_job)
        db.commit()

        # Step 1: Worker marks job as processing
        _update_job(db, job_id, "processing", progress=25)
        reloaded = db.query(Job).filter(Job.id == job_id).first()
        assert reloaded.status == "processing"
        assert reloaded.started_at is not None
        assert reloaded.celery_task_id == "celery-task-12345"

        # Simulate small delay
        time.sleep(0.05)

        # Step 2: Worker marks job as completed
        _update_job(db, job_id, "completed", progress=100, result={"test": "success"})
        reloaded_done = db.query(Job).filter(Job.id == job_id).first()
        assert reloaded_done.status == "completed"
        assert reloaded_done.completed_at is not None
        assert reloaded_done.processing_time_ms is not None
        assert reloaded_done.processing_time_ms >= 10
    finally:
        try:
            db.query(Job).filter(Job.id == job_id).delete()
            db.commit()
        except Exception:
            pass
        db.close()


def test_payment_token_security_and_amount_verification():
    """Verify HMAC-SHA256 order token generation and tamper detection."""
    order_id = "CNTAI_ORD_TEST_999"
    plan_id = "pro"
    valid_amount = PLAN_PRICING["pro"]["price"]

    # 1. Valid token succeeds
    token = _generate_order_token(order_id, plan_id, valid_amount)
    assert _verify_order_token(order_id, plan_id, valid_amount, token) is True

    # 2. Tampered amount fails
    assert _verify_order_token(order_id, plan_id, 1.0, token) is False

    # 3. Tampered plan fails
    assert _verify_order_token(order_id, "business", valid_amount, token) is False

    # 4. Tampered order ID fails
    assert _verify_order_token("CNTAI_ORD_FORGED", plan_id, valid_amount, token) is False

    # 5. Empty token fails
    assert _verify_order_token(order_id, plan_id, valid_amount, "") is False


@pytest.mark.asyncio
async def test_social_clustered_caching():
    """Verify social media cache storage, retrieval, and option preservation."""
    item_id = str(uuid.uuid4())
    item_data = {
        "id": item_id,
        "platform": "instagram",
        "source_url": "https://www.instagram.com/reel/C8X9L0P1234/",
        "media_type": "video",
        "status": "available",
        "title": "Test Reel",
        "author": "tester",
        "options": [
            {
                "id": "opt_hd",
                "label": "HD Video (1080p)",
                "format": "mp4",
                "quality": "1080p",
                "media_type": "video",
                "downloadable": True,
            }
        ],
    }

    # Save item
    await save_analyzed_item(item_id, item_data, ttl_seconds=60)

    # Retrieve item
    retrieved = await get_analyzed_item(item_id)
    assert retrieved is not None
    assert retrieved["id"] == item_id
    assert retrieved["platform"] == "instagram"
    assert len(retrieved["options"]) == 1
    assert retrieved["options"][0]["id"] == "opt_hd"

    # Non-existent item returns None
    missing = await get_analyzed_item("non_existent_id_12345")
    assert missing is None


def test_rate_limiter_trusted_proxy_and_ip_extraction():
    """Verify trusted proxy detection and that untrusted clients cannot spoof X-Forwarded-For."""
    # 1. Trusted proxies
    assert is_trusted_proxy("127.0.0.1") is True
    assert is_trusted_proxy("::1") is True
    assert is_trusted_proxy("172.17.0.2") is True  # Docker default bridge subnet
    assert is_trusted_proxy("192.168.1.50") is True

    # 2. Untrusted public IPs
    assert is_trusted_proxy("203.0.113.195") is False
    assert is_trusted_proxy("8.8.8.8") is False

    # 3. Untrusted direct client sends spoofed X-Forwarded-For -> Ignored!
    mock_req_untrusted = MagicMock()
    mock_req_untrusted.client.host = "203.0.113.195"
    mock_req_untrusted.headers = {"X-Forwarded-For": "1.1.1.1"}
    assert extract_client_ip(mock_req_untrusted) == "203.0.113.195"

    # 4. Trusted reverse proxy (e.g. 127.0.0.1 / Nginx) sends X-Forwarded-For -> Accepted!
    mock_req_proxy = MagicMock()
    mock_req_proxy.client.host = "127.0.0.1"
    mock_req_proxy.headers = {"X-Forwarded-For": "203.0.113.50, 10.0.0.1"}
    assert extract_client_ip(mock_req_proxy) == "203.0.113.50"


def test_storage_sync_methods():
    """Verify synchronous download_sync and upload_sync for worker execution with clean tempdir isolation."""
    with tempfile.TemporaryDirectory() as tmp_root:
        storage = LocalStorageService(tmp_root)
        test_bytes = b"Hello ConvertX AI Sync Storage Worker!"
        test_path = f"tests/sync_test_{uuid.uuid4().hex[:8]}.txt"

        # Upload synchronously
        stored_path = storage.upload_sync(test_bytes, test_path, "text/plain")
        assert stored_path == test_path

        # Download synchronously
        read_bytes = storage.download_sync(test_path)
        assert read_bytes == test_bytes

        # Path traversal protection in sync operations
        with pytest.raises(ValueError, match="Path traversal detected"):
            storage.upload_sync(b"attack", "../evil.txt")


# ─── Audio Transcriber Hardened Feature Tests ─────────────────────────────────


def test_audio_transcriber_duration_and_timestamp_helpers():
    """Verify duration formatting and millisecond timestamp generation for SRT and WebVTT."""
    # format_duration
    assert format_duration(45) == "0:45"
    assert format_duration(65) == "1:05"
    assert format_duration(3665) == "1:01:05"

    # _srt_ts (00:00:00,000)
    assert _srt_ts(0.0) == "00:00:00,000"
    assert _srt_ts(65.123) == "00:01:05,123"
    assert _srt_ts(3605.999) == "01:00:05,999"
    # Negative protection
    assert _srt_ts(-5.0) == "00:00:00,000"

    # _vtt_ts (00:00:00.000)
    assert _vtt_ts(0.0) == "00:00:00.000"
    assert _vtt_ts(65.123) == "00:01:05.123"
    assert _vtt_ts(3605.999) == "01:00:05.999"
    assert _vtt_ts(-10.0) == "00:00:00.000"


def test_audio_transcriber_hallucination_and_cleaning():
    """Verify Whisper hallucination detection and cleaning of phantom tags."""
    # Cleaning
    cleaned = _clean_segment_text("[Music playing in the background] Hello and welcome to ConvertXAI!")
    assert cleaned == "Hello and welcome to ConvertXAI!"
    assert _clean_segment_text("Accurate transcription of the following audio. Welcome.") == "Welcome."

    # Hallucination detection
    assert _is_hallucination_segment("[Music]", 2.0, 0.1, -0.5, 1.2) is True
    assert _is_hallucination_segment("Thank you for watching.", 2.0, 0.1, -0.5, 1.2) is True
    assert _is_hallucination_segment("Please like and subscribe", 2.0, 0.1, -0.5, 1.2) is True
    assert _is_hallucination_segment("Some low confidence audio", 2.0, 0.85, -0.5, 1.2) is True  # no_speech_prob > 0.6
    assert _is_hallucination_segment("Garbled repetition", 2.0, 0.1, -1.5, 1.2) is True  # avg_logprob < -1.1
    assert (
        _is_hallucination_segment("Repetitive repetitive repetitive", 2.0, 0.1, -0.5, 3.0) is True
    )  # compression_ratio > 2.4

    # Valid segment should NOT be flagged as hallucination
    assert _is_hallucination_segment("This is an important board meeting discussion.", 3.5, 0.05, -0.3, 1.2) is False


def test_audio_transcriber_empty_chunks_safe():
    """Verify prepare_audio_chunks handles empty byte payloads gracefully."""
    duration, chunks = prepare_audio_chunks(b"", "empty.mp3")
    assert duration == 0.0
    assert chunks == []


@pytest.mark.asyncio
async def test_audio_transcriber_fallback_when_segments_empty():
    """
    CRITICAL HARDENING:
    Verify that when Whisper returns non-empty text but empty segments list
    (common with verbose_json translations or single-pass responses),
    transcribe_or_translate_audio correctly preserves the transcribed text and creates a segment
    instead of falsely reporting 'No clear speech detected'.
    """
    mock_transcription_resp = {
        "text": "ConvertXAI is an all-in-one document and media productivity suite.",
        "segments": [],  # Empty segments from provider
        "language": "en",
    }

    mock_client = AsyncMock()
    mock_client.audio.transcriptions.create = AsyncMock(return_value=mock_transcription_resp)
    mock_client.close = AsyncMock()

    mock_http_client = AsyncMock()
    mock_http_client.aclose = AsyncMock()

    with (
        patch(
            "app.services.audio.audio_transcriber.prepare_audio_chunks", return_value=(5.0, [(0.0, b"fake_mp3_data")])
        ),
        patch("app.config.settings.ai_provider", "openai"),
        patch("app.config.settings.ai_api_key", "test-api-key"),
        patch("httpx.AsyncClient", return_value=mock_http_client),
        patch("openai.AsyncOpenAI", return_value=mock_client),
        patch(
            "app.services.ai.ai_provider.ai_provider.generate",
            AsyncMock(return_value="SUMMARY: Executive summary of ConvertXAI.\nKEY_POINTS:\n- Point 1"),
        ),
    ):
        result = await transcribe_or_translate_audio(
            file_bytes=b"fake_mp3_data",
            filename="meeting.mp3",
            task="transcribe",
            source_language="en",
            generate_summary=False,
        )

        assert result["text"] == "ConvertXAI is an all-in-one document and media productivity suite."
        assert len(result["segments"]) == 1
        assert result["segments"][0]["text"] == "ConvertXAI is an all-in-one document and media productivity suite."
        assert result["word_count"] > 5
        assert "ConvertXAI" in result["srt"]
        assert "WEBVTT" in result["vtt"]


@pytest.mark.asyncio
async def test_translate_existing_transcript_formatting():
    """Verify translate_existing_transcript produces valid SRT and WebVTT outputs with updated texts."""
    input_segments = [
        {"id": 1, "start": 0.0, "end": 2.5, "text": "Hello world", "speaker": "Speaker 1"},
        {"id": 2, "start": 2.6, "end": 5.0, "text": "Goodbye world", "speaker": "Speaker 2"},
    ]

    with patch(
        "app.services.ai.ai_provider.ai_provider.generate", AsyncMock(return_value="1::: Hola mundo\n2::: Adiós mundo")
    ):
        res = await translate_existing_transcript(
            text="Hello world Goodbye world",
            segments=input_segments,
            target_language="es",
        )

        assert res["target_language"] == "es"
        assert res["language_name"] == "Spanish"
        assert res["text"] == "Hola mundo Adiós mundo"
        assert len(res["segments"]) == 2
        assert res["segments"][0]["text"] == "Hola mundo"
        assert res["segments"][1]["text"] == "Adiós mundo"
        assert "00:00:00,000 --> 00:00:02,500" in res["srt"]
        assert "Hola mundo" in res["srt"]
        assert "WEBVTT" in res["vtt"]
        assert "[Speaker 1] Hola mundo" in res["vtt"]
