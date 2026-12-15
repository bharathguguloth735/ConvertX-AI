"""Tests for PATCH /api/auth/profile persistence, username uniqueness, clearing fields, and notifications."""

import uuid

import pytest


@pytest.mark.asyncio
async def test_profile_update_persists_all_fields_and_validates(
    async_client,
    sync_db,
    mock_user,
    mock_admin,
    auth_headers,
):
    new_username = f"updated_{uuid.uuid4().hex[:8]}"
    new_full_name = "Bharath Guguloth Updated"
    new_avatar = "https://example.com/avatars/bharath.png"

    # 1. Update full_name, username, and avatar_url
    res = await async_client.patch(
        "/api/auth/profile",
        json={
            "full_name": f"  {new_full_name}  ",
            "username": f"  {new_username}  ",
            "avatar_url": new_avatar,
        },
        headers=auth_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["full_name"] == new_full_name
    assert body["username"] == new_username
    assert body["avatar_url"] == new_avatar

    # 2. Verify /api/auth/me returns persisted changes
    me_res = await async_client.get("/api/auth/me", headers=auth_headers)
    assert me_res.status_code == 200
    me_body = me_res.json()
    assert me_body["full_name"] == new_full_name
    assert me_body["username"] == new_username
    assert me_body["avatar_url"] == new_avatar

    # 3. Verify notification persisted for profile update
    notif_res = await async_client.get("/api/jobs/notifications", headers=auth_headers)
    assert notif_res.status_code == 200
    assert any(item["title"] == "Profile Updated" for item in notif_res.json()["items"])

    # 4. Duplicate username is rejected with 400
    dup_res = await async_client.patch(
        "/api/auth/profile",
        json={"username": mock_admin.username},
        headers=auth_headers,
    )
    assert dup_res.status_code == 400
    assert "taken" in dup_res.json()["detail"].lower()

    # 5. Unsafe avatar_url scheme rejected with 422
    bad_avatar = await async_client.patch(
        "/api/auth/profile",
        json={"avatar_url": "javascript:alert(1)"},
        headers=auth_headers,
    )
    assert bad_avatar.status_code == 422

    # 6. Clearing full_name and avatar_url stores None cleanly
    clear_res = await async_client.patch(
        "/api/auth/profile",
        json={"full_name": "   ", "avatar_url": ""},
        headers=auth_headers,
    )
    assert clear_res.status_code == 200
    cleared = clear_res.json()
    assert cleared["full_name"] is None
    assert cleared["avatar_url"] is None


@pytest.mark.asyncio
async def test_profile_avatar_upload_presets_and_unchanged_case_collision(
    async_client,
    sync_db,
    mock_user,
    auth_headers,
    sample_png_bytes,
):
    from app.models.core import SubscriptionPlan, User, UserRole
    from app.security.auth import hash_password

    # Legacy account sharing same lowercased username should NOT prevent mock_user from keeping their own username while saving avatar
    other_uid = uuid.uuid4().hex[:8]
    mixed_username = f"Bharath_{other_uid}"
    mock_user.username = mixed_username
    legacy_other = User(
        id=f"usr_leg_{other_uid}",
        email=f"leg_{other_uid}@example.com",
        username=mixed_username.lower(),
        hashed_password=hash_password("StrongPassword123!"),
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
        is_email_verified=True,
    )
    sync_db.add(legacy_other)
    sync_db.commit()

    # 1. Saving a preset avatar while keeping unchanged username succeeds
    preset_res = await async_client.patch(
        "/api/auth/profile",
        json={
            "full_name": "Updated With Unchanged Username",
            "username": mixed_username,
            "avatar_url": "/avatars/preset-3.svg",
        },
        headers=auth_headers,
    )
    assert preset_res.status_code == 200
    assert preset_res.json()["avatar_url"] == "/avatars/preset-3.svg"

    # 2. Uploading a real PNG avatar saves, sets avatar_url, and serves via GET
    up_res = await async_client.post(
        "/api/auth/profile/avatar",
        files={"file": ("avatar.png", sample_png_bytes, "image/png")},
        headers=auth_headers,
    )
    assert up_res.status_code == 200
    avatar_url = up_res.json()["avatar_url"]
    assert avatar_url.startswith("/api/auth/avatars/")

    get_res = await async_client.get(avatar_url)
    assert get_res.status_code == 200
    assert get_res.headers["content-type"].startswith("image/png")

    # 3. Non-image upload is rejected safely
    bad_up = await async_client.post(
        "/api/auth/profile/avatar",
        files={"file": ("evil.svg", b"<svg><script>alert(1)</script></svg>", "image/svg+xml")},
        headers=auth_headers,
    )
    assert bad_up.status_code == 400
