"""
ConvertXAI — Multi-Tenant Team Workspaces API Router
Enterprise organization management, seat licensing enforcement,
role-based permissions, and shared team workspace collaboration.
"""

import hashlib
import hmac
import logging
import re
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import AuditLog, File, Organization, OrganizationInvite, OrganizationMember, OrganizationRole, User
from app.security.auth import decode_token
from app.security.dependencies import get_current_user

logger = logging.getLogger("convertxai.workspaces")

router = APIRouter(prefix="/api/workspaces", tags=["Team Workspaces"])

# Maximum seats per plan
PLAN_MAX_SEATS = {
    "free": 1,
    "student": 1,
    "pro": 5,
    "business": 20,
    "enterprise": 100,
}


def _generate_invite_token(org_id: str, email: str) -> str:
    salt = uuid.uuid4().hex
    raw = f"{org_id}:{email.lower()}:{salt}".encode()
    return hmac.new(settings.app_secret_key.encode("utf-8"), raw, hashlib.sha256).hexdigest()


class CreateWorkspaceRequest(BaseModel):
    name: str
    slug: Optional[str] = None
    brand_watermark_text: Optional[str] = None


class UpdateWorkspaceRequest(BaseModel):
    name: Optional[str] = None
    slug: Optional[str] = None
    brand_watermark_text: Optional[str] = None
    brand_watermark_enabled: Optional[bool] = None


class InviteMemberRequest(BaseModel):
    email: EmailStr
    role: str = "member"


class UpdateMemberRoleRequest(BaseModel):
    role: str


class AcceptInviteRequest(BaseModel):
    invite_token: str


class ShareFileRequest(BaseModel):
    file_id: str


async def _get_user_membership(
    workspace_id: str, user_id: str, db: AsyncSession
) -> tuple[Organization, OrganizationMember]:
    """Helper to verify and retrieve organization and user's membership."""
    org_res = await db.execute(select(Organization).where(Organization.id == workspace_id))
    org = org_res.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Workspace not found")

    member_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == workspace_id,
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == "active",
        )
    )
    member = member_res.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=403, detail="Access denied: You are not a member of this workspace")

    return org, member


