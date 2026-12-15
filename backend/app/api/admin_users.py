"""
ConvertXAI — Admin User & Security Management Router
Handles user listing, activation/deactivation, subscription plan overrides, active sessions, and IP bans.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs import (
    ChangeUserPlanCommand,
    RecordSecurityEventCommand,
    ToggleUserActivationCommand,
    dispatch_audit_command_best_effort,
)
from app.database import get_db
from app.models import AuditLog, IPBan, Session, SubscriptionPlan, User
from app.security.dependencies import require_admin
from app.security.plan_limits import get_session_policy

router = APIRouter(tags=["Admin Users & Security"])


def audit(db: AsyncSession, admin_id: str, action: str, details: str = "") -> None:
    """Record a privileged action without exposing sensitive contents."""
    import uuid

    db.add(AuditLog(id=str(uuid.uuid4()), user_id=admin_id, action=action, details=details))


class IPBanRequest(BaseModel):
    ip_address: str
    reason: Optional[str] = "Suspicious traffic / rate limit abuse"


@router.get("/users")
async def list_users(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all users with pagination."""
    query = select(User)
    if search:
        from app.security.input_sanitizer import escape_like

        escaped = escape_like(search)
        query = query.where(
            User.email.ilike(f"%{escaped}%", escape="\\") | User.username.ilike(f"%{escaped}%", escape="\\")
        )
    query = query.order_by(desc(User.created_at))
    result = await db.execute(query.offset((page - 1) * per_page).limit(per_page))
    users = result.scalars().all()

    count = await db.scalar(select(func.count(User.id)))
    return {
        "total": count,
        "items": [
            {
                "id": u.id,
                "email": u.email,
                "username": u.username,
                "role": u.role,
                "plan": u.plan,
                "is_active": u.is_active,
                "storage_used_bytes": u.storage_used_bytes,
                "ai_requests_used": u.ai_requests_used,
                "conversions_used": u.conversions_used,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            }
            for u in users
        ],
    }


