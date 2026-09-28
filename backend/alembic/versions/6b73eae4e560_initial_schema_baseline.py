"""initial_schema_baseline — full schema bootstrap

Revision ID: 6b73eae4e560
Revises:
Create Date: 2026-09-11 18:59:27.836525

This migration creates the complete DocuFlow AI relational schema from scratch
so that a fresh database can be bootstrapped solely via Alembic (no
create_all() shortcut needed). Every table defined in app/models/ is
represented here.

Tables created (in dependency order):
  1.  users
  2.  sessions
  3.  files
  4.  jobs
  5.  document_chunks
  6.  ai_requests
  7.  invoice_results
  8.  tool_usages
  9.  audit_logs
  10. ocr_results
  11. payment_transactions
  12. api_keys
  13. webhook_endpoints
  14. tool_ratings
  15. support_tickets
  16. ip_bans
  17. social_media_downloads
  18. student_verifications
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = "6b73eae4e560"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create complete DocuFlow AI schema from scratch."""

    # ── 1. users ──────────────────────────────────────────────────────────────
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("username", sa.String(100), nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=True),
        sa.Column("avatar_url", sa.Text, nullable=True),
        sa.Column("role", sa.String(50), nullable=False, server_default="user"),
        sa.Column("plan", sa.String(50), nullable=False, server_default="free"),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("1")),
        sa.Column("is_email_verified", sa.Boolean, nullable=False, server_default=sa.text("0")),
        sa.Column("storage_used_bytes", sa.Integer, nullable=True, server_default="0"),
        sa.Column("ai_requests_used", sa.Integer, nullable=True, server_default="0"),
        sa.Column("conversions_used", sa.Integer, nullable=True, server_default="0"),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("last_login_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_users_id", "users", ["id"])
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_username", "users", ["username"], unique=True)

    # ── 2. sessions ───────────────────────────────────────────────────────────
    op.create_table(
        "sessions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("refresh_token", sa.Text, nullable=False),
        sa.Column("ip_address", sa.String(50), nullable=True),
        sa.Column("user_agent", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("expires_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_sessions_id", "sessions", ["id"])
    op.create_index("ix_sessions_refresh_token", "sessions", ["refresh_token"])

    # ── 3. files ──────────────────────────────────────────────────────────────
    op.create_table(
        "files",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("stored_filename", sa.String(255), nullable=False),
        sa.Column("storage_path", sa.Text, nullable=False),
        sa.Column("mime_type", sa.String(100), nullable=False),
        sa.Column("file_size", sa.Integer, nullable=False),
        sa.Column("file_extension", sa.String(20), nullable=False),
        sa.Column("status", sa.String(50), nullable=False, server_default="completed"),
        sa.Column("tool_type", sa.String(50), nullable=True),
        sa.Column("category", sa.String(50), nullable=True),
        sa.Column("is_output", sa.Boolean, nullable=True, server_default=sa.text("0")),
        sa.Column("parent_file_id", sa.String(36), sa.ForeignKey("files.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_files_id", "files", ["id"])
    op.create_index("ix_files_user_id", "files", ["user_id"])

    # ── 4. jobs ───────────────────────────────────────────────────────────────
    op.create_table(
        "jobs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("job_type", sa.String(50), nullable=False),
        sa.Column("category", sa.String(50), nullable=True),
        sa.Column("status", sa.String(50), nullable=False, server_default="pending"),
        sa.Column("progress", sa.Integer, nullable=True, server_default="0"),
        sa.Column("input_file_id", sa.String(36), nullable=True),
        sa.Column("output_file_id", sa.String(36), nullable=True),
        sa.Column("options", sa.Text, nullable=True),
        sa.Column("result", sa.Text, nullable=True),
        sa.Column("error_message", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("celery_task_id", sa.String(255), nullable=True),
        sa.Column("started_at", sa.DateTime, nullable=True),
        sa.Column("completed_at", sa.DateTime, nullable=True),
        sa.Column("processing_time_ms", sa.Integer, nullable=True),
    )
    op.create_index("ix_jobs_id", "jobs", ["id"])
    op.create_index("ix_jobs_user_id", "jobs", ["user_id"])
    op.create_index("ix_jobs_celery_task_id", "jobs", ["celery_task_id"])

    # ── 5. document_chunks ────────────────────────────────────────────────────
    op.create_table(
        "document_chunks",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("file_id", sa.String(36), sa.ForeignKey("files.id", ondelete="CASCADE"), nullable=False),
        sa.Column("chunk_index", sa.Integer, nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("page_number", sa.Integer, nullable=True),
        sa.Column("embedding_json", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_document_chunks_id", "document_chunks", ["id"])
    op.create_index("ix_document_chunks_file_id", "document_chunks", ["file_id"])

    # ── 6. ai_requests ────────────────────────────────────────────────────────
    op.create_table(
        "ai_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("request_type", sa.String(50), nullable=False),
        sa.Column("prompt", sa.Text, nullable=True),
        sa.Column("response", sa.Text, nullable=True),
        sa.Column("file_id", sa.String(36), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_ai_requests_id", "ai_requests", ["id"])
    op.create_index("ix_ai_requests_user_id", "ai_requests", ["user_id"])

    # ── 7. invoice_results ────────────────────────────────────────────────────
    op.create_table(
        "invoice_results",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("file_id", sa.String(36), sa.ForeignKey("files.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("vendor_name", sa.String(255), nullable=True),
        sa.Column("invoice_number", sa.String(100), nullable=True),
        sa.Column("total_amount", sa.Text, nullable=True),
        sa.Column("invoice_date", sa.String(50), nullable=True),
        sa.Column("raw_json", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_invoice_results_id", "invoice_results", ["id"])
    op.create_index("ix_invoice_results_file_id", "invoice_results", ["file_id"])
    op.create_index("ix_invoice_results_user_id", "invoice_results", ["user_id"])

    # ── 8. tool_usages ────────────────────────────────────────────────────────
    op.create_table(
        "tool_usages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tool_type", sa.String(50), nullable=False),
        sa.Column("category", sa.String(50), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_tool_usages_id", "tool_usages", ["id"])
    op.create_index("ix_tool_usages_user_id", "tool_usages", ["user_id"])

    # ── 9. audit_logs ─────────────────────────────────────────────────────────
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), nullable=True),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("details", sa.Text, nullable=True),
        sa.Column("ip_address", sa.String(50), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_audit_logs_id", "audit_logs", ["id"])
    op.create_index("ix_audit_logs_user_id", "audit_logs", ["user_id"])

    # ── 10. ocr_results ───────────────────────────────────────────────────────
    op.create_table(
        "ocr_results",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("file_id", sa.String(36), sa.ForeignKey("files.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("extracted_text", sa.Text, nullable=True),
        sa.Column("language", sa.String(20), nullable=True, server_default="en"),
        sa.Column("confidence", sa.Integer, nullable=True, server_default="0"),
        sa.Column("page_count", sa.Integer, nullable=True, server_default="1"),
        sa.Column("page_texts", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_ocr_results_id", "ocr_results", ["id"])
    op.create_index("ix_ocr_results_file_id", "ocr_results", ["file_id"])
    op.create_index("ix_ocr_results_user_id", "ocr_results", ["user_id"])

    # ── 11. payment_transactions ──────────────────────────────────────────────
    op.create_table(
        "payment_transactions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_id", sa.String(100), nullable=False),
        sa.Column("transaction_id", sa.String(100), nullable=False),
        sa.Column("plan", sa.String(50), nullable=False),
        sa.Column("amount", sa.Float, nullable=False),
        sa.Column("currency", sa.String(10), nullable=True, server_default="INR"),
        sa.Column("payment_method", sa.String(50), nullable=False),
        sa.Column("payment_status", sa.String(50), nullable=False, server_default="success"),
        sa.Column("billing_name", sa.String(255), nullable=True),
        sa.Column("billing_email", sa.String(255), nullable=True),
        sa.Column("tax_amount", sa.Float, nullable=True, server_default="0.0"),
        sa.Column("bank_ref", sa.String(100), nullable=True),
        sa.Column("receipt_url", sa.Text, nullable=True),
        sa.Column("metadata_json", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_payment_transactions_id", "payment_transactions", ["id"])
    op.create_index("ix_payment_transactions_user_id", "payment_transactions", ["user_id"])
    op.create_index("ix_payment_transactions_order_id", "payment_transactions", ["order_id"], unique=True)
    op.create_index("ix_payment_transactions_transaction_id", "payment_transactions", ["transaction_id"], unique=True)

    # ── 12. api_keys ──────────────────────────────────────────────────────────
    op.create_table(
        "api_keys",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("key_prefix", sa.String(16), nullable=False),
        sa.Column("key_hash", sa.String(128), nullable=False),
        sa.Column("rate_limit_per_min", sa.Integer, nullable=True, server_default="60"),
        sa.Column("is_active", sa.Boolean, nullable=True, server_default=sa.text("1")),
        sa.Column("last_used_at", sa.DateTime, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_api_keys_id", "api_keys", ["id"])
    op.create_index("ix_api_keys_user_id", "api_keys", ["user_id"])
    op.create_index("ix_api_keys_key_prefix", "api_keys", ["key_prefix"])

    # ── 13. webhook_endpoints ─────────────────────────────────────────────────
    op.create_table(
        "webhook_endpoints",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("url", sa.String(500), nullable=False),
        sa.Column("secret", sa.String(64), nullable=False),
        sa.Column("events", sa.String(255), nullable=True, server_default="job.completed,job.failed"),
        sa.Column("is_active", sa.Boolean, nullable=True, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_webhook_endpoints_id", "webhook_endpoints", ["id"])
    op.create_index("ix_webhook_endpoints_user_id", "webhook_endpoints", ["user_id"])

    # ── 14. tool_ratings ──────────────────────────────────────────────────────
    op.create_table(
        "tool_ratings",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
        sa.Column("tool_type", sa.String(100), nullable=False),
        sa.Column("category", sa.String(50), nullable=True),
        sa.Column("stars", sa.Integer, nullable=False),
        sa.Column("comment", sa.Text, nullable=True),
        sa.Column("session_id", sa.String(36), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_tool_ratings_id", "tool_ratings", ["id"])
    op.create_index("ix_tool_ratings_user_id", "tool_ratings", ["user_id"])
    op.create_index("ix_tool_ratings_tool_type", "tool_ratings", ["tool_type"])
    op.create_index("ix_tool_ratings_session_id", "tool_ratings", ["session_id"])

    # ── 15. support_tickets ───────────────────────────────────────────────────
    op.create_table(
        "support_tickets",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("user_email", sa.String(255), nullable=False),
        sa.Column("user_name", sa.String(255), nullable=True),
        sa.Column("subject", sa.String(255), nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("status", sa.String(50), nullable=False, server_default="open"),
        sa.Column("priority", sa.String(50), nullable=False, server_default="medium"),
        sa.Column("admin_notes", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("updated_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_support_tickets_id", "support_tickets", ["id"])
    op.create_index("ix_support_tickets_user_id", "support_tickets", ["user_id"])
    op.create_index("ix_support_tickets_status", "support_tickets", ["status"])

    # ── 16. ip_bans ───────────────────────────────────────────────────────────
    op.create_table(
        "ip_bans",
        sa.Column("ip_address", sa.String(50), primary_key=True),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("banned_by", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_ip_bans_ip_address", "ip_bans", ["ip_address"])

    # ── 17. social_media_downloads ────────────────────────────────────────────
    op.create_table(
        "social_media_downloads",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), nullable=True),
        sa.Column("platform", sa.String(50), nullable=False, server_default="instagram"),
        sa.Column("source_url", sa.Text, nullable=False),
        sa.Column("media_type", sa.String(50), nullable=False, server_default="video"),
        sa.Column("status", sa.String(50), nullable=False, server_default="PENDING"),
        sa.Column("file_size", sa.Integer, nullable=True, server_default="0"),
        sa.Column("filename", sa.String(255), nullable=True),
        sa.Column("storage_path", sa.Text, nullable=True),
        sa.Column("title", sa.Text, nullable=True),
        sa.Column("author", sa.String(100), nullable=True),
        sa.Column("thumbnail_url", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("expires_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_social_media_downloads_id", "social_media_downloads", ["id"])
    op.create_index("ix_social_media_downloads_user_id", "social_media_downloads", ["user_id"])

    # ── 18. student_verifications ─────────────────────────────────────────────
    op.create_table(
        "student_verifications",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("student_name", sa.String(255), nullable=False),
        sa.Column("college_name", sa.String(255), nullable=False),
        sa.Column("student_id_number", sa.String(100), nullable=False),
        sa.Column("graduation_year", sa.Integer, nullable=True),
        sa.Column("id_card_filename", sa.String(255), nullable=False),
        sa.Column("id_card_path", sa.Text, nullable=False),
        sa.Column("file_size", sa.Integer, nullable=False, server_default="0"),
        sa.Column("mime_type", sa.String(100), nullable=False, server_default="image/jpeg"),
        sa.Column("extracted_text", sa.Text, nullable=True),
        sa.Column("ai_confidence_score", sa.Float, nullable=True, server_default="0.0"),
        sa.Column("detected_keywords", sa.Text, nullable=True),
        sa.Column("status", sa.String(50), nullable=False, server_default="pending_review"),
        sa.Column("rejection_reason", sa.Text, nullable=True),
        sa.Column("reviewed_by", sa.String(100), nullable=True),
        sa.Column("valid_until", sa.DateTime, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=True),
        sa.Column("updated_at", sa.DateTime, nullable=True),
    )
    op.create_index("ix_student_verifications_id", "student_verifications", ["id"])
    op.create_index("ix_student_verifications_user_id", "student_verifications", ["user_id"])
    op.create_index("ix_student_verifications_student_id_number", "student_verifications", ["student_id_number"])
    op.create_index("ix_student_verifications_status", "student_verifications", ["status"])


def downgrade() -> None:
    """Drop all DocuFlow AI tables in reverse dependency order."""
    op.drop_table("student_verifications")
    op.drop_table("social_media_downloads")
    op.drop_table("ip_bans")
    op.drop_table("support_tickets")
    op.drop_table("tool_ratings")
    op.drop_table("webhook_endpoints")
    op.drop_table("api_keys")
    op.drop_table("payment_transactions")
    op.drop_table("ocr_results")
    op.drop_table("audit_logs")
    op.drop_table("tool_usages")
    op.drop_table("invoice_results")
    op.drop_table("ai_requests")
    op.drop_table("document_chunks")
    op.drop_table("jobs")
    op.drop_table("files")
    op.drop_table("sessions")
    op.drop_table("users")
