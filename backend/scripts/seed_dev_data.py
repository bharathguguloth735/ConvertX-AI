"""
ConvertXAI — Idempotent Development Seed Script
Populates the local development database with sample users, organization workspace,
files, completed job records, and an initial CQRS audit domain event.

Usage:
    python -m scripts.seed_dev_data
    python -m scripts.seed_dev_data --dry-run
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List

from app.config import settings
from app.cqrs import RecordSecurityEventCommand, dispatch_audit_command_best_effort
from app.database import AsyncSessionLocal, create_tables
from app.models import (
    File as FileModel,
)
from app.models import (
    FileStatus,
    JobStatus,
    Organization,
    OrganizationMember,
    OrganizationRole,
    ProcessingJob,
    SubscriptionPlan,
    ToolCategory,
    User,
    UserRole,
)
from app.security.auth import hash_password
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _ensure_user(
    db: AsyncSession,
    *,
    email: str,
    username: str,
    full_name: str,
    password: str,
    role: str,
    plan: str,
) -> tuple[User, bool]:
    existing = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if existing is not None:
        return existing, False

    user = User(
        id=str(uuid.uuid4()),
        email=email,
        username=username,
        full_name=full_name,
        hashed_password=hash_password(password),
        role=role,
        plan=plan,
        is_active=True,
        is_email_verified=True,
    )
    db.add(user)
    await db.flush()
    return user, True


async def seed_dev_data(*, dry_run: bool = False) -> Dict[str, Any]:
    """Seed deterministic development fixtures. Refuses execution in production."""
    if settings.is_production:
        raise RuntimeError(f"Refusing to run dev seed script in production environment (APP_ENV={settings.app_env!r}).")

    await create_tables()
    created: Dict[str, int] = {
        "users": 0,
        "organizations": 0,
        "files": 0,
        "jobs": 0,
        "cqrs_events": 0,
    }

    async with AsyncSessionLocal() as db:
        demo_user, user_created = await _ensure_user(
            db,
            email="demo@convertx.ai",
            username="demo_dev",
            full_name="Demo Developer",
            password="DemoUser@2026!",
            role=UserRole.USER.value,
            plan=SubscriptionPlan.PRO.value,
        )
        if user_created:
            created["users"] += 1

        admin_user, admin_created = await _ensure_user(
            db,
            email="admin-demo@convertx.ai",
            username="admin_dev",
            full_name="Demo Platform Admin",
            password="DemoAdmin@2026!",
            role=UserRole.ADMIN.value,
            plan=SubscriptionPlan.ENTERPRISE.value,
        )
        if admin_created:
            created["users"] += 1

        org = (await db.execute(select(Organization).where(Organization.slug == "demo-workspace"))).scalar_one_or_none()
        if org is None:
            org = Organization(
                id=str(uuid.uuid4()),
                name="ConvertX Demo Workspace",
                slug="demo-workspace",
                owner_id=demo_user.id,
                plan=SubscriptionPlan.PRO.value,
            )
            db.add(org)
            await db.flush()
            db.add(
                OrganizationMember(
                    id=str(uuid.uuid4()),
                    organization_id=org.id,
                    user_id=demo_user.id,
                    role=OrganizationRole.OWNER.value,
                    status="active",
                )
            )
            created["organizations"] += 1

        input_file = (
            await db.execute(
                select(FileModel).where(
                    FileModel.user_id == demo_user.id,
                    FileModel.file_hash == "seed_demo_pdf_v1",
                )
            )
        ).scalar_one_or_none()
        if input_file is None:
            input_file = FileModel(
                id=str(uuid.uuid4()),
                user_id=demo_user.id,
                organization_id=org.id,
                file_hash="seed_demo_pdf_v1",
                original_filename="quarterly_report.pdf",
                stored_filename="seed_quarterly_report.pdf",
                storage_path="seed/quarterly_report.pdf",
                mime_type="application/pdf",
                file_size=128400,
                file_extension=".pdf",
                status=FileStatus.COMPLETED.value,
                tool_type="pdf_to_word",
                category=ToolCategory.PDF.value,
                is_output=False,
            )
            db.add(input_file)
            await db.flush()
            created["files"] += 1

        output_file = (
            await db.execute(
                select(FileModel).where(
                    FileModel.user_id == demo_user.id,
                    FileModel.file_hash == "seed_demo_docx_v1",
                )
            )
        ).scalar_one_or_none()
        if output_file is None:
            output_file = FileModel(
                id=str(uuid.uuid4()),
                user_id=demo_user.id,
                organization_id=org.id,
                file_hash="seed_demo_docx_v1",
                original_filename="quarterly_report.docx",
                stored_filename="seed_quarterly_report.docx",
                storage_path="seed/quarterly_report.docx",
                mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                file_size=94210,
                file_extension=".docx",
                status=FileStatus.COMPLETED.value,
                tool_type="pdf_to_word",
                category=ToolCategory.PDF.value,
                is_output=True,
                parent_file_id=input_file.id,
            )
            db.add(output_file)
            await db.flush()
            created["files"] += 1

        sample_job = (
            await db.execute(
                select(ProcessingJob).where(
                    ProcessingJob.user_id == demo_user.id,
                    ProcessingJob.input_file_id == input_file.id,
                    ProcessingJob.job_type == "pdf_to_word",
                )
            )
        ).scalar_one_or_none()
        if sample_job is None:
            now = _utc_now_naive()
            sample_job = ProcessingJob(
                id=str(uuid.uuid4()),
                user_id=demo_user.id,
                job_type="pdf_to_word",
                category=ToolCategory.PDF.value,
                status=JobStatus.COMPLETED.value,
                progress=100,
                input_file_id=input_file.id,
                output_file_id=output_file.id,
                result='{"pages": 6, "output_format": "docx"}',
                started_at=now,
                completed_at=now,
                processing_time_ms=420,
            )
            db.add(sample_job)
            await db.flush()
            created["jobs"] += 1

        event_record = await dispatch_audit_command_best_effort(
            RecordSecurityEventCommand(
                actor_id=admin_user.id,
                aggregate_id="dev-seed",
                event_type="SecurityEventRecorded",
                idempotency_key="seed:dev:initialized:v1",
                payload={
                    "action": "dev_seed_initialized",
                    "environment": settings.app_env,
                    "seeded_users": [demo_user.email, admin_user.email],
                },
            ),
            db,
        )
        if event_record is not None:
            created["cqrs_events"] += 1

        if dry_run:
            await db.rollback()
        else:
            await db.commit()

    return {
        "dry_run": dry_run,
        "environment": settings.app_env,
        "created": created,
    }


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed ConvertXAI local development fixtures.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate database models and preview seed counts without committing changes.",
    )
    args = parser.parse_args(argv)
    summary = asyncio.run(seed_dev_data(dry_run=args.dry_run))
    mode = "DRY-RUN" if summary["dry_run"] else "COMMITTED"
    print(f"[seed_dev_data] {mode} ({summary['environment']}): {summary['created']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