@router.get("")
@router.get("/")
async def list_user_workspaces(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all team workspaces where the current user is an active member or owner."""
    members_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.status == "active",
        )
    )
    memberships = members_res.scalars().all()

    workspaces = []
    for m in memberships:
        org = m.organization
        if not org:
            continue

        # Count active members and pending invites
        active_count_res = await db.execute(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.organization_id == org.id,
                OrganizationMember.status == "active",
            )
        )
        active_members_count = active_count_res.scalar() or 0

        pending_count_res = await db.execute(
            select(func.count(OrganizationInvite.id)).where(
                OrganizationInvite.organization_id == org.id,
                OrganizationInvite.status == "pending",
            )
        )
        pending_invites_count = pending_count_res.scalar() or 0

        workspaces.append(
            {
                "id": org.id,
                "name": org.name,
                "slug": org.slug,
                "role": m.role,
                "plan": org.plan,
                "max_seats": org.max_seats,
                "used_seats": active_members_count,
                "pending_invites": pending_invites_count,
                "brand_watermark_enabled": org.brand_watermark_enabled,
                "brand_watermark_text": org.brand_watermark_text,
                "storage_quota_bytes": org.storage_quota_bytes,
                "storage_used_bytes": org.storage_used_bytes,
                "is_owner": org.owner_id == current_user.id,
                "created_at": org.created_at.isoformat() if org.created_at else None,
            }
        )

    return {"workspaces": workspaces, "total": len(workspaces)}


@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_workspace(
    data: CreateWorkspaceRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new team workspace with seat allocation based on user's active tier."""
    name = data.name.strip()
    if not name or len(name) < 2:
        raise HTTPException(status_code=400, detail="Workspace name must be at least 2 characters")

    # Generate clean unique slug
    raw_slug = data.slug.strip().lower() if data.slug else name.lower()
    clean_slug = re.sub(r"[^a-z0-9]+", "-", raw_slug).strip("-")
    if not clean_slug:
        clean_slug = f"team-{uuid.uuid4().hex[:6]}"

    # Check slug collision
    slug_check = await db.execute(select(Organization).where(Organization.slug == clean_slug))
    if slug_check.scalar_one_or_none():
        clean_slug = f"{clean_slug}-{uuid.uuid4().hex[:4]}"

    user_plan = (current_user.plan or "free").lower()
    allocated_seats = PLAN_MAX_SEATS.get(user_plan, 1)

    org = Organization(
        id=str(uuid.uuid4()),
        name=name,
        slug=clean_slug,
        owner_id=current_user.id,
        plan=user_plan,
        max_seats=allocated_seats,
        brand_watermark_text=data.brand_watermark_text,
        brand_watermark_enabled=bool(data.brand_watermark_text),
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(org)

    # Automatically add creator as OWNER
    member = OrganizationMember(
        id=str(uuid.uuid4()),
        organization_id=org.id,
        user_id=current_user.id,
        role=OrganizationRole.OWNER.value,
        status="active",
        joined_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(member)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            action="WORKSPACE_CREATED",
            details=f"Created workspace '{name}' ({clean_slug}) with {allocated_seats} seats",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )

    await db.commit()
    await db.refresh(org)

    return {
        "success": True,
        "message": f"Workspace '{name}' created successfully.",
        "workspace": {
            "id": org.id,
            "name": org.name,
            "slug": org.slug,
            "role": OrganizationRole.OWNER.value,
            "plan": org.plan,
            "max_seats": org.max_seats,
            "used_seats": 1,
            "brand_watermark_text": org.brand_watermark_text,
            "brand_watermark_enabled": org.brand_watermark_enabled,
        },
    }


def _build_invite_urls(token: str) -> tuple[str, str]:
    base_url = (settings.frontend_url or "http://localhost:5175").rstrip("/")
    accept_url = f"{base_url}/workspace/invite?token={token}&action=accept"
    decline_url = f"{base_url}/workspace/invite?token={token}&action=decline"
    return accept_url, decline_url


async def _dispatch_invite_email_and_notification(
    *,
    db: AsyncSession,
    org: Organization,
    inviter: User,
    target_email: str,
    role: str,
    token: str,
    existing_user: Optional[User] = None,
) -> tuple[bool, Optional[str], str, str]:
    """Send Gmail SMTP invitation (with Accept/Not Interested links) and push in-app notification if registered."""
    accept_url, decline_url = _build_invite_urls(token)
    inviter_name = inviter.full_name or inviter.username or inviter.email

    email_sent = False
    email_error: Optional[str] = None
    try:
        from app.services.email.email_service import (
            SAFE_EMAIL_FAILURE_MESSAGE,
            email_service,
            sanitize_public_email_error,
        )

        email_res = await email_service.send_workspace_invitation(
            to_email=target_email,
            workspace_name=org.name,
            inviter_name=inviter_name,
            role=role,
            invite_token=token,
            accept_url=accept_url,
            decline_url=decline_url,
        )
        email_sent = bool(email_res.get("success"))
        if not email_sent:
            email_error = sanitize_public_email_error(str(email_res.get("error") or SAFE_EMAIL_FAILURE_MESSAGE))
    except Exception as exc:
        from app.services.email.email_service import SAFE_EMAIL_FAILURE_MESSAGE

        logger.warning("Could not dispatch workspace invitation email: %s", exc)
        email_error = SAFE_EMAIL_FAILURE_MESSAGE

    if existing_user is None:
        existing_user = (
            await db.execute(select(User).where(func.lower(User.email) == target_email.lower()))
        ).scalar_one_or_none()

    if existing_user:
        try:
            from app.services.notification_service import create_and_push_notification

            await create_and_push_notification(
                user_id=str(existing_user.id),
                title=f"Workspace Invitation: {org.name}",
                message=f"{inviter_name} invited you to join {org.name} as {role}. Click to accept or decline.",
                severity="info",
                event_type="workspace.invite.received",
                action_url=f"/workspace/invite?token={token}",
            )
        except Exception as exc:
            logger.debug("In-app invite notification notice: %s", exc)

    return email_sent, email_error, accept_url, decline_url


@router.get("/invites/preview")
async def preview_workspace_invite(
    token: str = Query(..., min_length=6),
    db: AsyncSession = Depends(get_db),
):
    """Return workspace invitation metadata for Accept / Not Interested preview page."""
    clean_token = token.strip()
    inv_res = await db.execute(select(OrganizationInvite).where(OrganizationInvite.invite_token == clean_token))
    invite = inv_res.scalar_one_or_none()
    if not invite:
        raise HTTPException(status_code=404, detail="Invitation link is invalid or was removed.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if invite.status == "pending" and invite.expires_at < now:
        invite.status = "expired"
        db.add(invite)
        await db.commit()

    org = invite.organization
    inviter_name = "Workspace Admin"
    if invite.invited_by_id:
        inviter = await db.scalar(select(User).where(User.id == invite.invited_by_id))
        if inviter:
            inviter_name = inviter.full_name or inviter.username or inviter.email

    return {
        "id": invite.id,
        "workspace_id": invite.organization_id,
        "workspace_name": org.name if org else "Team Workspace",
        "workspace_slug": org.slug if org else None,
        "invited_email": invite.email,
        "role": invite.role,
        "inviter_name": inviter_name,
        "status": invite.status,
        "expires_at": invite.expires_at.isoformat() if invite.expires_at else None,
        "created_at": invite.created_at.isoformat() if invite.created_at else None,
    }


@router.get("/invites/mine")
async def list_my_pending_invites(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List pending workspace invitations addressed to the currently authenticated user's email."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    res = await db.execute(
        select(OrganizationInvite)
        .where(
            func.lower(OrganizationInvite.email) == func.lower(current_user.email),
            OrganizationInvite.status == "pending",
        )
        .order_by(OrganizationInvite.created_at.desc())
    )
    invites = res.scalars().all()
    items = []
    dirty = False
    for inv in invites:
        if inv.expires_at < now:
            inv.status = "expired"
            db.add(inv)
            dirty = True
            continue
        inviter_name = "Workspace Admin"
        if inv.invited_by_id:
            inviter = await db.scalar(select(User).where(User.id == inv.invited_by_id))
            if inviter:
                inviter_name = inviter.full_name or inviter.username or inviter.email
        items.append(
            {
                "id": inv.id,
                "invite_token": inv.invite_token,
                "workspace_id": inv.organization_id,
                "workspace_name": inv.organization.name if inv.organization else "Team Workspace",
                "workspace_slug": inv.organization.slug if inv.organization else None,
                "invited_email": inv.email,
                "role": inv.role,
                "inviter_name": inviter_name,
                "status": inv.status,
                "expires_at": inv.expires_at.isoformat() if inv.expires_at else None,
                "created_at": inv.created_at.isoformat() if inv.created_at else None,
            }
        )
    if dirty:
        await db.commit()
    return {"items": items, "total": len(items)}


@router.get("/{workspace_id}")
async def get_workspace_details(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve full details, member roster, role permissions, and seat metrics."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)

    # Fetch members
    members_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == workspace_id,
            OrganizationMember.status == "active",
        )
    )
    members_list = members_res.scalars().all()

    # Fetch pending invites
    invites_res = await db.execute(
        select(OrganizationInvite).where(
            OrganizationInvite.organization_id == workspace_id,
            OrganizationInvite.status == "pending",
        )
    )
    invites_list = invites_res.scalars().all()

    formatted_members = []
    for m in members_list:
        u = m.user
        formatted_members.append(
            {
                "id": m.id,
                "user_id": m.user_id,
                "email": u.email if u else "Unknown",
                "name": u.full_name or u.username if u else "Team Member",
                "avatar_url": u.avatar_url if u else None,
                "role": m.role,
                "status": m.status,
                "joined_at": m.joined_at.isoformat() if m.joined_at else None,
                "is_self": m.user_id == current_user.id,
            }
        )

    can_manage_invites = current_membership.role in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]
    formatted_invites = []
    for inv in invites_list:
        accept_url, _ = _build_invite_urls(inv.invite_token)
        formatted_invites.append(
            {
                "id": inv.id,
                "email": inv.email,
                "role": inv.role,
                "status": inv.status,
                "expires_at": inv.expires_at.isoformat(),
                "created_at": inv.created_at.isoformat(),
                **({"accept_url": accept_url, "token": inv.invite_token} if can_manage_invites else {}),
            }
        )

    return {
        "workspace": {
            "id": org.id,
            "name": org.name,
            "slug": org.slug,
            "plan": org.plan,
            "max_seats": org.max_seats,
            "used_seats": len(members_list),
            "pending_invites_count": len(invites_list),
            "available_seats": max(0, org.max_seats - len(members_list) - len(invites_list)),
            "brand_watermark_text": org.brand_watermark_text,
            "brand_watermark_enabled": org.brand_watermark_enabled,
            "current_user_role": current_membership.role,
            "is_owner": org.owner_id == current_user.id,
            "can_manage": current_membership.role in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value],
        },
        "members": formatted_members,
        "invites": formatted_invites,
    }


