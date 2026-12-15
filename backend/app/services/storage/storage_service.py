"""
ConvertXAI — Storage Service Abstraction
Supports: LocalStorageService (dev) | S3StorageService (prod)
"""

import hashlib
import hmac
import logging
import os
import shutil
import time
import uuid
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Optional

import aiofiles
from fastapi import HTTPException

try:
    import boto3
    from botocore.exceptions import ClientError
except ImportError:
    boto3 = None
    ClientError = Exception

from app.config import settings

logger = logging.getLogger("convertxai.storage")


def generate_signed_download_token(file_path: str, expires_in: int = 3600) -> str:
    """Generate a tamper-proof HMAC-SHA256 signature for temporary file access."""
    expiry = int(time.time()) + expires_in
    message = f"{file_path}:{expiry}".encode()
    sig = hmac.new(settings.app_secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return f"{expiry}:{sig}"


def verify_signed_download_token(file_path: str, token: str) -> bool:
    """Verify HMAC token validity and ensure it has not expired."""
    try:
        parts = token.split(":")
        if len(parts) != 2:
            return False
        expiry_str, received_sig = parts
        expiry = int(expiry_str)
        if time.time() > expiry:
            return False
        message = f"{file_path}:{expiry}".encode()
        expected_sig = hmac.new(settings.app_secret_key.encode("utf-8"), message, hashlib.sha256).hexdigest()
        return hmac.compare_digest(received_sig, expected_sig)
    except Exception:
        return False


class StorageProvider(ABC):
    """Abstract base class for file storage providers."""

    @abstractmethod
    async def upload(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        """Upload file bytes to storage. Returns stored path."""

    @abstractmethod
    def upload_sync(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        """Synchronously upload file bytes to storage (for Celery workers)."""

    @abstractmethod
    async def download(self, path: str) -> bytes:
        """Download file bytes from storage."""

    @abstractmethod
    def download_sync(self, path: str) -> bytes:
        """Synchronously download file bytes from storage (for Celery workers)."""

    @abstractmethod
    async def delete(self, path: str) -> bool:
        """Delete a file. Returns True on success."""

    @abstractmethod
    async def delete_prefix(self, prefix: str) -> int:
        """Delete all objects matching prefix (e.g. user directory). Returns count of deleted objects."""

    @abstractmethod
    async def exists(self, path: str) -> bool:
        """Check if a file exists."""

    @abstractmethod
    def get_url(self, path: str, filename: Optional[str] = None) -> str:
        """Get a URL/path for accessing the file."""

    @abstractmethod
    def generate_presigned_upload_url(
        self, path: str, content_type: str = "application/octet-stream", expires_in: int = 3600
    ) -> dict:
        """Generate a presigned upload URL/token for direct uploads."""

    @abstractmethod
    async def health_check(self) -> bool:
        """Check whether the storage backend is reachable and operational."""


class LocalStorageService(StorageProvider):
    """Local filesystem storage for development."""

    def __init__(self, base_path: str = "./uploads"):
        self.base_path = Path(base_path)
        self.base_path.mkdir(parents=True, exist_ok=True)

    def _full_path(self, path: str) -> Path:
        # Prevent path traversal
        raw_str = str(path).replace("\\", "/")
        parts = Path(raw_str).parts
        if Path(raw_str).is_absolute() or raw_str.startswith("/") or ".." in parts:
            raise ValueError("Path traversal detected")
        full = (self.base_path / path).resolve()
        base_resolved = self.base_path.resolve()
        try:
            if os.path.commonpath([str(full), str(base_resolved)]) != str(base_resolved):
                raise ValueError("Path traversal detected")
        except ValueError:
            raise ValueError("Path traversal detected")
        return full

    async def upload(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        full = self._full_path(path)
        full.parent.mkdir(parents=True, exist_ok=True)
        async with aiofiles.open(full, "wb") as f:
            await f.write(file_bytes)
        return str(path)

    def upload_sync(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        full = self._full_path(path)
        full.parent.mkdir(parents=True, exist_ok=True)
        with open(full, "wb") as f:
            f.write(file_bytes)
        return str(path)

    async def download(self, path: str) -> bytes:
        full = self._full_path(path)
        if not full.exists():
            raise FileNotFoundError(f"File not found: {path}")
        async with aiofiles.open(full, "rb") as f:
            return await f.read()

    def download_sync(self, path: str) -> bytes:
        full = self._full_path(path)
        if not full.exists():
            raise FileNotFoundError(f"File not found: {path}")
        with open(full, "rb") as f:
            return f.read()

    async def delete(self, path: str) -> bool:
        try:
            full = self._full_path(path)
            if full.exists():
                full.unlink()
            return True
        except Exception:
            return False

    async def delete_prefix(self, prefix: str) -> int:
        """Delete directory or files matching prefix under base_path (GDPR erasure)."""
        clean_prefix = str(prefix).replace("\\", "/").strip("/.")
        if not clean_prefix:
            return 0
        target = (self.base_path / clean_prefix).resolve()
        base_resolved = self.base_path.resolve()
        try:
            if os.path.commonpath([str(target), str(base_resolved)]) != str(base_resolved):
                return 0
        except ValueError:
            return 0

        count = 0
        try:
            if target.exists():
                if target.is_dir():
                    for p in target.glob("**/*"):
                        if p.is_file():
                            count += 1
                    shutil.rmtree(target, ignore_errors=True)
                elif target.is_file():
                    target.unlink(missing_ok=True)
                    count = 1
            return count
        except Exception as e:
            logger.warning(f"LocalStorage delete_prefix error for '{prefix}': {e}")
            return 0

    async def exists(self, path: str) -> bool:
        try:
            return self._full_path(path).exists()
        except Exception:
            return False

    def get_url(self, path: str, filename: Optional[str] = None) -> str:
        from urllib.parse import quote

        token = generate_signed_download_token(path)
        target_name = filename
        if not target_name:
            base_name = Path(path).name
            if "." in base_name:
                target_name = base_name
        if target_name:
            safe_name = quote(target_name, safe="")
            return f"/api/files/download/{path}/{safe_name}?token={token}"
        return f"/api/files/download/{path}?token={token}"

    def generate_presigned_upload_url(
        self, path: str, content_type: str = "application/octet-stream", expires_in: int = 3600
    ) -> dict:
        token = generate_signed_download_token(path, expires_in=expires_in)
        return {
            "upload_url": f"/api/files/upload/direct?path={path}&token={token}",
            "storage_path": path,
            "method": "POST",
            "headers": {"Content-Type": content_type},
            "expires_in": expires_in,
        }

    async def health_check(self) -> bool:
        """Verify local storage directory is writable."""
        try:
            self.base_path.mkdir(parents=True, exist_ok=True)
            test_file = self.base_path / f".health_{uuid.uuid4().hex[:8]}"
            test_file.write_bytes(b"health_ok")
            test_file.unlink(missing_ok=True)
            return True
        except Exception:
            return False


class S3StorageService(StorageProvider):
    """AWS S3 / S3-compatible storage for production."""

    def __init__(self):
        self.client = boto3.client(
            "s3",
            region_name=settings.aws_region,
            aws_access_key_id=settings.aws_access_key_id,
            aws_secret_access_key=settings.aws_secret_access_key,
        )
        self.bucket = settings.aws_s3_bucket

    async def upload(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        self.client.put_object(
            Bucket=self.bucket,
            Key=path,
            Body=file_bytes,
            ContentType=content_type,
        )
        return path

    def upload_sync(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        self.client.put_object(
            Bucket=self.bucket,
            Key=path,
            Body=file_bytes,
            ContentType=content_type,
        )
        return path

    async def download(self, path: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=path)
        return response["Body"].read()

    def download_sync(self, path: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=path)
        return response["Body"].read()

    async def delete(self, path: str) -> bool:
        try:
            self.client.delete_object(Bucket=self.bucket, Key=path)
            return True
        except ClientError:
            return False

    async def delete_prefix(self, prefix: str) -> int:
        """Delete all objects in S3 matching the prefix (GDPR erasure)."""
        import asyncio

        if not boto3 or not self.client or not self.bucket:
            return 0

        def _sync_delete_prefix() -> int:
            clean_prefix = str(prefix).strip("/")
            if not clean_prefix:
                return 0
            paginator = self.client.get_paginator("list_objects_v2")
            deleted_count = 0
            for page in paginator.paginate(Bucket=self.bucket, Prefix=clean_prefix):
                objects = page.get("Contents", [])
                if not objects:
                    continue
                delete_keys = [{"Key": obj["Key"]} for obj in objects]
                self.client.delete_objects(Bucket=self.bucket, Delete={"Objects": delete_keys, "Quiet": True})
                deleted_count += len(delete_keys)
            return deleted_count

        try:
            return await asyncio.to_thread(_sync_delete_prefix)
        except Exception as e:
            logger.warning(f"S3StorageService delete_prefix error for '{prefix}': {e}")
            return 0

    async def exists(self, path: str) -> bool:
        try:
            self.client.head_object(Bucket=self.bucket, Key=path)
            return True
        except ClientError:
            return False

    def get_url(self, path: str, filename: Optional[str] = None) -> str:
        if settings.storage_cdn_url:
            return f"{settings.storage_cdn_url}/{path}"
        params = {"Bucket": self.bucket, "Key": path}
        if filename:
            import re
            from urllib.parse import quote

            safe_ascii_name = (
                re.sub(r'[\r\n",;/\\]', "_", filename).encode("ascii", "ignore").decode("ascii").strip() or "download"
            )
            encoded_name = quote(filename, safe="")
            params["ResponseContentDisposition"] = (
                f"attachment; filename=\"{safe_ascii_name}\"; filename*=UTF-8''{encoded_name}"
            )
        return self.client.generate_presigned_url(
            "get_object",
            Params=params,
            ExpiresIn=3600,
        )

    def generate_presigned_upload_url(
        self, path: str, content_type: str = "application/octet-stream", expires_in: int = 3600
    ) -> dict:
        if not boto3 or not self.client:
            raise NotImplementedError("AWS S3 client is not configured")
        url = self.client.generate_presigned_url(
            ClientMethod="put_object",
            Params={"Bucket": self.bucket, "Key": path, "ContentType": content_type},
            ExpiresIn=expires_in,
        )
        return {
            "upload_url": url,
            "storage_path": path,
            "method": "PUT",
            "headers": {"Content-Type": content_type},
            "expires_in": expires_in,
        }

    async def health_check(self) -> bool:
        """Verify AWS S3 bucket is accessible."""
        try:
            if not boto3 or not self.client or not self.bucket:
                return False
            import asyncio

            await asyncio.to_thread(self.client.head_bucket, Bucket=self.bucket)
            return True
        except Exception:
            return False


class MongoBackedStorageService(StorageProvider):
    """
    Hybrid StorageProvider decorator: mirrors every upload/delete synchronously or asynchronously
    into MongoDB (`tool_files` + GridFS `tool_files_fs`) and falls back to MongoDB GridFS if a
    file is missing from primary local/S3 storage.
    """

    def __init__(self, inner: StorageProvider):
        self._inner = inner

    def __getattr__(self, name: str):
        return getattr(self._inner, name)

    async def upload(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        stored_path = await self._inner.upload(file_bytes, path, content_type)
        if getattr(settings, "mongodb_url", ""):
            try:
                from app.services.tool_file_mongo import ToolFileRepository

                await ToolFileRepository.save_tool_file(
                    storage_path=stored_path,
                    file_bytes=file_bytes,
                    mime_type=content_type,
                    source="storage",
                )
            except Exception as exc:
                logger.warning(f"MongoBackedStorageService async upload mirror failed for '{path}': {exc}")
        return stored_path

    def upload_sync(self, file_bytes: bytes, path: str, content_type: str = "application/octet-stream") -> str:
        stored_path = self._inner.upload_sync(file_bytes, path, content_type)
        if getattr(settings, "mongodb_url", ""):
            try:
                from app.services.tool_file_mongo import ToolFileRepository

                ToolFileRepository.save_tool_file_sync(
                    storage_path=stored_path,
                    file_bytes=file_bytes,
                    mime_type=content_type,
                    source="storage_sync",
                )
            except Exception as exc:
                logger.warning(f"MongoBackedStorageService sync upload mirror failed for '{path}': {exc}")
        return stored_path

    async def download(self, path: str) -> bytes:
        try:
            return await self._inner.download(path)
        except FileNotFoundError:
            if getattr(settings, "mongodb_url", ""):
                from app.services.tool_file_mongo import ToolFileRepository

                mongo_bytes = await ToolFileRepository.get_file_bytes_by_path(path)
                if mongo_bytes is not None:
                    return mongo_bytes
            raise

    def download_sync(self, path: str) -> bytes:
        try:
            return self._inner.download_sync(path)
        except FileNotFoundError:
            if getattr(settings, "mongodb_url", ""):
                from app.services.tool_file_mongo import ToolFileRepository

                mongo_bytes = ToolFileRepository.get_file_bytes_by_path_sync(path)
                if mongo_bytes is not None:
                    return mongo_bytes
            raise

    async def delete(self, path: str) -> bool:
        inner_deleted = await self._inner.delete(path)
        mongo_deleted = False
        if getattr(settings, "mongodb_url", ""):
            try:
                from app.services.tool_file_mongo import ToolFileRepository

                mongo_deleted = await ToolFileRepository.delete_by_path(path)
            except Exception as exc:
                logger.warning(f"MongoBackedStorageService delete mirror failed for '{path}': {exc}")
        return bool(inner_deleted or mongo_deleted)

    async def delete_prefix(self, prefix: str) -> int:
        inner_count = await self._inner.delete_prefix(prefix)
        mongo_count = 0
        if getattr(settings, "mongodb_url", ""):
            try:
                from app.services.tool_file_mongo import ToolFileRepository

                mongo_count = await ToolFileRepository.delete_by_prefix(prefix)
            except Exception as exc:
                logger.warning(f"MongoBackedStorageService delete_prefix mirror failed for '{prefix}': {exc}")
        return max(inner_count, mongo_count)

    async def exists(self, path: str) -> bool:
        if await self._inner.exists(path):
            return True
        if getattr(settings, "mongodb_url", ""):
            from app.services.tool_file_mongo import ToolFileRepository

            return await ToolFileRepository.exists_by_path(path)
        return False

    def get_url(self, path: str, filename: Optional[str] = None) -> str:
        return self._inner.get_url(path, filename=filename)

    def generate_presigned_upload_url(
        self, path: str, content_type: str = "application/octet-stream", expires_in: int = 3600
    ) -> dict:
        return self._inner.generate_presigned_upload_url(path, content_type=content_type, expires_in=expires_in)

    async def health_check(self) -> bool:
        return await self._inner.health_check()


def get_storage_service() -> StorageProvider:
    """Factory: returns configured storage provider backed by MongoDB GridFS mirroring."""
    provider = settings.storage_provider.lower()
    inner: StorageProvider = (
        S3StorageService() if provider == "s3" else LocalStorageService(settings.storage_local_path)
    )
    return MongoBackedStorageService(inner)


# Singleton storage instance
storage = get_storage_service()


def generate_storage_path(user_id: str, filename: str, subfolder: str = "uploads") -> str:
    """Generate a unique storage path for a file."""
    ext = Path(filename).suffix.lower()
    unique_name = f"{uuid.uuid4().hex}{ext}"
    return f"{subfolder}/{user_id}/{unique_name}"


def check_storage_capacity(incoming_bytes: int = 0, min_free_bytes: Optional[int] = None) -> bool:
    """
    Check if the local storage target or server filesystem has sufficient disk headroom.
    - If storage provider is local (or during local temp file handling), verifies that
      free_bytes - incoming_bytes >= min_free_bytes (default settings.min_disk_free_bytes).
    - If disk headroom is insufficient, raises HTTPException(507, ...).
    - Returns True if storage capacity is healthy.
    """
    threshold = min_free_bytes if min_free_bytes is not None else getattr(settings, "min_disk_free_bytes", 524288000)
    check_dir = getattr(settings, "storage_local_path", "./uploads")
    try:
        os.makedirs(check_dir, exist_ok=True)
        usage = shutil.disk_usage(check_dir)
        free_after_upload = usage.free - max(0, incoming_bytes)
        if free_after_upload < threshold:
            raise HTTPException(
                status_code=507,
                detail=f"Insufficient storage on server: only {usage.free // (1024 * 1024)}MB free disk space remaining. Upload rejected to prevent disk exhaustion.",
            )
        return True
    except HTTPException:
        raise
    except Exception:
        # If filesystem check is unavailable/unsupported, allow through safely
        return True
