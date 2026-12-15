"""
ConvertXAI — Platform Maintenance Control & Diagnostics API Router
Provides real-time global maintenance mode, individual tool maintenance switches,
ETA countdown calculators, affected user history with plan distribution,
and advisory email broadcasts.
"""

import json
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models import AuditLog, User
from app.security.dependencies import require_admin
from app.services.email import email_service
from app.services.tool_registry import tool_registry

logger = logging.getLogger("convertxai.maintenance")

router = APIRouter(tags=["Maintenance Mode"])

MAINTENANCE_FILE = os.path.join(settings.storage_local_path, "maintenance_state.json")

DEFAULT_STATE = {
    "enabled": False,
    "summary": "Scheduled cloud infrastructure optimization and database maintenance.",
    "estimated_end": None,
    "eta_minutes": 60,
    "apology_message": "We sincerely regret any inconvenience caused. Our engineering team is actively upgrading the system to bring you faster speeds and greater reliability.",
    "banner_message": "",
    "last_updated_at": None,
    "last_updated_by": None,
    "history": [],
}


def _load_maintenance_state() -> Dict[str, Any]:
    try:
        if os.path.exists(MAINTENANCE_FILE):
            with open(MAINTENANCE_FILE, encoding="utf-8") as f:
                saved = json.load(f)
                if isinstance(saved, dict):
                    merged = dict(DEFAULT_STATE)
                    merged.update(saved)
                    return merged
    except Exception as e:
        logger.warning(f"Could not load maintenance state: {e}")
    return dict(DEFAULT_STATE)


def _save_maintenance_state(state: Dict[str, Any]) -> None:
    try:
        os.makedirs(os.path.dirname(MAINTENANCE_FILE), exist_ok=True)
        with open(MAINTENANCE_FILE, "w", encoding="utf-8") as f:
            json.dump(state, f, indent=2)
    except Exception as e:
        logger.error(f"Failed to persist maintenance state: {e}")


_state = _load_maintenance_state()


def is_maintenance_active() -> bool:
    """Helper to check if platform global maintenance is active."""
    return bool(_state.get("enabled", False))


# ─── Public Endpoints (Accessible to all visitors & tools) ───────────────────


@router.get("/api/system/maintenance-status")
@router.get("/api/maintenance/status")
async def get_public_maintenance_status():
    """
    Public health & maintenance status.
    Returns global maintenance state, work summary, estimated completion time,
    apology notice, and individual tool maintenance states.
    """
    tools_list = tool_registry.get_all_tools()
    tools_dict = {}
    for t in tools_list:
        tools_dict[t["id"]] = {
            "id": t["id"],
            "name": t.get("name", t["id"]),
            "category": t.get("category", "other"),
            "enabled": t.get("enabled", True),
            "min_plan": t.get("min_plan", "free"),
            "maintenance_mode": t.get("maintenance_mode", False),
            "reason": t.get("maintenance_reason", ""),
            "eta": t.get("maintenance_eta", ""),
        }

    return {
        "maintenance_mode": bool(_state.get("enabled", False)),
        "summary": _state.get("summary", ""),
        "estimated_end": _state.get("estimated_end"),
        "eta_minutes": _state.get("eta_minutes", 60),
        "apology_message": _state.get("apology_message", ""),
        "banner_message": _state.get("banner_message", ""),
        "last_updated_at": _state.get("last_updated_at"),
        "tools": tools_dict,
        "operational_tools_count": sum(1 for t in tools_list if not t.get("maintenance_mode", False)),
        "maintenance_tools_count": sum(1 for t in tools_list if t.get("maintenance_mode", False)),
        "total_tools": len(tools_list),
    }


# ─── Admin Endpoints ─────────────────────────────────────────────────────────


class SetMaintenanceRequest(BaseModel):
    enabled: bool
    summary: Optional[str] = None
    estimated_end: Optional[str] = None
    eta_minutes: Optional[int] = None
    apology_message: Optional[str] = None
    banner_message: Optional[str] = None


