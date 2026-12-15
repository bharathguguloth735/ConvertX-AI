"""
ConvertXAI — Unit and Integration Tests for User Profile, Password Change & Usage APIs
"""

import uuid

import pytest
from app.api.auth import change_password, get_user_usage, update_profile
from app.database import AsyncSessionLocal, create_tables
from app.models.core import File, FileStatus, SubscriptionPlan, User, UserRole
from app.schemas.auth import ChangePasswordRequest, UpdateProfileRequest
from app.security.auth import hash_password, verify_password
from app.security.plan_limits import PLAN_LIMITS
from fastapi import HTTPException


@pytest.mark.asyncio
async def test_update_profile():
    await create_tables()
    user_id = str(uuid.uuid4())
    raw_password = "InitialPassword123!"

    async with AsyncSessionLocal() as session:
        user = User(
            id=user_id,
            email=f"user_{uuid.uuid4().hex[:6]}@convertxai.com",
            username=f"user_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password(raw_password),
            full_name="Original Name",
            avatar_url=None,
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)

        # Update full_name and avatar_url
        req = UpdateProfileRequest(full_name="Updated Name", avatar_url="https://example.com/avatar.png")
        res = await update_profile(req, current_user=user, db=session)

        assert res.full_name == "Updated Name"
        assert res.avatar_url == "https://example.com/avatar.png"
        assert user.full_name == "Updated Name"
        assert user.avatar_url == "https://example.com/avatar.png"


@pytest.mark.asyncio
async def test_change_password_success_and_failure():
    await create_tables()
    user_id = str(uuid.uuid4())
    initial_password = "InitialPassword123!"
    new_password = "NewSecurePassword789!"

    async with AsyncSessionLocal() as session:
        user = User(
            id=user_id,
            email=f"pwd_{uuid.uuid4().hex[:6]}@convertxai.com",
            username=f"pwd_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password(initial_password),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.FREE.value,
            is_active=True,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)

        # 1. Wrong current password fails
        bad_req = ChangePasswordRequest(current_password="WrongPassword123!", new_password=new_password)
        with pytest.raises(HTTPException) as exc_info:
            await change_password(bad_req, current_user=user, db=session)
        assert exc_info.value.status_code == 400
        assert "Current password does not match" in exc_info.value.detail

        # 2. Same new password fails
        same_req = ChangePasswordRequest(current_password=initial_password, new_password=initial_password)
        with pytest.raises(HTTPException) as exc_info:
            await change_password(same_req, current_user=user, db=session)
        assert exc_info.value.status_code == 400
        assert "different from current password" in exc_info.value.detail

        # 3. Correct change succeeds
        good_req = ChangePasswordRequest(current_password=initial_password, new_password=new_password)
        res = await change_password(good_req, current_user=user, db=session)
        assert res["message"] == "Password updated successfully"
        assert verify_password(new_password, user.hashed_password) is True


@pytest.mark.asyncio
async def test_get_user_usage_calculation():
    await create_tables()
    user_id = str(uuid.uuid4())

    async with AsyncSessionLocal() as session:
        user = User(
            id=user_id,
            email=f"usage_{uuid.uuid4().hex[:6]}@convertxai.com",
            username=f"usage_{uuid.uuid4().hex[:6]}",
            hashed_password=hash_password("Pass123456!"),
            role=UserRole.USER.value,
            plan=SubscriptionPlan.PRO.value,
            is_active=True,
            storage_used_bytes=1024 * 1024 * 5,  # 5 MB
            ai_requests_used=12,
            conversions_used=35,
        )
        session.add(user)

        # Add 2 files for this user
        f1 = File(
            id=str(uuid.uuid4()),
            user_id=user_id,
            original_filename="doc.pdf",
            stored_filename="doc.pdf",
            storage_path="/storage/doc.pdf",
            mime_type="application/pdf",
            file_size=1024 * 500,  # 500 KB
            file_extension=".pdf",
            status=FileStatus.COMPLETED.value,
            category="pdf",
        )
        f2 = File(
            id=str(uuid.uuid4()),
            user_id=user_id,
            original_filename="img.png",
            stored_filename="img.png",
            storage_path="/storage/img.png",
            mime_type="image/png",
            file_size=1024 * 300,  # 300 KB
            file_extension=".png",
            status=FileStatus.COMPLETED.value,
            category="image",
        )
        session.add(f1)
        session.add(f2)
        await session.commit()
        await session.refresh(user)

        usage = await get_user_usage(current_user=user, db=session)
        assert usage.plan == SubscriptionPlan.PRO.value
        assert usage.storage_limit_bytes == PLAN_LIMITS["pro"]["storage_bytes"]
        assert usage.ai_requests_used == 12
        assert usage.conversions_used == 35
        assert usage.total_files == 2
        assert usage.files_by_type.get("pdf") == 1
        assert usage.files_by_type.get("image") == 1
        assert usage.files_by_type_bytes.get("pdf") == 1024 * 500
        assert usage.files_by_type_bytes.get("image") == 1024 * 300