@router.patch("/{workspace_id}")
async def update_workspace_settings(
    workspace_id: str,
    data: UpdateWorkspaceRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update workspace name, brand watermark, or slug (Owner and Admin only)."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can modify settings")

    if data.name is not None:
        clean_name = data.name.strip()
        if len(clean_name) >= 2:
            org.name = clean_name

    if data.slug is not None:
        clean_slug = re.sub(r"[^a-z0-9]+", "-", data.slug.strip().lower()).strip("-")
        if clean_slug and clean_slug != org.slug:
            collision = await db.execute(select(Organization).where(Organization.slug == clean_slug))
            if collision.scalar_one_or_none():
                raise HTTPException(status_code=400, detail=f"Slug '{clean_slug}' is already taken")
            org.slug = clean_slug

    if data.brand_watermark_text is not None:
        org.brand_watermark_text = data.brand_watermark_text.strip() or None

    if data.brand_watermark_enabled is not None:
        org.brand_watermark_enabled = data.brand_watermark_enabled

    org.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(org)
    await db.commit()
    await db.refresh(org)

    return {
        "success": True,
        "message": "Workspace settings updated successfully",
        "workspace": {
            "id": org.id,
            "name": org.name,
            "slug": org.slug,
            "brand_watermark_text": org.brand_watermark_text,
            "brand_watermark_enabled": org.brand_watermark_enabled,
        },
    }


