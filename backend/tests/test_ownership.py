"""
Tests for ConvertXAI Resource Ownership Verification (Security Essential #10 — IDOR Prevention).
Verifies user-scoped access control, admin overrides, and 404 responses
(to prevent resource enumeration attacks).
"""

from unittest.mock import AsyncMock, MagicMock

import pytest
from app.models import File as FileModel
from app.models import Job, User
from app.security.ownership import (
    verify_file_ownership,
    verify_job_ownership,
    verify_resource_ownership_check,
)
from fastapi import HTTPException


@pytest.mark.asyncio
async def test_verify_file_ownership_success_owner():
    mock_file = MagicMock(spec=FileModel)
    mock_file.id = "file-123"
    mock_file.user_id = "user-1"

    current_user = MagicMock(spec=User)
    current_user.id = "user-1"
    current_user.role = "user"

    mock_db = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = mock_file
    mock_db.execute.return_value = mock_result

    result = await verify_file_ownership(
        file_id="file-123",
        current_user=current_user,
        db=mock_db,
    )
    assert result == mock_file


@pytest.mark.asyncio
async def test_verify_file_ownership_unauthorized_user_raises_404():
    # When user does not own file, it must raise 404 (not 403) to prevent IDOR enumeration
    current_user = MagicMock(spec=User)
    current_user.id = "attacker-user"
    current_user.role = "user"

    mock_db = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None
    mock_db.execute.return_value = mock_result

    with pytest.raises(HTTPException) as exc_info:
        await verify_file_ownership(
            file_id="file-123",
            current_user=current_user,
            db=mock_db,
        )
    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "File not found"


@pytest.mark.asyncio
async def test_verify_file_ownership_admin_override():
    mock_file = MagicMock(spec=FileModel)
    mock_file.id = "file-123"
    mock_file.user_id = "victim-user"

    admin_user = MagicMock(spec=User)
    admin_user.id = "admin-1"
    admin_user.role = "admin"

    mock_db = AsyncMock()
    # First query (user_id match) returns None, second query (admin override by id) returns mock_file
    result_user = MagicMock()
    result_user.scalar_one_or_none.return_value = None
    result_admin = MagicMock()
    result_admin.scalar_one_or_none.return_value = mock_file
    mock_db.execute.side_effect = [result_user, result_admin]

    result = await verify_file_ownership(
        file_id="file-123",
        current_user=admin_user,
        db=mock_db,
    )
    assert result == mock_file


@pytest.mark.asyncio
async def test_verify_job_ownership_success_owner():
    mock_job = MagicMock(spec=Job)
    mock_job.id = "job-456"
    mock_job.user_id = "user-1"

    current_user = MagicMock(spec=User)
    current_user.id = "user-1"
    current_user.role = "user"

    mock_db = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = mock_job
    mock_db.execute.return_value = mock_result

    result = await verify_job_ownership(
        job_id="job-456",
        current_user=current_user,
        db=mock_db,
    )
    assert result == mock_job


@pytest.mark.asyncio
async def test_verify_job_ownership_unauthorized_user_raises_404():
    current_user = MagicMock(spec=User)
    current_user.id = "attacker-user"
    current_user.role = "user"

    mock_db = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None
    mock_db.execute.return_value = mock_result

    with pytest.raises(HTTPException) as exc_info:
        await verify_job_ownership(
            job_id="job-456",
            current_user=current_user,
            db=mock_db,
        )
    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Job not found"


@pytest.mark.asyncio
async def test_verify_resource_ownership_check_generic():
    mock_db = AsyncMock()
    mock_obj = MagicMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = mock_obj
    mock_db.execute.return_value = mock_res

    res = await verify_resource_ownership_check(
        resource_id="res-1",
        user_id="user-1",
        model_class=Job,
        db=mock_db,
    )
    assert res == mock_obj
