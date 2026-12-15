"""ConvertXAI — Task files for audio, image, video, AI, and batch workers."""

from app.workers.celery_app import celery_app

# ── Audio task option bounds ──────────────────────────────────────────────────
_ALLOWED_BITRATES = {"32k", "64k", "96k", "128k", "160k", "192k", "256k", "320k"}

_AUDIO_BOUNDS = {
    "start_seconds": (0.0, 86400.0),  # 0 – 24 h
    "end_seconds": (0.0, 86400.0),
    "speed": (0.25, 4.0),  # 0.25× – 4×
    "db_change": (-60.0, 60.0),  # ±60 dB
    "duration_ms": (0, 60_000),  # 0 – 60 s fade
}


def _clamp(value: float, lo: float, hi: float, name: str) -> float:
    """Return value clamped to [lo, hi]; raises ValueError when completely out of range."""
    if value < lo or value > hi:
        raise ValueError(f"Audio option '{name}' value {value!r} is out of the allowed range [{lo}, {hi}].")
    return max(lo, min(hi, value))


@celery_app.task(
    bind=True,
    name="audio.process",
    max_retries=3,
    default_retry_delay=10,
    retry_backoff=True,
    retry_backoff_max=120,
    retry_jitter=True,
    time_limit=1800,
    soft_time_limit=1740,
)
def audio_process_task(self, job_id: str, input_path: str, user_id: str, options: dict):

    from celery.exceptions import SoftTimeLimitExceeded

    from app.services.audio.audio_service import AudioService
    from app.services.storage.storage_service import generate_storage_path, storage
    from app.workers.pdf_tasks import _create_output_file, _get_sync_db, _update_job

    db = _get_sync_db()
    try:
        _update_job(db, job_id, "processing", 10)
        file_bytes = storage.download_sync(input_path)

        operation = options.get("operation", "cut")
        input_format = options.get("input_format", "mp3")
        output_format = options.get("output_format", "mp3")
        output_bytes = None
        output_ext = output_format

        _update_job(db, job_id, "processing", 40)

        if operation == "cut":
            start = _clamp(float(options.get("start_seconds", 0)), *_AUDIO_BOUNDS["start_seconds"], "start_seconds")
            end = _clamp(float(options.get("end_seconds", 30)), *_AUDIO_BOUNDS["end_seconds"], "end_seconds")
            if end <= start:
                raise ValueError(f"end_seconds ({end}) must be greater than start_seconds ({start}).")
            output_bytes = AudioService.cut_audio(file_bytes, start, end, input_format, output_format)
        elif operation == "convert":
            output_bytes = AudioService.convert_format(file_bytes, input_format, output_format)
        elif operation == "compress":
            raw_bitrate = str(options.get("bitrate", "128k")).strip().lower()
            if raw_bitrate not in _ALLOWED_BITRATES:
                raise ValueError(f"Invalid bitrate '{raw_bitrate}'. Allowed bitrates are: {sorted(_ALLOWED_BITRATES)}")
            output_bytes = AudioService.compress_audio(file_bytes, input_format, raw_bitrate)
        elif operation == "change_speed":
            speed = _clamp(float(options.get("speed", 1.5)), *_AUDIO_BOUNDS["speed"], "speed")
            output_bytes = AudioService.change_speed(file_bytes, speed, input_format)
        elif operation == "change_volume":
            db_change = _clamp(float(options.get("db_change", 6.0)), *_AUDIO_BOUNDS["db_change"], "db_change")
            output_bytes = AudioService.change_volume(file_bytes, db_change, input_format)
        elif operation == "fade_in":
            ms = int(_clamp(float(options.get("duration_ms", 3000)), *_AUDIO_BOUNDS["duration_ms"], "duration_ms"))
            output_bytes = AudioService.fade_in(file_bytes, ms, input_format)
        elif operation == "fade_out":
            ms = int(_clamp(float(options.get("duration_ms", 3000)), *_AUDIO_BOUNDS["duration_ms"], "duration_ms"))
            output_bytes = AudioService.fade_out(file_bytes, ms, input_format)
        elif operation == "extract_from_video":
            output_bytes = AudioService.extract_from_video(file_bytes, input_format, output_format)
            output_ext = output_format

        _update_job(db, job_id, "processing", 80)

        if output_bytes:
            orig_name = options.get("original_filename", "audio")
            base = orig_name.rsplit(".", 1)[0]
            out_filename = f"{base}_{operation}.{output_ext}"
            out_path = generate_storage_path(user_id, out_filename, "outputs")
            mime_map = {
                "mp3": "audio/mpeg",
                "wav": "audio/wav",
                "aac": "audio/aac",
                "ogg": "audio/ogg",
                "flac": "audio/flac",
            }
            out_mime = mime_map.get(output_ext, "audio/mpeg")
            storage.upload_sync(output_bytes, out_path, out_mime)
            output_file_id = _create_output_file(
                db, user_id, out_filename, out_path, out_mime, len(output_bytes), operation, "audio"
            )
            _update_job(
                db, job_id, "completed", 100, output_file_id=output_file_id, result={"output_file_id": output_file_id}
            )
    except SoftTimeLimitExceeded:
        _update_job(db, job_id, "failed", 0, error_message="Task exceeded time limit and was cancelled.")
        raise
    except Exception as e:
        _update_job(db, job_id, "failed", error_message=str(e)[:500])
        raise
    finally:
        db.close()
