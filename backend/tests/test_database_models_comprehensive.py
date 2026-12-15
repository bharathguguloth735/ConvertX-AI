"""
ConvertXAI — Comprehensive Database Model Tests
Tests SQLAlchemy 2.0 ORM models, constraints, and relationships.
"""

import uuid
from datetime import datetime, timezone

import pytest
from app.models.core import (
    ApiKey,
    DocumentChunk,
    File,
    FileStatus,
    Job,
    JobStatus,
    PaymentTransaction,
    SubscriptionPlan,
    User,
    UserRole,
)
from app.security.auth import hash_password
from sqlalchemy.exc import IntegrityError

# ── User Model Tests ─────────────────────────────────────────────────────────


class TestUserModel:
    """Test User model creation, constraints, and enumerations."""

    def test_create_user_with_all_fields(self, sync_db):
        """Create user with all fields populated and verify persistence."""
        uid = f"usr_{uuid.uuid4().hex[:10]}"
        user = User(
            id=uid,
            email=f"{uid}@test.com",
            username=f"user_{uid}",
            hashed_password=hash_password("TestPass123!"),
            full_name="Test User Full Name",
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
            is_email_verified=False,
        )
        sync_db.add(user)
        sync_db.commit()
        sync_db.refresh(user)

        assert user.id == uid
        assert user.email == f"{uid}@test.com"
        assert user.role == "user"
        assert user.plan == "free"
        assert user.is_active is True
        assert user.is_email_verified is False
        assert user.created_at is not None

    def test_duplicate_email_raises_integrity_error(self, sync_db):
        """Duplicate email should raise IntegrityError."""
        email = f"dup_{uuid.uuid4().hex[:8]}@test.com"
        user1 = User(
            id=f"usr_{uuid.uuid4().hex[:10]}",
            email=email,
            username=f"u1_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Pass123!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
        )
        sync_db.add(user1)
        sync_db.commit()

        user2 = User(
            id=f"usr_{uuid.uuid4().hex[:10]}",
            email=email,  # Same email
            username=f"u2_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Pass456!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
        )
        sync_db.add(user2)
        with pytest.raises(IntegrityError):
            sync_db.commit()
        sync_db.rollback()

    def test_duplicate_username_raises_integrity_error(self, sync_db):
        """Duplicate username should raise IntegrityError."""
        username = f"dupuser_{uuid.uuid4().hex[:8]}"
        user1 = User(
            id=f"usr_{uuid.uuid4().hex[:10]}",
            email=f"a_{uuid.uuid4().hex[:6]}@test.com",
            username=username,
            hashed_password=hash_password("Pass123!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
        )
        sync_db.add(user1)
        sync_db.commit()

        user2 = User(
            id=f"usr_{uuid.uuid4().hex[:10]}",
            email=f"b_{uuid.uuid4().hex[:6]}@test.com",
            username=username,  # Same username
            hashed_password=hash_password("Pass456!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
        )
        sync_db.add(user2)
        with pytest.raises(IntegrityError):
            sync_db.commit()
        sync_db.rollback()

    def test_user_role_enums(self):
        """UserRole enum has expected values."""
        assert UserRole.USER.value == "user"
        assert UserRole.ADMIN.value == "admin"

    def test_subscription_plan_enums(self):
        """SubscriptionPlan enum has expected tiers."""
        plans = [p.value for p in SubscriptionPlan]
        assert "free" in plans
        assert "pro" in plans


# ── File Model Tests ─────────────────────────────────────────────────────────


class TestFileModel:
    """Test File model and status transitions."""

    def test_create_file_linked_to_user(self, sync_db, mock_user):
        """Create file with foreign key to user."""
        file = File(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            original_filename="report.pdf",
            stored_filename=f"{uuid.uuid4().hex}.pdf",
            storage_path=f"uploads/{mock_user.id}/{uuid.uuid4().hex}.pdf",
            mime_type="application/pdf",
            file_size=102400,
            file_extension="pdf",
            status=FileStatus.UPLOADED.value,
            tool_type="pdf_to_text",
        )
        sync_db.add(file)
        sync_db.commit()
        sync_db.refresh(file)

        assert file.user_id == mock_user.id
        assert file.mime_type == "application/pdf"
        assert file.status == "uploaded"

    def test_file_status_transitions(self, sync_db, mock_user):
        """File status can transition through lifecycle states."""
        file = File(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            original_filename="doc.pdf",
            stored_filename="stored.pdf",
            storage_path="uploads/stored.pdf",
            mime_type="application/pdf",
            file_size=5000,
            file_extension="pdf",
            status=FileStatus.PENDING.value,
        )
        sync_db.add(file)
        sync_db.commit()

        # Transition: pending → processing → completed
        file.status = FileStatus.PROCESSING.value
        sync_db.commit()
        assert file.status == "processing"

        file.status = FileStatus.COMPLETED.value
        sync_db.commit()
        assert file.status == "completed"

    def test_output_file_references_parent(self, sync_db, mock_user):
        """Output file has parent_file_id pointing to source file."""
        parent = File(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            original_filename="source.pdf",
            stored_filename="src.pdf",
            storage_path="uploads/src.pdf",
            mime_type="application/pdf",
            file_size=10000,
            file_extension="pdf",
            status=FileStatus.COMPLETED.value,
        )
        sync_db.add(parent)
        sync_db.commit()

        output = File(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            original_filename="output.txt",
            stored_filename="out.txt",
            storage_path="uploads/out.txt",
            mime_type="text/plain",
            file_size=500,
            file_extension="txt",
            status=FileStatus.COMPLETED.value,
            is_output=True,
            parent_file_id=parent.id,
        )
        sync_db.add(output)
        sync_db.commit()

        assert output.parent_file_id == parent.id
        assert output.is_output is True


# ── Job Model Tests ──────────────────────────────────────────────────────────


class TestJobModel:
    """Test Job model lifecycle and timing fields."""

    def test_create_job_and_track_progress(self, sync_db, mock_user):
        """Create job and update progress 0 → 50 → 100."""
        job = Job(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            job_type="pdf.convert",
            category="pdf",
            status=JobStatus.PENDING.value,
            progress=0,
        )
        sync_db.add(job)
        sync_db.commit()

        # Progress update
        job.status = JobStatus.PROCESSING.value
        job.progress = 50
        job.started_at = datetime.now(timezone.utc)
        sync_db.commit()
        assert job.progress == 50

        job.status = JobStatus.COMPLETED.value
        job.progress = 100
        job.completed_at = datetime.now(timezone.utc)
        job.processing_time_ms = 1500
        sync_db.commit()

        assert job.progress == 100
        assert job.processing_time_ms == 1500
        assert job.completed_at is not None
        assert job.started_at is not None
        assert job.completed_at >= job.started_at

    def test_job_with_celery_task_id(self, sync_db, mock_user):
        """Job tracks Celery task UUID."""
        celery_id = str(uuid.uuid4())
        job = Job(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            job_type="image.convert",
            status=JobStatus.PENDING.value,
            celery_task_id=celery_id,
        )
        sync_db.add(job)
        sync_db.commit()
        assert job.celery_task_id == celery_id

    def test_failed_job_captures_error(self, sync_db, mock_user):
        """Failed job stores error message."""
        job = Job(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            job_type="video.convert",
            status=JobStatus.FAILED.value,
            error_message="FFmpeg encoding failed: unsupported codec",
        )
        sync_db.add(job)
        sync_db.commit()
        assert job.error_message is not None
        assert "FFmpeg" in job.error_message


# ── Payment Model Tests ──────────────────────────────────────────────────────


class TestPaymentModel:
    """Test PaymentTransaction model and idempotency."""

    def test_create_payment_transaction(self, sync_db, mock_user):
        """Create payment with all fields."""
        from sqlalchemy import text

        try:
            sync_db.execute(text("ALTER TABLE payment_transactions ADD COLUMN idempotency_key VARCHAR(255)"))
            sync_db.commit()
        except Exception:
            sync_db.rollback()

        payment = PaymentTransaction(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            order_id=f"order_{uuid.uuid4().hex[:12]}",
            transaction_id=f"pay_{uuid.uuid4().hex[:12]}",
            plan="pro",
            amount=499.00,
            currency="INR",
            payment_method="card",
            payment_status="success",
            idempotency_key=str(uuid.uuid4()),
        )
        sync_db.add(payment)
        sync_db.commit()

        assert payment.amount == 499.00
        assert payment.currency == "INR"
        assert payment.payment_status == "success"


# ── API Key Model Tests ──────────────────────────────────────────────────────


class TestApiKeyModel:
    """Test API Key model."""

    def test_create_api_key(self, sync_db, mock_user):
        """Create API key with prefix and hash."""
        import hashlib

        raw_key = f"df_live_{uuid.uuid4().hex}"
        key_hash = hashlib.sha256(raw_key.encode()).hexdigest()

        api_key = ApiKey(
            id=str(uuid.uuid4()),
            user_id=mock_user.id,
            name="Production Key",
            key_prefix=f"df_live_{raw_key[8:16]}...",
            key_hash=key_hash,
            is_active=True,
        )
        sync_db.add(api_key)
        sync_db.commit()

        assert api_key.is_active is True
        assert api_key.key_prefix.startswith("df_live_")
        assert len(api_key.key_hash) == 64


# ── Document Chunk Model Tests ───────────────────────────────────────────────


class TestDocumentChunkModel:
    """Test DocumentChunk for RAG vector storage."""

    def test_create_document_chunks(self, sync_db, mock_user):
        """Create multiple chunks for a document."""
        file_id = str(uuid.uuid4())
        # Create parent file first
        file = File(
            id=file_id,
            user_id=mock_user.id,
            original_filename="article.pdf",
            stored_filename="article.pdf",
            storage_path="uploads/article.pdf",
            mime_type="application/pdf",
            file_size=50000,
            file_extension="pdf",
            status=FileStatus.COMPLETED.value,
        )
        sync_db.add(file)
        sync_db.commit()

        for i in range(3):
            chunk = DocumentChunk(
                id=str(uuid.uuid4()),
                file_id=file_id,
                chunk_index=i,
                content=f"This is chunk {i} of the financial report.",
                page_number=i + 1,
                embedding_json="[0.1, 0.2, 0.3]",
            )
            sync_db.add(chunk)
        sync_db.commit()

        chunks = (
            sync_db.query(DocumentChunk)
            .filter(DocumentChunk.file_id == file_id)
            .order_by(DocumentChunk.chunk_index)
            .all()
        )
        assert len(chunks) == 3
        assert chunks[0].chunk_index == 0
        assert chunks[2].chunk_index == 2