@router.get("/api/admin/maintenance/status")
async def get_admin_maintenance_status(admin: User = Depends(require_admin)):
    """Admin view of maintenance status including audit history."""
    public_status = await get_public_maintenance_status()
    public_status["history"] = _state.get("history", [])
    public_status["last_updated_by"] = _state.get("last_updated_by")
    return public_status


@router.post("/api/admin/maintenance/set")
async def set_admin_maintenance(
    data: SetMaintenanceRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Toggle global maintenance mode on/off, set work summary, and set completion ETA.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    previous_enabled = _state.get("enabled", False)
    _state["enabled"] = data.enabled

    if data.summary is not None:
        _state["summary"] = data.summary.strip()
    if data.apology_message is not None:
        _state["apology_message"] = data.apology_message.strip()
    if data.banner_message is not None:
        _state["banner_message"] = data.banner_message.strip()

    if data.eta_minutes is not None:
        _state["eta_minutes"] = max(0, data.eta_minutes)
        # Automatically compute estimated_end if not provided
        if _state["eta_minutes"] == 0:
            _state["estimated_end"] = datetime.now(timezone.utc).isoformat()
        elif not data.estimated_end:
            _state["estimated_end"] = (
                datetime.now(timezone.utc) + timedelta(minutes=_state["eta_minutes"])
            ).isoformat()
        else:
            _state["estimated_end"] = data.estimated_end
    elif data.estimated_end is not None:
        _state["estimated_end"] = data.estimated_end

    _state["last_updated_at"] = now_iso
    _state["last_updated_by"] = admin.email

    # Track maintenance history
    history = _state.setdefault("history", [])
    if data.enabled and not previous_enabled:
        # Starting new maintenance window
        history.insert(
            0,
            {
                "session_id": f"maint_{int(datetime.now().timestamp())}",
                "started_at": now_iso,
                "ended_at": None,
                "admin_email": admin.email,
                "summary": _state["summary"],
                "eta_minutes": _state["eta_minutes"],
                "status": "in_progress",
            },
        )
    elif not data.enabled and previous_enabled:
        # Ending active maintenance window
        if history and history[0].get("ended_at") is None:
            history[0]["ended_at"] = now_iso
            history[0]["status"] = "completed"

    # Keep history bounded to last 20 entries
    _state["history"] = history[:20]
    _save_maintenance_state(_state)

    action_label = "maintenance.enabled" if data.enabled else "maintenance.disabled"
    db.add(
        AuditLog(
            id=str(os.urandom(16).hex()),
            user_id=admin.id,
            action=action_label,
            details=f"enabled={data.enabled}; summary={_state['summary']}; eta={_state['eta_minutes']}m",
        )
    )
    await db.commit()

    return {
        "message": "Maintenance configuration updated successfully",
        "state": _state,
    }


class ToolMaintenanceUpdateRequest(BaseModel):
    tool_id: str
    maintenance_mode: bool
    maintenance_reason: Optional[str] = None
    maintenance_eta: Optional[str] = None


@router.post("/api/admin/maintenance/tool")
async def update_single_tool_maintenance(
    data: ToolMaintenanceUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Put a specific tool into maintenance or restore it to operational status.
    """
    updated = tool_registry.update_tool(
        data.tool_id,
        {
            "maintenance_mode": data.maintenance_mode,
            "maintenance_reason": data.maintenance_reason
            or ("Scheduled tool engine upgrade" if data.maintenance_mode else ""),
            "maintenance_eta": data.maintenance_eta or ("~30 mins" if data.maintenance_mode else ""),
        },
    )

    db.add(
        AuditLog(
            id=str(os.urandom(16).hex()),
            user_id=admin.id,
            action="tool.maintenance_toggled",
            details=f"tool={data.tool_id}; mode={data.maintenance_mode}; reason={data.maintenance_reason}",
        )
    )
    await db.commit()

    return {
        "message": f"Tool '{data.tool_id}' maintenance state updated to {data.maintenance_mode}",
        "tool": updated,
    }


@router.get("/api/admin/maintenance/users")
async def get_maintenance_affected_users(
    limit: int = Query(50, ge=1, le=500),
    plan_filter: Optional[str] = Query(None, description="Filter by plan: free, student, pro, business, enterprise"),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve login history and recent user activity with plan breakdown.
    Allows admins to inspect who is impacted by maintenance and plan notifications.
    """
    # Plan distribution counts
    plan_counts_query = select(User.plan, func.count(User.id)).group_by(User.plan)
    plan_counts_res = await db.execute(plan_counts_query)
    plan_breakdown = {p: count for p, count in plan_counts_res.fetchall()}

    # Recent active / logged in users query
    users_query = select(User)
    if plan_filter and plan_filter.lower() != "all":
        users_query = users_query.where(User.plan == plan_filter.lower())

    # Order by last_login_at descending if available, else created_at
    users_query = users_query.order_by(desc(User.last_login_at), desc(User.created_at)).limit(limit)
    users_res = await db.execute(users_query)
    users = users_res.scalars().all()

    total_users_count = await db.scalar(select(func.count(User.id))) or 0

    user_items = []
    for u in users:
        user_items.append(
            {
                "id": u.id,
                "email": u.email,
                "username": u.username,
                "full_name": u.full_name or u.username,
                "role": u.role,
                "plan": u.plan,
                "is_active": u.is_active,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
        )

    return {
        "total_users": total_users_count,
        "plan_breakdown": plan_breakdown,
        "users": user_items,
        "count": len(user_items),
    }


def _build_maintenance_email_html(
    user_name: str,
    user_plan: str,
    is_completed: bool,
    summary: str,
    eta: int,
    apology: str,
    custom_msg: str = "",
) -> str:
    badge_bg = "#dcfce7" if is_completed else "#fef3c7"
    badge_color = "#15803d" if is_completed else "#b45309"
    badge_label = "Platform Restored & Live" if is_completed else "Scheduled Maintenance Work"
    intro = (
        "<p>We are pleased to inform you that our scheduled maintenance has completed successfully. "
        "All high-speed file conversion, AI tools, and editing pipelines are 100% operational.</p>"
        if is_completed
        else "<p>Our engineering team is currently conducting planned platform improvements to optimize processing speed and infrastructure stability.</p>"
    )
    eta_line = f"<br><br><strong>Estimated Completion Time:</strong> ~{eta} minutes" if not is_completed else ""
    custom_line = f"<p>{custom_msg}</p>" if custom_msg else ""
    cta_label = "Access ConvertXAI Tools" if is_completed else "Check Live Status"
    frontend_url = settings.frontend_url or "https://convertxai.com"

    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }}
    .container {{ max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }}
    .header {{ background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); color: #ffffff; padding: 28px; text-align: center; }}
    .header h1 {{ margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }}
    .header span {{ color: #dc2626; }}
    .badge {{ display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-top: 8px; background: {badge_bg}; color: {badge_color}; }}
    .body {{ padding: 28px; font-size: 14px; line-height: 1.6; }}
    .highlight-box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0; }}
    .plan-tag {{ display: inline-block; padding: 2px 8px; border-radius: 6px; font-weight: 700; font-size: 11px; background: #e0e7ff; color: #4338ca; }}
    .footer {{ background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; font-size: 12px; color: #64748b; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ConvertX<span>AI</span></h1>
      <div class="badge">{badge_label}</div>
    </div>
    <div class="body">
      <p>Hello <strong>{user_name}</strong> (<span class="plan-tag">{user_plan} Subscriber</span>),</p>
      {intro}
      <div class="highlight-box">
        <strong>Scope of Work:</strong><br>
        {summary}
        {eta_line}
      </div>
      {custom_line}
      <p style="color: #64748b; font-size: 13px; font-style: italic;">
        {apology}
      </p>
      <div style="text-align: center; margin-top: 24px;">
        <a href="{frontend_url}" style="display: inline-block; background: #dc2626; color: #ffffff; padding: 12px 24px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 13px;">
          {cta_label}
        </a>
      </div>
    </div>
    <div class="footer">
      ConvertXAI Technologies • Hyderabad, India<br>
      Support: support@convertxai.com
    </div>
  </div>
</body>
</html>"""


async def _dispatch_maintenance_batch_task(
    recipient_infos: List[Dict[str, str]],
    email_subject: str,
    is_completed: bool,
    summary: str,
    eta: int,
    apology: str,
    custom_msg: str,
    admin_id: str,
):
    delivered = 0
    for u in recipient_infos:
        html_body = _build_maintenance_email_html(
            user_name=u["name"],
            user_plan=u["plan"],
            is_completed=is_completed,
            summary=summary,
            eta=eta,
            apology=apology,
            custom_msg=custom_msg,
        )
        try:
            res = await email_service.send_email(
                to_email=u["email"],
                subject=email_subject,
                html_content=html_body,
                text_content=f"ConvertXAI Maintenance Update: {summary}. {apology}",
            )
            if res.get("success"):
                delivered += 1
        except Exception as e:
            logger.warning(f"Batch maintenance dispatch to {u['email']} error: {e}")
    logger.info(f"Background maintenance advisory dispatch complete: {delivered}/{len(recipient_infos)} delivered.")


class NotifyUsersRequest(BaseModel):
    plan_filter: str = "all"
    target_email: Optional[str] = None
    subject: Optional[str] = None
    custom_message: Optional[str] = None
    status_type: str = "maintenance_started"  # maintenance_started | maintenance_completed
    simulation_mode: Optional[bool] = False


@router.post("/api/admin/maintenance/notify")
async def notify_users_of_maintenance(
    data: NotifyUsersRequest,
    background_tasks: BackgroundTasks,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Broadcast a maintenance advisory or restoration email to active users.
    Supports targeting a specific email (e.g. admin or selected user from history),
    plan-tier batching, or all active users.
    """
    is_completed = data.status_type == "maintenance_completed"
    default_subject = (
        "✅ ConvertXAI Maintenance Complete — All Services Restored"
        if is_completed
        else "⚠️ ConvertXAI Scheduled Maintenance Notice"
    )
    email_subject = (data.subject or "").strip() or default_subject

    summary = _state.get("summary", "System performance enhancements and cloud database optimization.")
    eta = _state.get("eta_minutes", 60)
    apology = _state.get("apology_message", "We sincerely regret any inconvenience to your workflow.")
    custom_msg = (data.custom_message or "").strip()

    # ── CASE 1: Specific Recipient Email Target ──────────────────────────────
    if data.target_email and data.target_email.strip():
        target = data.target_email.strip()
        user_res = await db.execute(select(User).where(func.lower(User.email) == target.lower()))
        matched_user = user_res.scalar_one_or_none()

        user_name = (
            (matched_user.full_name or matched_user.username) if matched_user else target.split("@")[0].capitalize()
        )
        user_plan = (matched_user.plan or "PREMIUM").upper() if matched_user else "VALUED MEMBER"

        html_body = _build_maintenance_email_html(
            user_name=user_name,
            user_plan=user_plan,
            is_completed=is_completed,
            summary=summary,
            eta=eta,
            apology=apology,
            custom_msg=custom_msg,
        )
        text_content = f"ConvertXAI Maintenance Update: {summary}. {apology}"

        if data.simulation_mode:
            db.add(
                AuditLog(
                    id=str(os.urandom(16).hex()),
                    user_id=admin.id,
                    action="maintenance.advisory_simulated",
                    details=f"recipient={target}; status_type={data.status_type}",
                )
            )
            await db.commit()
            return {
                "success": True,
                "delivered_count": 1,
                "mode": "simulated",
                "message": f"Maintenance advisory successfully simulated for {target} (Preview recorded).",
            }

        # Attempt live SMTP delivery
        send_res = await email_service.send_email(
            to_email=target,
            subject=email_subject,
            html_content=html_body,
            text_content=text_content,
        )

        if send_res.get("success"):
            db.add(
                AuditLog(
                    id=str(os.urandom(16).hex()),
                    user_id=admin.id,
                    action="maintenance.advisory_sent",
                    details=f"recipient={target}; status_type={data.status_type}; method=smtp",
                )
            )
            await db.commit()
            return {
                "success": True,
                "delivered_count": 1,
                "mode": "smtp_live",
                "message": f"Successfully sent maintenance advisory email to {target}!",
            }
        else:
            from app.services.email.email_service import (
                SAFE_EMAIL_FAILURE_MESSAGE,
                sanitize_public_email_error,
            )

            raw_err = send_res.get("error", SAFE_EMAIL_FAILURE_MESSAGE)
            logger.warning(f"Live SMTP delivery to {target} failed: {raw_err}")
            safe_err = sanitize_public_email_error(raw_err) or SAFE_EMAIL_FAILURE_MESSAGE
            db.add(
                AuditLog(
                    id=str(os.urandom(16).hex()),
                    user_id=admin.id,
                    action="maintenance.advisory_failed",
                    details=f"recipient={target}; status=failed",
                )
            )
            await db.commit()
            return {
                "success": False,
                "delivered_count": 0,
                "error": safe_err,
                "message": f"Email sending to {target} failed. We regret the inconvenience.",
            }

    # ── CASE 2: Batch Broadcast by Plan or All Users ─────────────────────────
    users_query = select(User).where(User.is_active == True)
    if data.plan_filter and data.plan_filter.lower() != "all":
        users_query = users_query.where(User.plan == data.plan_filter.lower())

    users_res = await db.execute(users_query.limit(50))
    all_recipients = users_res.scalars().all()

    if not all_recipients:
        return {"success": True, "delivered_count": 0, "message": "No active users found matching plan filter"}

    # Exclude dummy test domains from real SMTP attempts to avoid timeouts
    dummy_patterns = ("@docuflow.ai", "@example.com", "@test.com", "@fake.com", "@localhost")
    real_recipients = [u for u in all_recipients if not any(u.email.lower().endswith(d) for d in dummy_patterns)]

    recipients_to_process = all_recipients if data.simulation_mode else (real_recipients or all_recipients[:1])

    if data.simulation_mode:
        db.add(
            AuditLog(
                id=str(os.urandom(16).hex()),
                user_id=admin.id,
                action="maintenance.batch_advisory_simulated",
                details=f"count={len(recipients_to_process)}; plan_filter={data.plan_filter}",
            )
        )
        await db.commit()
        return {
            "success": True,
            "delivered_count": len(recipients_to_process),
            "mode": "simulated",
            "message": f"Batch advisory simulated for {len(recipients_to_process)} {data.plan_filter.upper()} user(s).",
        }

    recipient_infos = [
        {
            "email": u.email,
            "name": u.full_name or u.username or "Valued Member",
            "plan": (u.plan or "FREE").upper(),
        }
        for u in recipients_to_process
    ]

    background_tasks.add_task(
        _dispatch_maintenance_batch_task,
        recipient_infos,
        email_subject,
        is_completed,
        summary,
        eta,
        apology,
        custom_msg,
        admin.id,
    )

    db.add(
        AuditLog(
            id=str(os.urandom(16).hex()),
            user_id=admin.id,
            action="maintenance.batch_advisory_queued",
            details=f"count={len(recipients_to_process)}; plan_filter={data.plan_filter}",
        )
    )
    await db.commit()

    return {
        "success": True,
        "delivered_count": len(recipients_to_process),
        "mode": "queued_background",
        "message": f"Maintenance advisory successfully queued in background for {len(recipients_to_process)} user(s).",
    }