@router.patch("/users/{user_id}/activate")
async def toggle_user_activation(
    user_id: str,
    active: bool = True,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Activate or deactivate a user account."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == admin.id:
        raise HTTPException(400, "Cannot deactivate your own account")
    user.is_active = active
    audit(db, admin.id, "user.activation_changed", f"user_id={user.id}; active={active}")
    await dispatch_audit_command_best_effort(
        ToggleUserActivationCommand(
            actor_id=admin.id,
            target_user_id=user.id,
            is_active=active,
        ),
        db,
    )
    await db.flush()
    return {"message": f"User {'activated' if active else 'deactivated'}", "user_id": user_id}


@router.patch("/users/{user_id}/plan")
async def change_user_plan(
    user_id: str,
    plan: SubscriptionPlan,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Change a user's subscription plan and preserve an audit trail."""
    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(404, "User not found")
    previous_plan = user.plan
    user.plan = plan.value
    audit(db, admin.id, "user.plan_changed", f"user_id={user.id}; plan={plan.value}")
    await dispatch_audit_command_best_effort(
        ChangeUserPlanCommand(
            actor_id=admin.id,
            target_user_id=user.id,
            new_plan=plan.value,
            previous_plan=previous_plan,
        ),
        db,
    )
    await db.flush()
    return {"message": "Plan updated", "user_id": user.id, "plan": user.plan}


# ─── Security Center ──────────────────────────────────────────────────────────


@router.get("/security/overview")
async def get_security_overview(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve security telemetry, active sessions, and ban statistics."""
    total_sessions = await db.scalar(select(func.count(Session.id))) or 0
    total_bans = await db.scalar(select(func.count(IPBan.ip_address))) or 0
    recent_audits = await db.scalar(select(func.count(AuditLog.id))) or 0

    return {
        "active_sessions": total_sessions,
        "total_ip_bans": total_bans,
        "recent_audit_events": recent_audits,
        "system_status": "secure",
    }


@router.get("/security/sessions")
async def list_security_sessions(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List active user sessions for monitoring and revocation."""
    stmt = (
        select(Session, User.email, User.username, User.role, User.plan)
        .join(User, Session.user_id == User.id)
        .order_by(desc(Session.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    result = await db.execute(stmt)
    rows = result.all()
    total = await db.scalar(select(func.count(Session.id))) or 0

    items = []
    for s, email, username, role, plan in rows:
        policy = get_session_policy(role, plan)
        is_unlimited = bool(policy["session_unlimited"] or s.expires_at is None)
        items.append(
            {
                "id": s.id,
                "user_id": s.user_id,
                "email": email,
                "username": username,
                "role": role,
                "plan": plan,
                "ip_address": s.ip_address or "127.0.0.1",
                "user_agent": s.user_agent or "Web Browser",
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "expires_at": None if is_unlimited else s.expires_at.isoformat(),
                "session_unlimited": is_unlimited,
                "session_timeout_label": policy["session_label"],
            }
        )

    return {
        "total": total,
        "items": items,
    }


@router.delete("/security/sessions/{session_id}")
async def revoke_security_session(
    session_id: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Immediately revoke and terminate a user session."""
    session = await db.scalar(select(Session).where(Session.id == session_id))
    if not session:
        raise HTTPException(404, "Session not found")

    await db.delete(session)
    audit(db, admin.id, "session.revoked", f"session_id={session_id}; user_id={session.user_id}")
    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=admin.id,
            aggregate_id=str(session.user_id),
            event_type="SessionRevoked",
            payload={"session_id": session_id, "user_id": str(session.user_id)},
        ),
        db,
    )
    await db.commit()
    return {"message": "Session terminated successfully"}


@router.get("/security/ip-bans")
async def list_ip_bans(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List banned IP addresses."""
    bans = (await db.execute(select(IPBan).order_by(desc(IPBan.created_at)))).scalars().all()
    return [
        {
            "ip_address": b.ip_address,
            "reason": b.reason,
            "banned_by": b.banned_by,
            "created_at": b.created_at.isoformat() if b.created_at else None,
        }
        for b in bans
    ]


@router.post("/security/ip-bans")
async def add_ip_ban(
    data: IPBanRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add a new IP address to the blacklist."""
    ip = data.ip_address.strip()
    if not ip:
        raise HTTPException(400, "Invalid IP address")

    existing = await db.scalar(select(IPBan).where(IPBan.ip_address == ip))
    if existing:
        raise HTTPException(400, "IP is already banned")

    ban = IPBan(ip_address=ip, reason=data.reason, banned_by=admin.username)
    db.add(ban)
    audit(db, admin.id, "ip.banned", f"ip={ip}; reason={data.reason}")
    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=admin.id,
            aggregate_id=ip,
            event_type="IPBanned",
            payload={"ip_address": ip, "reason": data.reason, "banned_by": admin.username},
        ),
        db,
    )
    await db.commit()
    try:
        from app.security.abuse_detection import add_banned_ip_to_cache

        add_banned_ip_to_cache(ip)
    except Exception:
        pass
    return {"message": f"IP {ip} has been blocked", "ip_address": ip}


@router.delete("/security/ip-bans/{ip_address}")
async def remove_ip_ban(
    ip_address: str,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Remove an IP address from the blacklist."""
    ban = await db.scalar(select(IPBan).where(IPBan.ip_address == ip_address))
    if not ban:
        raise HTTPException(404, "Banned IP not found")

    await db.delete(ban)
    audit(db, admin.id, "ip.unbanned", f"ip={ip_address}")
    await dispatch_audit_command_best_effort(
        RecordSecurityEventCommand(
            actor_id=admin.id,
            aggregate_id=ip_address,
            event_type="IPUnbanned",
            payload={"ip_address": ip_address, "unbanned_by": admin.username},
        ),
        db,
    )
    await db.commit()
    try:
        from app.security.abuse_detection import remove_banned_ip_from_cache

        remove_banned_ip_from_cache(ip_address)
    except Exception:
        pass
    return {"message": f"IP {ip_address} has been unbanned"}
