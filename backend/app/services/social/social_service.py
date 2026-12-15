"""
ConvertXAI — Social Media Service Registry & Storage Manager
Central service to manage providers, temporary media caching, and cleanup.
"""

import asyncio
import glob
import hashlib
import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, Optional, Tuple

from app.config import settings
from app.security.rate_limiter import _get_redis_client
from app.services.social.generic_video_provider import GenericVideoProvider
from app.services.social.instagram_provider import InstagramProvider
from app.services.social.provider_base import SocialMediaMetadata, SocialMediaProvider

logger = logging.getLogger("convertxai.social.service")

# Directory for storing temporary social downloads before cleanup
TEMP_SOCIAL_DIR = os.path.join(settings.storage_local_path, "social_temp")

# In-memory synchronization & caching fallbacks when Redis is not available
_LOCAL_MEDIA_LOCKS: Dict[str, asyncio.Lock] = {}
_LOCAL_MEDIA_CACHE: Dict[str, Tuple[float, bytes, str, str]] = {}


class SocialMediaService:
    """
    Registry and manager for social media providers.
    Supports easy registration of new platform providers.
    """

    def __init__(self):
        self._providers: Dict[str, SocialMediaProvider] = {}
        # Register default providers
        self.register_provider(InstagramProvider())
        self.register_provider(GenericVideoProvider())

    def register_provider(self, provider: SocialMediaProvider):
        """Register a new platform provider."""
        self._providers[provider.platform_name.lower()] = provider
        logger.info(f"Registered SocialMediaProvider: {provider.platform_name}")

    @staticmethod
    def _normalize_url_input(url: str) -> str:
        """Extract HTTP/HTTPS URL from share text or prepend https:// for bare supported domains."""
        if not url:
            return ""
        raw = url.strip()
        if not raw:
            return ""
        import re

        match = re.search(r"https?://[^\s<>\"']+", raw, re.IGNORECASE)
        if match:
            return match.group(0).rstrip(".,);]>")
        known_hosts = (
            "instagram.com",
            "www.instagram.com",
            "instagr.am",
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtu.be",
            "tiktok.com",
            "www.tiktok.com",
            "twitter.com",
            "www.twitter.com",
            "x.com",
            "www.x.com",
            "facebook.com",
            "www.facebook.com",
            "fb.watch",
            "vimeo.com",
            "reddit.com",
            "www.reddit.com",
        )
        for token in raw.split():
            cleaned_tok = token.rstrip(".,);]>")
            lowered_tok = cleaned_tok.lower()
            if any(lowered_tok.startswith(host + "/") or lowered_tok == host for host in known_hosts):
                return f"https://{cleaned_tok}"
        return raw

    def get_provider_for_url(self, url: str, platform_hint: Optional[str] = None) -> Optional[SocialMediaProvider]:
        """Find matching provider for URL without allowing stale UI tab hints to reject other valid video URLs."""
        normalized_url = self._normalize_url_input(url)
        if not normalized_url:
            return None
        clean_url = normalized_url.strip().lower()
        if "instagram.com" in clean_url or "instagr.am" in clean_url:
            return self._providers.get("instagram")

        # Any valid HTTP/HTTPS URL routes to GenericVideoProvider (even if stale tab hint was "instagram")
        if clean_url.startswith("http://") or clean_url.startswith("https://"):
            return self._providers.get("video_url")

        if platform_hint == "instagram":
            return self._providers.get("instagram")

        return None

    def validate_url(self, url: str, platform_hint: Optional[str] = None) -> Tuple[bool, str, str]:
        """
        Validate URL syntax & provider support.
        Returns (is_valid, platform, message).
        """
        normalized_url = self._normalize_url_input(url)
        provider = self.get_provider_for_url(normalized_url, platform_hint)
        if not provider:
            return False, "unknown", "This URL is not supported."

        is_valid, msg = provider.validate_url(normalized_url)
        return is_valid, provider.platform_name, msg or ("Valid URL" if is_valid else "This URL is not supported.")

    async def analyze_url(self, url: str, platform_hint: Optional[str] = None) -> SocialMediaMetadata:
        """
        Analyze public URL and retrieve metadata & media options.
        """
        normalized_url = self._normalize_url_input(url)
        provider = self.get_provider_for_url(normalized_url, platform_hint)
        if not provider:
            raise ValueError("This URL is not supported.")

        return await provider.get_metadata(normalized_url)

    async def download_media(
        self, url: str, option_id: str, platform_hint: Optional[str] = None
    ) -> Tuple[bytes, str, str]:
        """
        Download user-selected option of permitted public media.
        Uses distributed Redis locking to prevent duplicate parallel downloads
        of viral media content, with deduplication caching and local fallback.
        Returns (content_bytes, filename, mime_type).
        """
        normalized_url = self._normalize_url_input(url)
        provider = self.get_provider_for_url(normalized_url, platform_hint)
        if not provider:
            raise ValueError("This URL is not supported.")

        url = normalized_url

        url_hash = hashlib.sha256(f"{url.strip().lower()}:{option_id}".encode()).hexdigest()
        lock_key = f"lock:media_download:{url_hash}"
        cache_meta_key = f"cache:media_meta:{url_hash}"

        client = await _get_redis_client()

        # 1. Check Redis cache first
        if client:
            try:
                cached_json = await client.get(cache_meta_key)
                if cached_json:
                    meta = json.loads(cached_json)
                    file_path = meta.get("file_path")
                    if file_path and os.path.isfile(file_path):
                        with open(file_path, "rb") as f:
                            return f.read(), meta["filename"], meta["mime_type"]
            except Exception as e:
                logger.warning(f"Redis cache check encountered error: {e}")

        # Check in-memory cache
        now = time.time()
        if url_hash in _LOCAL_MEDIA_CACHE:
            exp, c_bytes, c_filename, c_mime = _LOCAL_MEDIA_CACHE[url_hash]
            if exp > now:
                return c_bytes, c_filename, c_mime
            else:
                _LOCAL_MEDIA_CACHE.pop(url_hash, None)

        # 2. Redis Distributed Locking
        if client:
            lock_token = str(uuid.uuid4())
            acquired = False
            try:
                acquired = await client.set(lock_key, lock_token, nx=True, ex=60)
            except Exception as e:
                logger.warning(f"Redis lock acquisition error: {e}")
                client = None

            if client and not acquired:
                # Another concurrent request is actively downloading this media; poll cache
                for _ in range(30):
                    await asyncio.sleep(0.5)
                    try:
                        cached_json = await client.get(cache_meta_key)
                        if cached_json:
                            meta = json.loads(cached_json)
                            file_path = meta.get("file_path")
                            if file_path and os.path.isfile(file_path):
                                with open(file_path, "rb") as f:
                                    return f.read(), meta["filename"], meta["mime_type"]
                        # If lock has been released without populating cache, break to retry
                        is_locked = await client.get(lock_key)
                        if not is_locked:
                            break
                    except Exception:
                        break

            if client:
                try:
                    content, filename, mime_type = await provider.download_permitted_media(url, option_id)
                    file_path = self.save_temp_file(content, filename)
                    # Cache metadata for 10 minutes
                    try:
                        meta_dict = {"file_path": file_path, "filename": filename, "mime_type": mime_type}
                        await client.set(cache_meta_key, json.dumps(meta_dict), ex=600)
                    except Exception as ce:
                        logger.warning(f"Failed setting media cache in Redis: {ce}")
                    _LOCAL_MEDIA_CACHE[url_hash] = (time.time() + 600, content, filename, mime_type)
                    return content, filename, mime_type
                finally:
                    try:
                        val = await client.get(lock_key)
                        if val == lock_token:
                            await client.delete(lock_key)
                    except Exception as re:
                        logger.warning(f"Error releasing Redis media lock: {re}")

        # 3. In-memory locking fallback
        if url_hash not in _LOCAL_MEDIA_LOCKS:
            _LOCAL_MEDIA_LOCKS[url_hash] = asyncio.Lock()

        async with _LOCAL_MEDIA_LOCKS[url_hash]:
            # Double-check local cache inside lock
            now = time.time()
            if url_hash in _LOCAL_MEDIA_CACHE:
                exp, c_bytes, c_filename, c_mime = _LOCAL_MEDIA_CACHE[url_hash]
                if exp > now:
                    return c_bytes, c_filename, c_mime

            content, filename, mime_type = await provider.download_permitted_media(url, option_id)
            self.save_temp_file(content, filename)
            _LOCAL_MEDIA_CACHE[url_hash] = (time.time() + 600, content, filename, mime_type)
            return content, filename, mime_type

    @staticmethod
    def save_temp_file(content: bytes, filename: str) -> str:
        """
        Save temporary media file to local disk for download serving.
        """
        os.makedirs(TEMP_SOCIAL_DIR, exist_ok=True)
        file_path = os.path.join(TEMP_SOCIAL_DIR, filename)
        with open(file_path, "wb") as f:
            f.write(content)
        return file_path

    @staticmethod
    def cleanup_expired_files(max_age_hours: int = 1):
        """
        Automatically clean up temporary social media files older than max_age_hours.
        """
        if not os.path.exists(TEMP_SOCIAL_DIR):
            return

        now = datetime.now(timezone.utc).timestamp()
        cutoff = now - (max_age_hours * 3600)
        removed_count = 0

        for filepath in glob.glob(os.path.join(TEMP_SOCIAL_DIR, "*")):
            try:
                if os.path.isfile(filepath):
                    mtime = os.path.getmtime(filepath)
                    if mtime < cutoff:
                        os.remove(filepath)
                        removed_count += 1
            except Exception as e:
                logger.warning(f"Error cleaning up temporary file {filepath}: {e}")

        if removed_count > 0:
            logger.info(f"Cleaned up {removed_count} expired temporary social media files.")


# Global singleton instance
social_service = SocialMediaService()
