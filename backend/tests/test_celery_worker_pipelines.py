"""
ConvertXAI — Advanced Celery Worker Pipelines & Terminal States Test Suite
Tests:
1. End-to-end PDF conversion task execution, state transition, and timing metrics.
2. Multi-file PDF merge pipeline execution and output page integrity.
3. PDF watermark and rotation worker pipelines.
4. Fault tolerance: non-existent files, corrupt data, error recording, and failed terminal state.
5. Automated webhook dispatch on worker job completion and failure.
"""

import uuid
from unittest.mock import patch

import fitz
import pytest
from app.models.core import File as FileModel
from app.models.core import Job, JobStatus
from app.services.storage.storage_service import generate_storage_path, storage
from app.workers.pdf_tasks import _update_job, pdf_convert_task


def test_pdf_worker_conversion_pipeline(sync_db, mock_user, sample_pdf_bytes):
    """Verify Celery pdf_convert_task execution, timing tracking, and output file creation."""
    # 1. Upload sample input file to storage
    input_path = generate_storage_path(mock_user.id, "input_doc.pdf", "inputs")
    storage.upload_sync(sample_pdf_bytes, input_path, "application/pdf")

    # 2. Seed pending job
    job_id = str(uuid.uuid4())
    job = Job(
        id=job_id,
        user_id=mock_user.id,
        job_type="pdf.convert",
        status=JobStatus.PENDING.value,
        input_file_id="input_file_123",
        created_at=None,
    )
    sync_db.add(job)
    sync_db.commit()

    # 3. Execute worker task in eager mode
    pdf_convert_task(
        job_id=job_id,
        input_path=input_path,
        user_id=mock_user.id,
        options={"operation": "to_txt", "original_filename": "input_doc.pdf"},
    )

    # 4. Verify Job terminal state in DB
    sync_db.expire_all()
    finished_job = sync_db.query(Job).filter(Job.id == job_id).first()
    assert finished_job.status == "completed"
    assert finished_job.progress == 100
    assert finished_job.started_at is not None
    assert finished_job.completed_at is not None
    assert finished_job.processing_time_ms is not None
    assert finished_job.output_file_id is not None

    # 5. Verify Output File in DB and Storage
    out_file = sync_db.query(FileModel).filter(FileModel.id == finished_job.output_file_id).first()
    assert out_file is not None
    assert out_file.mime_type == "text/plain"
    assert out_file.file_size > 0
    saved_text = storage.download_sync(out_file.storage_path)
    assert b"ConvertX AI Advanced Test Document" in saved_text


def test_pdf_worker_merge_pipeline(sync_db, mock_user, sample_pdf_bytes):
    """Verify Celery multi-PDF merge pipeline combines documents into a multi-page PDF."""
    path1 = generate_storage_path(mock_user.id, "part1.pdf", "inputs")
    path2 = generate_storage_path(mock_user.id, "part2.pdf", "inputs")
    storage.upload_sync(sample_pdf_bytes, path1, "application/pdf")
    storage.upload_sync(sample_pdf_bytes, path2, "application/pdf")

    job_id = str(uuid.uuid4())
    job = Job(
        id=job_id,
        user_id=mock_user.id,
        job_type="pdf.merge",
        status=JobStatus.PENDING.value,
    )
    sync_db.add(job)
    sync_db.commit()

    # Run merge task
    pdf_convert_task(
        job_id=job_id,
        input_path=path1,
        user_id=mock_user.id,
        options={
            "operation": "merge",
            "extra_file_paths": [path2],
            "original_filename": "merged_output.pdf",
        },
    )

    sync_db.expire_all()
    completed = sync_db.query(Job).filter(Job.id == job_id).first()
    assert completed.status == "completed"

    out_file = sync_db.query(FileModel).filter(FileModel.id == completed.output_file_id).first()
    merged_bytes = storage.download_sync(out_file.storage_path)

    # Validate output is a valid 2-page PDF
    doc = fitz.open(stream=merged_bytes, filetype="pdf")
    assert doc.page_count == 2
    doc.close()


