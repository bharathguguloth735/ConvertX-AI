"""
ConvertXAI — Admin AI Credits & Login Activity API Router
Exposes visibility into per-user AI credit balances, guest trial usage,
credit consumption ledger, manual credit adjustments, and persistent login
attempt tracking (successes, failures, and account lockouts).
"""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import AIRequest, AuditLog, LoginAttempt, User
from app.security.dependencies import require_admin
from app.services.ai_credits import (
    AI_PROCESS_DEFINITIONS,
    GuestTrialState,
    _guest_store_lock,
    _load_guest_store,
    get_credit_summary,
    parse_request_cost,
)

router = APIRouter(tags=["Admin Credits & Login Activity"])


def _format_user_credit_row(user: User) -> dict:
    """Normalize per-user credit usage row using the live credit engine rules."""
    summary = get_credit_summary(user)
    is_unlimited = bool(summary["is_unlimited"])
    used = int(summary["credits_used"])
    limit = int(summary["credits_limit"])
    remaining = int(summary["credits_remaining"])

    if is_unlimited:
        usage_pct = 0.0
        health_status = "unlimited"
    else:
        usage_pct = min(100.0, round((used / limit) * 100, 1)) if limit > 0 else 100.0
        near_threshold = max(1, min(5, int(limit * 0.25))) if limit > 0 else 1
        if remaining <= 0:
            health_status = "exhausted"
        elif remaining <= near_threshold:
            health_status = "near_limit"
        else:
            health_status = "healthy"

    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "plan": user.plan,
        "plan_name": summary["plan_name"],
        "is_active": bool(user.is_active),
        "is_unlimited": is_unlimited,
        "credits_used": used,
        "credits_limit": limit,
        "credits_remaining": remaining,
        "usage_pct": usage_pct,
        "status": health_status,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _collect_guest_trial_snapshot() -> tuple[dict, list[dict]]:
    """Read anonymous guest AI trial usage safely from the guest credit store."""
    with _guest_store_lock:
        raw_store = dict(_load_guest_store())

    rows: list[dict] = []
    exhausted_count = 0
    active_count = 0

    for sid, payload in raw_store.items():
        if not isinstance(payload, dict):
            continue
        state = GuestTrialState.from_dict({"sid": str(sid), **payload})
        if state.is_exhausted:
            exhausted_count += 1
        elif state.upload_used:
            active_count += 1

        sid_text = str(state.sid)
        sid_preview = f"{sid_text[:12]}..." if len(sid_text) > 15 else sid_text
        rows.append(
            {
                "sid": sid_text,
                "sid_preview": sid_preview,
                "upload_used": state.upload_used,
                "questions_used": state.questions_used,
                "processes_completed": state.processes_completed,
                "docs_count": len(state.uploaded_doc_ids),
                "exhausted": state.is_exhausted,
                "last_process": state.last_process,
                "updated_at": state.updated_at,
            }
        )

    rows.sort(key=lambda item: item.get("updated_at") or "", reverse=True)
    summary = {
        "total": len(rows),
        "exhausted": exhausted_count,
        "active": active_count,
    }
    return summary, rows[:50]


