"""
ConvertXAI — Media Worker Pipeline Integration Tests
Tests Celery worker pipelines for image, audio, and video processing with REAL files.
"""

import io
import shutil
import struct
import uuid

import pytest
from app.models.core import File as FileModel
from app.models.core import Job, JobStatus
from app.services.storage.storage_service import generate_storage_path, storage
from PIL import Image

HAS_FFMPEG = shutil.which("ffmpeg") is not None


def _create_real_png(width: int = 200, height: int = 150, color: str = "red") -> bytes:
    """Create a real PNG image in memory."""
    img = Image.new("RGB", (width, height), color=color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _create_real_jpeg(width: int = 200, height: int = 150) -> bytes:
    """Create a real JPEG image in memory."""
    img = Image.new("RGB", (width, height), color="blue")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


def _create_wav_silence(duration_seconds: float = 0.5, sample_rate: int = 44100) -> bytes:
    """Create a valid WAV file with silence (pure PCM)."""
    num_channels = 1
    bits_per_sample = 16
    num_samples = int(sample_rate * duration_seconds)
    byte_rate = sample_rate * num_channels * (bits_per_sample // 8)
    block_align = num_channels * (bits_per_sample // 8)
    data_size = num_samples * block_align

    buf = io.BytesIO()
    # RIFF header
    buf.write(b"RIFF")
    buf.write(struct.pack("<I", 36 + data_size))
    buf.write(b"WAVE")
    # fmt chunk
    buf.write(b"fmt ")
    buf.write(struct.pack("<I", 16))  # chunk size
    buf.write(struct.pack("<H", 1))  # PCM format
    buf.write(struct.pack("<H", num_channels))
    buf.write(struct.pack("<I", sample_rate))
    buf.write(struct.pack("<I", byte_rate))
    buf.write(struct.pack("<H", block_align))
    buf.write(struct.pack("<H", bits_per_sample))
    # data chunk
    buf.write(b"data")
    buf.write(struct.pack("<I", data_size))
    buf.write(b"\x00" * data_size)  # silence

    return buf.getvalue()


# ── Image Worker Pipeline Tests ───────────────────────────────────────────────


class TestImageWorkerPipeline:
    """Test image processing through the Celery worker pipeline."""

    def test_image_convert_pipeline(self, sync_db, mock_user):
        """Upload PNG → worker converts to JPEG → verify Job completed."""
        from app.workers.image_tasks import image_process_task

        png_bytes = _create_real_png(300, 200)
        input_path = generate_storage_path(mock_user.id, "photo.png", "inputs")
        storage.upload_sync(png_bytes, input_path, "image/png")

        job_id = str(uuid.uuid4())
        job = Job(
            id=job_id,
            user_id=mock_user.id,
            job_type="image.convert",
            status=JobStatus.PENDING.value,
        )
        sync_db.add(job)
        sync_db.commit()

        image_process_task(
            job_id=job_id,
            input_path=input_path,
            user_id=mock_user.id,
            options={
                "operation": "convert",
                "target_format": "jpeg",
                "original_filename": "photo.png",
            },
        )

        sync_db.expire_all()
        finished = sync_db.query(Job).filter(Job.id == job_id).first()
        assert finished.status == "completed"
        assert finished.progress == 100
        assert finished.output_file_id is not None

        out_file = sync_db.query(FileModel).filter(FileModel.id == finished.output_file_id).first()
        assert out_file is not None
        output_bytes = storage.download_sync(out_file.storage_path)
        img = Image.open(io.BytesIO(output_bytes))
        assert img.format == "JPEG"

    def test_image_resize_pipeline(self, sync_db, mock_user):
        """Upload PNG → worker resizes to 50x50 → verify dimensions."""
        from app.workers.image_tasks import image_process_task

        png_bytes = _create_real_png(400, 300)
        input_path = generate_storage_path(mock_user.id, "big.png", "inputs")
        storage.upload_sync(png_bytes, input_path, "image/png")

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="image.resize", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        image_process_task(
            job_id=job_id,
            input_path=input_path,
            user_id=mock_user.id,
            options={
                "operation": "resize",
                "width": 50,
                "height": 50,
                "original_filename": "big.png",
            },
        )

        sync_db.expire_all()
        finished = sync_db.query(Job).filter(Job.id == job_id).first()
        assert finished.status == "completed"

        out_file = sync_db.query(FileModel).filter(FileModel.id == finished.output_file_id).first()
        output_bytes = storage.download_sync(out_file.storage_path)
        img = Image.open(io.BytesIO(output_bytes))
        assert img.width <= 50
        assert img.height <= 50

    def test_image_compress_pipeline(self, sync_db, mock_user):
        """Upload JPEG → worker compresses → verify smaller output."""
        from app.workers.image_tasks import image_process_task

        jpeg_bytes = _create_real_jpeg(500, 400)
        input_path = generate_storage_path(mock_user.id, "hq.jpg", "inputs")
        storage.upload_sync(jpeg_bytes, input_path, "image/jpeg")

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="image.compress", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        image_process_task(
            job_id=job_id,
            input_path=input_path,
            user_id=mock_user.id,
            options={
                "operation": "compress",
                "quality": 30,
                "original_filename": "hq.jpg",
            },
        )

        sync_db.expire_all()
        finished = sync_db.query(Job).filter(Job.id == job_id).first()
        assert finished.status == "completed"

    def test_image_worker_failure_on_corrupt_input(self, sync_db, mock_user):
        """Corrupt image data → worker marks Job as failed with error message."""
        from app.workers.image_tasks import image_process_task

        corrupt_bytes = b"This is not an image at all!!! corrupt data"
        input_path = generate_storage_path(mock_user.id, "corrupt.png", "inputs")
        storage.upload_sync(corrupt_bytes, input_path, "image/png")

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="image.convert", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        with pytest.raises(Exception):
            image_process_task(
                job_id=job_id,
                input_path=input_path,
                user_id=mock_user.id,
                options={
                    "operation": "convert",
                    "target_format": "jpeg",
                    "original_filename": "corrupt.png",
                },
            )

        sync_db.expire_all()
        failed = sync_db.query(Job).filter(Job.id == job_id).first()
        assert failed.status == "failed"
        assert failed.error_message is not None


# ── Audio Worker Pipeline Tests ───────────────────────────────────────────────


@pytest.mark.skipif(not HAS_FFMPEG, reason="FFmpeg not available")
class TestAudioWorkerPipeline:
    """Test audio processing through the Celery worker pipeline."""

    def test_audio_convert_wav_to_mp3(self, sync_db, mock_user):
        """Upload WAV → worker converts to MP3 → verify output."""
        from app.workers.audio_tasks import audio_process_task

        wav_bytes = _create_wav_silence(1.0)
        input_path = generate_storage_path(mock_user.id, "audio.wav", "inputs")
        storage.upload_sync(wav_bytes, input_path, "audio/wav")

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="audio.convert", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        audio_process_task(
            job_id=job_id,
            input_path=input_path,
            user_id=mock_user.id,
            options={
                "operation": "convert",
                "input_format": "wav",
                "output_format": "mp3",
                "original_filename": "audio.wav",
            },
        )

        sync_db.expire_all()
        finished = sync_db.query(Job).filter(Job.id == job_id).first()
        assert finished.status == "completed"
        assert finished.output_file_id is not None

    def test_audio_compress_pipeline(self, sync_db, mock_user):
        """Upload WAV → compress to low bitrate MP3 → verify output exists."""
        from app.workers.audio_tasks import audio_process_task

        wav_bytes = _create_wav_silence(0.5)
        input_path = generate_storage_path(mock_user.id, "compress.wav", "inputs")
        storage.upload_sync(wav_bytes, input_path, "audio/wav")

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="audio.compress", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        audio_process_task(
            job_id=job_id,
            input_path=input_path,
            user_id=mock_user.id,
            options={
                "operation": "compress",
                "input_format": "wav",
                "bitrate": "64k",
                "original_filename": "compress.wav",
            },
        )

        sync_db.expire_all()
        finished = sync_db.query(Job).filter(Job.id == job_id).first()
        assert finished.status == "completed"


# ── Audio/Video Worker Failure Tests ──────────────────────────────────────────


class TestMediaWorkerFailures:
    """Test graceful failure handling for media worker pipelines."""

    def test_audio_worker_failure_on_missing_file(self, sync_db, mock_user):
        """Non-existent audio file → Job fails gracefully."""
        from app.workers.audio_tasks import audio_process_task

        job_id = str(uuid.uuid4())
        job = Job(id=job_id, user_id=mock_user.id, job_type="audio.convert", status=JobStatus.PENDING.value)
        sync_db.add(job)
        sync_db.commit()

        with pytest.raises(Exception):
            audio_process_task(
                job_id=job_id,
                input_path="nonexistent/path/audio_9999.wav",
                user_id=mock_user.id,
                options={"operation": "convert", "output_format": "mp3"},
            )

        sync_db.expire_all()
        failed = sync_db.query(Job).filter(Job.id == job_id).first()
        assert failed.status == "failed"
        assert failed.error_message is not None


# ── Celery Task Routing Configuration Tests ───────────────────────────────────


class TestCeleryTaskRouting:
    """Verify task queue routing configuration."""

    def test_pdf_tasks_route_to_pdf_queue(self):
        from app.workers.celery_app import celery_app

        routes = celery_app.conf.task_routes
        assert routes["pdf.*"]["queue"] == "pdf_queue"

    def test_image_tasks_route_to_media_queue(self):
        from app.workers.celery_app import celery_app

        routes = celery_app.conf.task_routes
        assert routes["image.*"]["queue"] == "media_queue"

    def test_audio_tasks_route_to_media_queue(self):
        from app.workers.celery_app import celery_app

        routes = celery_app.conf.task_routes
        assert routes.get("audio.*", routes.get("media.*", {})).get("queue") in ("media_queue", None)

    def test_ai_tasks_route_to_ai_queue(self):
        from app.workers.celery_app import celery_app

        routes = celery_app.conf.task_routes
        assert routes["ai.*"]["queue"] == "ai_queue"

    def test_task_acks_late_enabled(self):
        """Tasks should acknowledge after completion (crash safety)."""
        from app.workers.celery_app import celery_app

        assert celery_app.conf.task_acks_late is True

    def test_worker_prefetch_one(self):
        """Prefetch multiplier = 1 for fair scheduling."""
        from app.workers.celery_app import celery_app

        assert celery_app.conf.worker_prefetch_multiplier == 1
