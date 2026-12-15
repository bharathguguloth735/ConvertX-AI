"""
ConvertXAI — Social Media Download Model
"""

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class DownloadStatus(str, Enum):
    PENDING = "PENDING"
    ANALYZING = "ANALYZING"
    AVAILABLE = "AVAILABLE"
    DOWNLOADING = "DOWNLOADING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    UNAVAILABLE = "UNAVAILABLE"


class SocialMediaDownload(Base):
    __tablename__ = "social_media_downloads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    platform: Mapped[str] = mapped_column(String(50), nullable=False, default="instagram")
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    media_type: Mapped[str] = mapped_column(String(50), nullable=False, default="video")
    status: Mapped[str] = mapped_column(String(50), nullable=False, default=DownloadStatus.PENDING.value)
    file_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, default=0)
    filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    storage_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    title: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    author: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