def test_pdf_worker_watermark_and_rotate_pipeline(sync_db, mock_user, sample_pdf_bytes):
    """Verify watermark and rotate operations execute cleanly in worker pipeline."""
    in_path = generate_storage_path(mock_user.id, "watermark_input.pdf", "inputs")
    storage.upload_sync(sample_pdf_bytes, in_path, "application/pdf")

    # 1. Watermark Task
    job1_id = str(uuid.uuid4())
    job1 = Job(id=job1_id, user_id=mock_user.id, job_type="pdf.watermark", status=JobStatus.PENDING.value)
    sync_db.add(job1)
    sync_db.commit()

    pdf_convert_task(
        job_id=job1_id,
        input_path=in_path,
        user_id=mock_user.id,
        options={"operation": "watermark", "text": "TOP SECRET 2026", "original_filename": "doc.pdf"},
    )
    sync_db.expire_all()
    assert sync_db.query(Job).filter(Job.id == job1_id).first().status == "completed"

    # 2. Rotate Task
    job2_id = str(uuid.uuid4())
    job2 = Job(id=job2_id, user_id=mock_user.id, job_type="pdf.rotate", status=JobStatus.PENDING.value)
    sync_db.add(job2)
    sync_db.commit()

    pdf_convert_task(
        job_id=job2_id,
        input_path=in_path,
        user_id=mock_user.id,
        options={"operation": "rotate", "angle": 90, "original_filename": "doc.pdf"},
    )
    sync_db.expire_all()
    assert sync_db.query(Job).filter(Job.id == job2_id).first().status == "completed"


def test_pdf_worker_failure_resilience(sync_db, mock_user):
    """Verify worker catches unhandled exceptions, marks Job as failed, and captures error details."""
    job_id = str(uuid.uuid4())
    job = Job(
        id=job_id,
        user_id=mock_user.id,
        job_type="pdf.convert",
        status=JobStatus.PENDING.value,
    )
    sync_db.add(job)
    sync_db.commit()

    # Pass completely non-existent storage path
    non_existent_path = "non_existent_dir/never_created_file_9999.pdf"

    with pytest.raises(Exception):
        pdf_convert_task(
            job_id=job_id,
            input_path=non_existent_path,
            user_id=mock_user.id,
            options={"operation": "to_txt"},
        )

    # Job must be transitioned to "failed" with captured error message
    sync_db.expire_all()
    failed_job = sync_db.query(Job).filter(Job.id == job_id).first()
    assert failed_job.status == "failed"
    assert failed_job.error_message is not None
    assert len(failed_job.error_message) > 0


def test_worker_triggers_webhook_on_terminal_states(sync_db, mock_user):
    """Verify _update_job enqueues webhook dispatch when a job reaches completed or failed states."""
    job_id = str(uuid.uuid4())
    job = Job(
        id=job_id,
        user_id=mock_user.id,
        job_type="pdf.convert",
        status=JobStatus.PENDING.value,
    )
    sync_db.add(job)
    sync_db.commit()

    with patch("app.workers.webhook_tasks.dispatch_webhook_task.delay") as mock_webhook_delay:
        # Step 1: Processing transition (in-progress) -> Should NOT trigger webhook
        _update_job(sync_db, job_id, "processing", progress=50)
        mock_webhook_delay.assert_not_called()

        # Step 2: Completed transition (terminal) -> MUST trigger webhook
        _update_job(sync_db, job_id, "completed", progress=100)
        mock_webhook_delay.assert_called_once()
        args, _ = mock_webhook_delay.call_args
        assert args[0] == mock_user.id
        assert args[1] == "job.completed"
        assert args[2]["job_id"] == job_id

        # Step 3: Failed transition (terminal) -> MUST trigger webhook
        mock_webhook_delay.reset_mock()
        _update_job(sync_db, job_id, "failed", error_message="OCR failure")
        mock_webhook_delay.assert_called_once()
        args, _ = mock_webhook_delay.call_args
        assert args[0] == mock_user.id
        assert args[1] == "job.failed"
        assert args[2]["error_message"] == "OCR failure"