@router.get("/credits/overview")
async def get_admin_credits_overview(
    search: Optional[str] = Query(None, max_length=120),
    plan: Optional[str] = Query(None, max_length=32),
    filter_status: str = Query("all", pattern="^(all|active_usage|exhausted|near_limit|unlimited)$"),
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    activity_limit: int = Query(30, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return global AI credit consumption metrics, per-user credit balances, ledger, and guest trials."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    day_ago = now - timedelta(hours=24)

    all_users_res = await db.execute(
        select(User).order_by(desc(User.ai_requests_used), desc(User.last_login_at), desc(User.created_at))
    )
    all_users = all_users_res.scalars().all()
    all_rows = [_format_user_credit_row(u) for u in all_users]

    total_credits_consumed = sum(row["credits_used"] for row in all_rows)
    users_using_credits = sum(1 for row in all_rows if row["credits_used"] > 0)
    users_exhausted = sum(1 for row in all_rows if row["status"] == "exhausted")
    users_near_limit = sum(1 for row in all_rows if row["status"] == "near_limit")
    unlimited_users = sum(1 for row in all_rows if row["is_unlimited"])

    search_norm = search.strip().lower() if search and search.strip() else None
    plan_norm = plan.strip().lower() if plan and plan.strip() and plan.strip().lower() != "all" else None

    filtered_rows = []
    for row in all_rows:
        if plan_norm and str(row["plan"]).lower() != plan_norm:
            continue
        if filter_status == "active_usage" and row["credits_used"] <= 0:
            continue
        if filter_status == "exhausted" and row["status"] != "exhausted":
            continue
        if filter_status == "near_limit" and row["status"] != "near_limit":
            continue
        if filter_status == "unlimited" and not row["is_unlimited"]:
            continue
        if search_norm:
            haystack = " ".join(
                [
                    str(row.get("email") or ""),
                    str(row.get("username") or ""),
                    str(row.get("full_name") or ""),
                    str(row.get("plan_name") or ""),
                ]
            ).lower()
            if search_norm not in haystack:
                continue
        filtered_rows.append(row)

    total_filtered = len(filtered_rows)
    start_idx = (page - 1) * per_page
    paged_users = filtered_rows[start_idx : start_idx + per_page]

    total_ai_requests = await db.scalar(select(func.count(AIRequest.id))) or 0
    ai_requests_24h = await db.scalar(select(func.count(AIRequest.id)).where(AIRequest.created_at >= day_ago)) or 0

    activity_res = await db.execute(
        select(AIRequest, User)
        .outerjoin(User, AIRequest.user_id == User.id)
        .order_by(desc(AIRequest.created_at))
        .limit(activity_limit)
    )
    recent_activity = []
    for req_row, user_row in activity_res.all():
        proc_name, credits_spent = parse_request_cost(req_row.request_type)
        meta = AI_PROCESS_DEFINITIONS.get(proc_name, {})
        recent_activity.append(
            {
                "id": req_row.id,
                "user_id": req_row.user_id,
                "username": user_row.username if user_row else "deleted_user",
                "email": user_row.email if user_row else None,
                "plan": user_row.plan if user_row else None,
                "process": proc_name,
                "label": meta.get("label") or proc_name.replace("_", " ").title(),
                "tool_id": meta.get("tool_id") or "ai",
                "credits": credits_spent,
                "prompt_preview": (req_row.prompt or "")[:140],
                "response_preview": (req_row.response or "")[:120],
                "created_at": req_row.created_at.isoformat() if req_row.created_at else None,
            }
        )

    guest_summary, guest_trials = _collect_guest_trial_snapshot()

    return {
        "summary": {
            "total_users": len(all_rows),
            "total_credits_consumed": total_credits_consumed,
            "users_using_credits": users_using_credits,
            "users_exhausted": users_exhausted,
            "users_near_limit": users_near_limit,
            "unlimited_users": unlimited_users,
            "total_ai_requests": total_ai_requests,
            "ai_requests_24h": ai_requests_24h,
            "guest_trials_total": guest_summary["total"],
            "guest_trials_active": guest_summary["active"],
            "guest_trials_exhausted": guest_summary["exhausted"],
        },
        "total": total_filtered,
        "page": page,
        "per_page": per_page,
        "users": paged_users,
        "recent_activity": recent_activity,
        "guest_trials": guest_trials,
        "process_definitions": AI_PROCESS_DEFINITIONS,
    }


class AdjustUserCreditsRequest(BaseModel):
    action: str = Field(..., pattern="^(reset|set_used|refund_credits|deduct_credits)$")
    amount: int = Field(0, ge=0, le=100000)
    reason: Optional[str] = Field(None, max_length=255)


@router.patch("/credits/users/{user_id}")
async def update_user_credits(
    user_id: str,
    body: AdjustUserCreditsRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Allow admins to reset, set, refund, or deduct AI credits for a registered user."""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    previous_used = int(user.ai_requests_used or 0)
    if body.action == "reset":
        new_used = 0
    elif body.action == "set_used":
        new_used = int(body.amount)
    elif body.action == "refund_credits":
        new_used = max(0, previous_used - int(body.amount))
    else:  # deduct_credits
        new_used = previous_used + int(body.amount)

    user.ai_requests_used = new_used
    detail_msg = (
        f"Updated AI credits for {user.username} ({user.email}): "
        f"action={body.action}, amount={body.amount}, {previous_used} -> {new_used}"
    )
    if body.reason and body.reason.strip():
        detail_msg += f" | reason={body.reason.strip()}"

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            user_id=admin.id,
            action="ADMIN_UPDATE_USER_CREDITS",
            details=detail_msg,
        )
    )
    await db.commit()
    await db.refresh(user)

    from app.services.notification_service import create_and_push_notification

    await create_and_push_notification(
        user_id=user.id,
        title="AI Credits Updated",
        message=f"An administrator updated your AI credits ({body.action.replace('_', ' ')}).",
        severity="info",
        event_type="billing.credits.updated",
        action_url="/dashboard/subscription",
    )

    return {
        "status": "updated",
        "action": body.action,
        "previous_used": previous_used,
        "new_used": new_used,
        "user": _format_user_credit_row(user),
    }


@router.get("/security/login-attempts")
async def list_login_attempts(
    status: str = Query("all", pattern="^(all|success|failed|locked)$"),
    auth_method: str = Query("all", pattern="^(all|password|google|facebook)$"),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    per_page: int = Query(30, ge=1, le=100),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """List persistent login activity including successful logins, failures, and lockouts."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    day_ago = now - timedelta(hours=24)

    total_attempts = await db.scalar(select(func.count(LoginAttempt.id))) or 0
    success_count = await db.scalar(select(func.count(LoginAttempt.id)).where(LoginAttempt.status == "success")) or 0
    failed_count = await db.scalar(select(func.count(LoginAttempt.id)).where(LoginAttempt.status == "failed")) or 0
    locked_count = await db.scalar(select(func.count(LoginAttempt.id)).where(LoginAttempt.status == "locked")) or 0
    attempts_24h = await db.scalar(select(func.count(LoginAttempt.id)).where(LoginAttempt.created_at >= day_ago)) or 0
    failed_24h = (
        await db.scalar(
            select(func.count(LoginAttempt.id)).where(
                LoginAttempt.status.in_(["failed", "locked"]),
                LoginAttempt.created_at >= day_ago,
            )
        )
        or 0
    )
    unique_failed_ips = (
        await db.scalar(
            select(func.count(func.distinct(LoginAttempt.ip_address))).where(
                LoginAttempt.status.in_(["failed", "locked"]),
                LoginAttempt.ip_address.isnot(None),
            )
        )
        or 0
    )

    filters = []
    if status != "all":
        filters.append(LoginAttempt.status == status)
    if auth_method != "all":
        filters.append(LoginAttempt.auth_method == auth_method)
    if search and search.strip():
        like = f"%{search.strip().lower()}%"
        filters.append(
            or_(
                func.lower(LoginAttempt.identifier).like(like),
                func.lower(func.coalesce(LoginAttempt.ip_address, "")).like(like),
                func.lower(func.coalesce(LoginAttempt.failure_reason, "")).like(like),
                func.lower(func.coalesce(User.username, "")).like(like),
                func.lower(func.coalesce(User.email, "")).like(like),
            )
        )

    count_query = select(func.count(LoginAttempt.id)).outerjoin(User, LoginAttempt.user_id == User.id)
    data_query = (
        select(LoginAttempt, User)
        .outerjoin(User, LoginAttempt.user_id == User.id)
        .order_by(desc(LoginAttempt.created_at))
        .offset((page - 1) * per_page)
        .limit(per_page)
    )
    for clause in filters:
        count_query = count_query.where(clause)
        data_query = data_query.where(clause)

    filtered_total = await db.scalar(count_query) or 0
    rows = (await db.execute(data_query)).all()

    items = []
    for attempt, matched_user in rows:
        items.append(
            {
                "id": attempt.id,
                "user_id": attempt.user_id,
                "identifier": attempt.identifier,
                "matched_username": matched_user.username if matched_user else None,
                "matched_email": matched_user.email if matched_user else None,
                "matched_full_name": matched_user.full_name if matched_user else None,
                "matched_role": matched_user.role if matched_user else None,
                "matched_is_active": bool(matched_user.is_active) if matched_user else None,
                "auth_method": attempt.auth_method,
                "status": attempt.status,
                "failure_reason": attempt.failure_reason,
                "ip_address": attempt.ip_address,
                "user_agent": attempt.user_agent,
                "created_at": attempt.created_at.isoformat() if attempt.created_at else None,
            }
        )

    return {
        "summary": {
            "total_attempts": total_attempts,
            "success_count": success_count,
            "failed_count": failed_count,
            "locked_count": locked_count,
            "attempts_24h": attempts_24h,
            "failed_24h": failed_24h,
            "unique_failed_ips": unique_failed_ips,
        },
        "total": filtered_total,
        "page": page,
        "per_page": per_page,
        "items": items,
    }
