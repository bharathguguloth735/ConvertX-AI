"""
ConvertXAI — Multi-Tenant Organization & Team Workspace Models
Provides enterprise team workspaces, seat licensing, role-based access control (RBAC),
and shared document collaboration boundaries.
"""

from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.core import User


class OrganizationRole(str, Enum):
    OWNER = "owner"
    ADMIN = "admin"
    MEMBER = "member"
    VIEWER = "viewer"


class Organization(Base):
    __tablename__ = "organizations"
    __table_args__ = (
        Index("ix_orgs_owner_id", "owner_id"),
        Index("ix_orgs_slug", "slug", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    plan: Mapped[str] = mapped_column(String(50), default="business", nullable=False)
    max_seats: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    brand_watermark_text: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    brand_watermark_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    storage_quota_bytes: Mapped[int] = mapped_column(Integer, default=26843545600, nullable=False)  # 25 GB default
    storage_used_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", foreign_keys=[owner_id], lazy="selectin")
    members: Mapped[list["OrganizationMember"]] = relationship(
        "OrganizationMember", back_populates="organization", cascade="all, delete-orphan", lazy="selectin"
    )
    invites: Mapped[list["OrganizationInvite"]] = relationship(
        "OrganizationInvite", back_populates="organization", cascade="all, delete-orphan", lazy="noload"
    )


class OrganizationMember(Base):
    __tablename__ = "organization_members"
    __table_args__ = (
        Index("ix_org_members_org_user", "organization_id", "user_id", unique=True),
        Index("ix_org_members_user_id", "user_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    organization_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default=OrganizationRole.MEMBER.value, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="active", nullable=False)  # active, invited, suspended
    joined_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )

    # Relationships
    organization: Mapped["Organization"] = relationship("Organization", back_populates="members", lazy="joined")
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id], lazy="selectin")


class OrganizationInvite(Base):
    __tablename__ = "organization_invites"
    __table_args__ = (
        Index("ix_org_invites_org_email", "organization_id", "email"),
        Index("ix_org_invites_token", "invite_token", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    organization_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default=OrganizationRole.MEMBER.value, nullable=False)
    invite_token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    invited_by_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="pending", nullable=False)  # pending, accepted, revoked
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None)
    )

    # Relationships
    organization: Mapped["Organization"] = relationship("Organization", back_populates="invites", lazy="joined")
