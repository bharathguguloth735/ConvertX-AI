"""
ConvertXAI — Social Media Tools Unit & Integration Tests
"""

import pytest
from app.services.social.instagram_provider import InstagramProvider
from app.services.social.provider_base import select_progressive_video_url
from app.services.social.social_service import social_service


def test_instagram_provider_validate_url():
    provider = InstagramProvider()

    # Valid URLs
    valid, msg = provider.validate_url("https://www.instagram.com/p/C3x9L0P/ ")
    assert valid is True

    valid_reel, msg = provider.validate_url("https://www.instagram.com/reel/C3x9L0P/")
    assert valid_reel is True

    # Invalid URL
    invalid, msg = provider.validate_url("https://example.com/not-instagram")
    assert invalid is False
    assert msg == "This URL is not supported."

    # Private indicator URL
    private_url, msg = provider.validate_url("https://www.instagram.com/stories/secret_user/123456/")
    assert private_url is False
    assert msg == "This content is private and cannot be accessed."


def test_social_service_routes_youtube_and_bare_urls_ignoring_stale_instagram_hint():
    valid, platform, _ = social_service.validate_url(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        platform_hint="instagram",
    )
    assert valid is True
    assert platform == "video_url"

    provider = social_service.get_provider_for_url(
        "Watch this youtube.com/live/dQw4w9WgXcQ?si=abc",
        platform_hint="instagram",
    )
    assert provider is not None
    assert provider.platform_name == "video_url"

    bare_valid, bare_platform, _ = social_service.validate_url("youtube.com/watch?v=dQw4w9WgXcQ")
    assert bare_valid is True
    assert bare_platform == "video_url"


@pytest.mark.asyncio
async def test_social_service_analyze_and_download():
    url = "https://www.instagram.com/reel/C8X9L0P1234/"

    # Test analyze
    metadata = await social_service.analyze_url(url)
    assert metadata.platform == "instagram"
    assert metadata.is_public is True
    assert len(metadata.options) > 0

    # Test download
    option_id = metadata.options[0].id
    content, filename, mime_type = await social_service.download_media(url, option_id)
    assert len(content) > 0
    assert filename.startswith("instagram_")
    assert mime_type in ["video/mp4", "image/jpeg", "audio/mpeg"]


def test_select_progressive_video_url_skips_manifests_and_prefers_mp4():
    info = {
        "url": "https://cdn.example.com/playlist.m3u8",
        "formats": [
            {
                "url": "https://cdn.example.com/video_only.mp4",
                "ext": "mp4",
                "vcodec": "avc1",
                "acodec": "none",
                "protocol": "https",
            },
            {
                "url": "https://cdn.example.com/combined.mp4",
                "ext": "mp4",
                "vcodec": "avc1",
                "acodec": "mp4a",
                "protocol": "https",
            },
            {
                "url": "https://cdn.example.com/hls_stream.m3u8",
                "ext": "mp4",
                "vcodec": "avc1",
                "acodec": "mp4a",
                "protocol": "m3u8_native",
            },
        ],
    }
    assert select_progressive_video_url(info) == "https://cdn.example.com/combined.mp4"


@pytest.mark.asyncio
async def test_proxy_preview_blocks_private_hosts_and_streams_range(async_client, monkeypatch):
    blocked = await async_client.get("/api/social/proxy-preview", params={"url": "http://127.0.0.1/video.mp4"})
    assert blocked.status_code == 400

    class _FakeUpstream:
        status_code = 206
        headers = {
            "content-type": "video/mp4",
            "content-length": "5",
            "content-range": "bytes 0-4/10",
            "accept-ranges": "bytes",
        }

        async def aiter_bytes(self, chunk_size=65536):
            yield b"01234"

        async def aclose(self):
            return None

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            self.sent_headers = {}

        def build_request(self, method, url, headers=None):
            self.sent_headers = headers or {}
            return (method, url, headers)

        async def send(self, req, stream=False):
            assert stream is True
            assert self.sent_headers.get("Range") == "bytes=0-4"
            return _FakeUpstream()

        async def aclose(self):
            return None

    import httpx

    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    res = await async_client.get(
        "/api/social/proxy-preview",
        params={"url": "https://scontent.cdninstagram.com/v/video.mp4"},
        headers={"Range": "bytes=0-4"},
    )
    assert res.status_code == 206
    assert res.headers.get("content-range") == "bytes 0-4/10"
    assert res.headers.get("accept-ranges") == "bytes"
    assert res.content == b"01234"


@pytest.mark.asyncio
async def test_social_download_history_serialization(async_client, sync_db, mock_user, auth_headers):
    import uuid
    from datetime import datetime, timedelta, timezone

    from app.models.social import DownloadStatus, SocialMediaDownload

    record_id = f"soc_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    row = SocialMediaDownload(
        id=record_id,
        user_id=mock_user.id,
        platform="instagram",
        source_url="https://www.instagram.com/reel/C8X9L0P1234/",
        media_type="reel",
        status=DownloadStatus.COMPLETED.value,
        file_size=None,
        filename="sample_reel.mp4",
        storage_path="temp/sample_reel.mp4",
        title="Sample Reel",
        author="@creator",
        created_at=now,
        expires_at=now + timedelta(hours=1),
    )
    sync_db.add(row)
    sync_db.commit()

    try:
        anon_res = await async_client.get("/api/social/history")
        assert anon_res.status_code == 200
        assert anon_res.json() == {"items": []}

        res = await async_client.get("/api/social/history", headers=auth_headers)
        assert res.status_code == 200
        items = res.json()["items"]
        assert len(items) >= 1
        matched = next((it for it in items if it["id"] == record_id), None)
        assert matched is not None
        assert matched["platform"] == "instagram"
        assert matched["media_type"] == "reel"
        assert matched["status"] == "COMPLETED"
        assert matched["title"] == "Sample Reel"
        assert matched["author"] == "@creator"
        assert matched["filename"] == "sample_reel.mp4"
        assert matched["file_size"] == 0
        assert matched["download_url"] == "/api/social/file/sample_reel.mp4"
    finally:
        sync_db.delete(row)
        sync_db.commit()