@router.post("/{workspace_id}/invites")
async def invite_workspace_member(
    workspace_id: str,
    data: InviteMemberRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Invite team member with role-based permissions and strict seat quota verification."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can send invitations")

    target_role = data.role.lower()
    if target_role not in [r.value for r in OrganizationRole if r != OrganizationRole.OWNER]:
        raise HTTPException(
            status_code=400, detail=f"Invalid role '{data.role}'. Choose 'admin', 'member', or 'viewer'"
        )

    # Count current seats: active members + pending invites
    active_count_res = await db.execute(
        select(func.count(OrganizationMember.id)).where(
            OrganizationMember.organization_id == workspace_id,
            OrganizationMember.status == "active",
        )
    )
    active_members = active_count_res.scalar() or 0

    pending_count_res = await db.execute(
        select(func.count(OrganizationInvite.id)).where(
            OrganizationInvite.organization_id == workspace_id,
            OrganizationInvite.status == "pending",
        )
    )
    pending_invites = pending_count_res.scalar() or 0

    if active_members + pending_invites >= org.max_seats:
        raise HTTPException(
            status_code=400,
            detail=f"Workspace has reached its maximum seat capacity ({org.max_seats} seats). Upgrade your subscription plan to add more team members.",
        )

    target_email = data.email.strip().lower()

    # Check if target is already an active member
    is_already_active = False
    existing_user_res = await db.execute(select(User).where(User.email == target_email))
    existing_user = existing_user_res.scalar_one_or_none()
    if existing_user:
        is_member = await db.execute(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == workspace_id,
                OrganizationMember.user_id == existing_user.id,
                OrganizationMember.status == "active",
            )
        )
        if is_member.scalar_one_or_none():
            is_already_active = True

    # Invalidate old pending invites for this email
    old_invites = await db.execute(
        select(OrganizationInvite).where(
            OrganizationInvite.organization_id == workspace_id,
            OrganizationInvite.email == target_email,
            OrganizationInvite.status == "pending",
        )
    )
    for old in old_invites.scalars().all():
        old.status = "revoked"
        db.add(old)

    token = _generate_invite_token(workspace_id, target_email)
    expires = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=7)

    invite = OrganizationInvite(
        id=str(uuid.uuid4()),
        organization_id=workspace_id,
        email=target_email,
        role=target_role,
        invite_token=token,
        invited_by_id=current_user.id,
        expires_at=expires,
        status="pending",
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(invite)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            action="WORKSPACE_MEMBER_INVITED",
            details=f"Invited {target_email} as {target_role} to {org.name}",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )

    await db.commit()
    await db.refresh(invite)

    email_sent, email_error, accept_url, decline_url = await _dispatch_invite_email_and_notification(
        db=db,
        org=org,
        inviter=current_user,
        target_email=target_email,
        role=target_role,
        token=token,
        existing_user=existing_user,
    )

    if email_sent:
        success_msg = (
            f"Email sent successfully! Invitation and access link sent to {target_email}"
            if is_already_active
            else f"Email sent successfully to {target_email}"
        )
    else:
        success_msg = f"Invitation saved for {target_email}, but email sending failed. We regret the inconvenience."

    return {
        "success": True,
        "email_sent": email_sent,
        "email_error": email_error,
        "message": success_msg,
        "accept_url": accept_url,
        "decline_url": decline_url,
        "invite": {
            "id": invite.id,
            "email": invite.email,
            "role": invite.role,
            "token": invite.invite_token,
            "expires_at": invite.expires_at.isoformat(),
        },
    }


@router.post("/{workspace_id}/invites/{invite_id}/resend")
async def resend_workspace_invite(
    workspace_id: str,
    invite_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Resend a pending workspace invitation via Gmail SMTP and in-app notification."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can resend invitations")

    invite = (
        await db.execute(
            select(OrganizationInvite).where(
                OrganizationInvite.id == invite_id,
                OrganizationInvite.organization_id == workspace_id,
                OrganizationInvite.status == "pending",
            )
        )
    ).scalar_one_or_none()
    if not invite:
        raise HTTPException(status_code=404, detail="Pending invitation not found")

    invite.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=7)
    db.add(invite)
    await db.commit()

    email_sent, email_error, accept_url, decline_url = await _dispatch_invite_email_and_notification(
        db=db,
        org=org,
        inviter=current_user,
        target_email=invite.email,
        role=invite.role,
        token=invite.invite_token,
    )

    return {
        "success": True,
        "email_sent": email_sent,
        "email_error": email_error,
        "accept_url": accept_url,
        "decline_url": decline_url,
        "message": (
            f"Email sent successfully to {invite.email}"
            if email_sent
            else "Email sending failed. We regret the inconvenience."
        ),
    }


@router.delete("/{workspace_id}/invites/{invite_id}")
async def cancel_workspace_invite(
    workspace_id: str,
    invite_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Cancel/revoke a pending workspace invitation and free its reserved seat."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can cancel invitations")

    invite = (
        await db.execute(
            select(OrganizationInvite).where(
                OrganizationInvite.id == invite_id,
                OrganizationInvite.organization_id == workspace_id,
                OrganizationInvite.status == "pending",
            )
        )
    ).scalar_one_or_none()
    if not invite:
        raise HTTPException(status_code=404, detail="Pending invitation not found")

    invite.status = "revoked"
    db.add(invite)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            action="WORKSPACE_INVITE_REVOKED",
            details=f"Revoked invitation for {invite.email} in {org.name}",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )
    await db.commit()
    return {"success": True, "message": f"Invitation to {invite.email} cancelled."}


@router.post("/invites/accept")
async def accept_workspace_invite(
    data: AcceptInviteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Accept invitation and activate membership inside team workspace."""
    token = data.invite_token.strip()
    inv_res = await db.execute(
        select(OrganizationInvite).where(
            OrganizationInvite.invite_token == token,
            OrganizationInvite.status == "pending",
        )
    )
    invite = inv_res.scalar_one_or_none()
    if not invite:
        raise HTTPException(status_code=404, detail="Invalid or expired invitation token")

    if invite.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        invite.status = "expired"
        db.add(invite)
        await db.commit()
        raise HTTPException(status_code=400, detail="This invitation has expired")

    org = invite.organization
    if not org:
        raise HTTPException(status_code=404, detail="Target workspace not found")

    # Check seat quota once more
    active_count_res = await db.execute(
        select(func.count(OrganizationMember.id)).where(
            OrganizationMember.organization_id == org.id,
            OrganizationMember.status == "active",
        )
    )
    active_count = active_count_res.scalar() or 0
    if active_count >= org.max_seats:
        raise HTTPException(status_code=400, detail="Workspace seat limit reached")

    # Check if user is already a member
    existing_mem_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org.id,
            OrganizationMember.user_id == current_user.id,
        )
    )
    existing_mem = existing_mem_res.scalar_one_or_none()
    if existing_mem:
        existing_mem.status = "active"
        existing_mem.role = invite.role
        db.add(existing_mem)
    else:
        new_member = OrganizationMember(
            id=str(uuid.uuid4()),
            organization_id=org.id,
            user_id=current_user.id,
            role=invite.role,
            status="active",
            joined_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(new_member)

    invite.status = "accepted"
    db.add(invite)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            action="WORKSPACE_INVITE_ACCEPTED",
            details=f"Joined workspace {org.name} as {invite.role}",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )

    await db.commit()

    if invite.invited_by_id and str(invite.invited_by_id) != str(current_user.id):
        try:
            from app.services.notification_service import create_and_push_notification

            await create_and_push_notification(
                user_id=str(invite.invited_by_id),
                title="Invitation Accepted",
                message=f"{current_user.full_name or current_user.email} joined {org.name} as {invite.role}.",
                severity="success",
                event_type="workspace.invite.accepted",
                action_url="/dashboard/workspace",
            )
        except Exception:
            pass

    return {
        "success": True,
        "message": f"Successfully joined workspace '{org.name}' as {invite.role}!",
        "workspace_id": org.id,
        "workspace_name": org.name,
        "role": invite.role,
    }


@router.post("/invites/decline")
async def decline_workspace_invite(
    data: AcceptInviteRequest,
    db: AsyncSession = Depends(get_db),
):
    """Decline / mark a workspace invitation as Not Interested using the invitation token."""
    token = data.invite_token.strip()
    inv_res = await db.execute(select(OrganizationInvite).where(OrganizationInvite.invite_token == token))
    invite = inv_res.scalar_one_or_none()
    if not invite:
        raise HTTPException(status_code=404, detail="Invalid or unknown invitation token")

    org = invite.organization
    org_name = org.name if org else "Team Workspace"

    if invite.status == "declined":
        return {
            "success": True,
            "status": "declined",
            "workspace_name": org_name,
            "message": f"You already declined the invitation to '{org_name}'.",
        }
    if invite.status != "pending":
        raise HTTPException(status_code=400, detail=f"Invitation is already {invite.status}")

    invite.status = "declined"
    db.add(invite)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=None,
            action="WORKSPACE_INVITE_DECLINED",
            details=f"{invite.email} marked invitation to {org_name} as Not Interested",
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
    )
    await db.commit()

    if invite.invited_by_id:
        try:
            from app.services.notification_service import create_and_push_notification

            await create_and_push_notification(
                user_id=str(invite.invited_by_id),
                title="Invitation Declined",
                message=f"{invite.email} selected Not Interested for workspace '{org_name}'. Seat released.",
                severity="info",
                event_type="workspace.invite.declined",
                action_url="/dashboard/workspace",
            )
        except Exception:
            pass

    return {
        "success": True,
        "status": "declined",
        "workspace_name": org_name,
        "message": f"Marked invitation to '{org_name}' as Not Interested.",
    }


@router.patch("/{workspace_id}/members/{member_id}")
async def update_member_role(
    workspace_id: str,
    member_id: str,
    data: UpdateMemberRoleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update role of an active workspace member (Owner/Admin only)."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can change member roles")

    target_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == workspace_id,
        )
    )
    target_member = target_res.scalar_one_or_none()
    if not target_member:
        raise HTTPException(status_code=404, detail="Workspace member not found")

    if target_member.role == OrganizationRole.OWNER.value:
        raise HTTPException(status_code=400, detail="Cannot alter role of workspace owner")

    new_role = data.role.lower()
    if new_role not in [OrganizationRole.ADMIN.value, OrganizationRole.MEMBER.value, OrganizationRole.VIEWER.value]:
        raise HTTPException(status_code=400, detail=f"Invalid role '{data.role}'")

    target_member.role = new_role
    db.add(target_member)
    await db.commit()

    return {
        "success": True,
        "message": f"Updated member role to {new_role}",
        "member_id": member_id,
        "role": new_role,
    }


@router.delete("/{workspace_id}/members/{member_id}")
async def remove_member(
    workspace_id: str,
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove member from workspace, freeing up license seat (Owner/Admin only)."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role not in [OrganizationRole.OWNER.value, OrganizationRole.ADMIN.value]:
        raise HTTPException(status_code=403, detail="Only workspace Owners or Admins can remove members")

    target_res = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == workspace_id,
        )
    )
    target_member = target_res.scalar_one_or_none()
    if not target_member:
        raise HTTPException(status_code=404, detail="Workspace member not found")

    if target_member.role == OrganizationRole.OWNER.value:
        raise HTTPException(status_code=400, detail="Cannot remove the owner of a workspace")

    await db.delete(target_member)
    await db.commit()

    return {
        "success": True,
        "message": "Member removed successfully. Seat has been reclaimed.",
    }


@router.get("/{workspace_id}/files")
async def list_workspace_files(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve shared files in this workspace available to all team members."""
    org, _ = await _get_user_membership(workspace_id, current_user.id, db)

    files_res = await db.execute(
        select(File).where(File.organization_id == workspace_id).order_by(File.created_at.desc())
    )
    files = files_res.scalars().all()

    items = []
    for f in files:
        items.append(
            {
                "id": f.id,
                "filename": f.original_filename,
                "file_size": f.file_size,
                "mime_type": f.mime_type,
                "category": f.category,
                "tool_type": f.tool_type,
                "created_at": f.created_at.isoformat() if f.created_at else None,
            }
        )

    return {"files": items, "total": len(items), "workspace_name": org.name}


@router.post("/{workspace_id}/files/share")
async def share_file_to_workspace(
    workspace_id: str,
    data: ShareFileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Share an existing personal file into the team workspace vault."""
    org, current_membership = await _get_user_membership(workspace_id, current_user.id, db)
    if current_membership.role == OrganizationRole.VIEWER.value:
        raise HTTPException(status_code=403, detail="Viewers cannot share or upload files to workspace")

    file_res = await db.execute(select(File).where(File.id == data.file_id, File.user_id == current_user.id))
    file_obj = file_res.scalar_one_or_none()
    if not file_obj:
        raise HTTPException(status_code=404, detail="File not found or access denied")

    file_obj.organization_id = workspace_id
    db.add(file_obj)
    await db.commit()

    return {
        "success": True,
        "message": f"File '{file_obj.original_filename}' shared with workspace '{org.name}'",
        "file_id": file_obj.id,
        "workspace_id": org.id,
    }


# ─── Real-Time Workspace Collaboration & Presence Engine ───────────────────────


class WorkspaceCommentRequest(BaseModel):
    file_id: Optional[str] = None
    content: str
    target_name: Optional[str] = None


class WorkspaceActivityRequest(BaseModel):
    action: str
    description: str


class WorkspacePresenceManager:
    """
    In-memory collaboration hub managing live member presence,
    document comments, active activity streams, and WebSocket broadcasts.
    """

    def __init__(self):
        self.rooms: dict[str, dict[WebSocket, dict]] = defaultdict(dict)
        self.comments: dict[str, list[dict]] = defaultdict(list)
        self.activities: dict[str, list[dict]] = defaultdict(list)

    async def connect(self, workspace_id: str, websocket: WebSocket, user_info: dict):
        await websocket.accept()
        self.rooms[workspace_id][websocket] = user_info

        activity = {
            "id": str(uuid.uuid4()),
            "type": "presence_join",
            "user_id": user_info["user_id"],
            "user_name": user_info["name"],
            "description": f"{user_info['name']} joined the collaborative session",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self.activities[workspace_id].insert(0, activity)
        if len(self.activities[workspace_id]) > 50:
            self.activities[workspace_id].pop()

        # Send initial room state to newly connected teammate
        collaborators = list(self.rooms[workspace_id].values())
        await websocket.send_json(
            {
                "type": "init",
                "workspace_id": workspace_id,
                "collaborators": collaborators,
                "recent_activities": self.activities[workspace_id][:15],
                "recent_comments": self.comments[workspace_id][:20],
            }
        )

        # Broadcast arrival to all other active members
        await self.broadcast(
            workspace_id,
            {
                "type": "presence_join",
                "collaborator": user_info,
                "active_count": len(self.rooms[workspace_id]),
            },
            exclude_ws=websocket,
        )

    async def disconnect(self, workspace_id: str, websocket: WebSocket):
        user_info = self.rooms[workspace_id].pop(websocket, None)
        if not self.rooms[workspace_id]:
            self.rooms.pop(workspace_id, None)

        if user_info:
            await self.broadcast(
                workspace_id,
                {
                    "type": "presence_leave",
                    "user_id": user_info["user_id"],
                    "user_name": user_info["name"],
                    "active_count": len(self.rooms.get(workspace_id, {})),
                },
            )

    async def broadcast(self, workspace_id: str, message: dict, exclude_ws: Optional[WebSocket] = None):
        room = self.rooms.get(workspace_id, {})
        dead = []
        for ws in list(room.keys()):
            if ws != exclude_ws:
                try:
                    await ws.send_json(message)
                except Exception:
                    dead.append(ws)
        for d in dead:
            room.pop(d, None)

    async def add_comment(self, workspace_id: str, comment: dict):
        self.comments[workspace_id].insert(0, comment)
        if len(self.comments[workspace_id]) > 100:
            self.comments[workspace_id].pop()
        await self.broadcast(workspace_id, {"type": "comment_added", "comment": comment})

    async def add_activity(self, workspace_id: str, activity: dict):
        self.activities[workspace_id].insert(0, activity)
        if len(self.activities[workspace_id]) > 50:
            self.activities[workspace_id].pop()
        await self.broadcast(workspace_id, {"type": "activity_created", "activity": activity})

    def get_collaborators(self, workspace_id: str) -> list[dict]:
        return list(self.rooms.get(workspace_id, {}).values())

    def get_activities(self, workspace_id: str) -> list[dict]:
        return self.activities.get(workspace_id, [])

    def get_comments(self, workspace_id: str) -> list[dict]:
        return self.comments.get(workspace_id, [])


workspace_presence_manager = WorkspacePresenceManager()


@router.websocket("/{workspace_id}/ws")
async def workspace_collaboration_websocket(
    websocket: WebSocket,
    workspace_id: str,
    token: Optional[str] = Query(None),
    client_name: Optional[str] = Query(None),
):
    """
    Real-time collaboration WebSocket channel for shared team workspaces.
    Transmits live collaborator presence, document annotations, and team activity feeds.
    """
    from app.database import AsyncSessionLocal
    from app.models import User
    from app.security.auth import is_token_blacklisted

    raw_token = token or websocket.cookies.get("access_token")
    if not raw_token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Authentication token required")
        return

    try:
        payload = decode_token(raw_token)
        token_user_id = payload.get("sub")
        jti = payload.get("jti")
        if not token_user_id or payload.get("type") != "access" or (jti and await is_token_blacklisted(jti)):
            await websocket.close(
                code=status.WS_1008_POLICY_VIOLATION, reason="Invalid or revoked authentication token"
            )
            return
    except Exception:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid authentication token")
        return

    async with AsyncSessionLocal() as db:
        user_res = await db.execute(select(User).where(User.id == str(token_user_id)))
        db_user = user_res.scalar_one_or_none()
        if not db_user or not db_user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Account unavailable")
            return
        try:
            _, member = await _get_user_membership(workspace_id, db_user.id, db)
        except HTTPException:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Workspace membership required")
            return

    user_id = db_user.id
    user_name = db_user.full_name or db_user.username or db_user.email or client_name or "Team Member"
    user_email = db_user.email
    role = getattr(member.role, "value", member.role)

    user_info: Dict[str, Any] = {
        "user_id": user_id,
        "name": user_name,
        "email": user_email,
        "role": role,
        "status": "viewing",
        "active_document": None,
        "joined_at": datetime.now(timezone.utc).isoformat(),
    }

    await workspace_presence_manager.connect(workspace_id, websocket, user_info)

    try:
        while True:
            data = await websocket.receive_json()
            action = data.get("action")

            if action == "ping":
                await websocket.send_json({"type": "pong", "timestamp": time.time()})

            elif action == "status_update":
                new_status = str(data.get("status", "working"))[:32]
                active_doc = data.get("active_document")
                user_info["status"] = new_status
                if active_doc is not None:
                    user_info["active_document"] = str(active_doc)[:120]
                await workspace_presence_manager.broadcast(
                    workspace_id,
                    {
                        "type": "presence_status",
                        "user_id": user_id,
                        "status": new_status,
                        "active_document": user_info.get("active_document"),
                    },
                )

            elif action == "focus_document":
                doc_name = str(data.get("document_name") or "Workspace Document")[:120]
                section = str(data.get("section") or "editor")[:64]
                user_info["status"] = "editing"
                user_info["active_document"] = doc_name
                await workspace_presence_manager.broadcast(
                    workspace_id,
                    {
                        "type": "presence_status",
                        "user_id": user_id,
                        "status": "editing",
                        "active_document": doc_name,
                        "section": section,
                    },
                )

            elif action == "comment":
                comment = {
                    "id": str(uuid.uuid4()),
                    "workspace_id": workspace_id,
                    "user_id": user_id,
                    "user_name": user_name,
                    "file_id": data.get("file_id"),
                    "target_name": data.get("target_name") or "Workspace Document",
                    "content": data.get("content", "").strip(),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                if comment["content"]:
                    await workspace_presence_manager.add_comment(workspace_id, comment)

            elif action == "activity":
                activity = {
                    "id": str(uuid.uuid4()),
                    "type": "team_action",
                    "user_id": user_id,
                    "user_name": user_name,
                    "description": data.get("description", "performed a team action"),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                await workspace_presence_manager.add_activity(workspace_id, activity)

    except WebSocketDisconnect:
        await workspace_presence_manager.disconnect(workspace_id, websocket)
    except Exception:
        await workspace_presence_manager.disconnect(workspace_id, websocket)


@router.get("/{workspace_id}/presence")
async def get_workspace_presence(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve active collaborators currently present in this team workspace."""
    await _get_user_membership(workspace_id, current_user.id, db)
    collaborators = workspace_presence_manager.get_collaborators(workspace_id)
    return {
        "workspace_id": workspace_id,
        "active_collaborators": collaborators,
        "count": len(collaborators),
    }


@router.get("/{workspace_id}/activity")
async def get_workspace_activity(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve real-time collaborative activity stream for the workspace."""
    await _get_user_membership(workspace_id, current_user.id, db)
    return {
        "workspace_id": workspace_id,
        "activities": workspace_presence_manager.get_activities(workspace_id),
    }


@router.post("/{workspace_id}/comments")
async def post_workspace_comment(
    workspace_id: str,
    req: WorkspaceCommentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Post a real-time collaborative note/comment visible to all team members."""
    await _get_user_membership(workspace_id, current_user.id, db)
    comment = {
        "id": str(uuid.uuid4()),
        "workspace_id": workspace_id,
        "user_id": current_user.id,
        "user_name": getattr(current_user, "full_name", None)
        or getattr(current_user, "username", None)
        or current_user.email,
        "file_id": req.file_id,
        "target_name": req.target_name or "Workspace Document",
        "content": req.content.strip(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    await workspace_presence_manager.add_comment(workspace_id, comment)
    return {"success": True, "comment": comment}


@router.get("/{workspace_id}/comments")
async def list_workspace_comments(
    workspace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List collaborative notes and annotations on files in this workspace."""
    await _get_user_membership(workspace_id, current_user.id, db)
    return {
        "workspace_id": workspace_id,
        "comments": workspace_presence_manager.get_comments(workspace_id),
    }
