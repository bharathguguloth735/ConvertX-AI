"""
ConvertXAI — Plan Limits & Quota Enforcement Engine
Strictly implements the plan rules defined in the Detailed Plan Comparison:

Feature                Free      Student     Pro        Business     Enterprise
---------------------------------------------------------------------------------------
Monthly Conversions    10        100         1,000      Unlimited    Unlimited (SLA)
Cloud Storage          500 MB    5 GB        25 GB      100 GB       200 GB
Max File Size          10 MB     50 MB       200 MB     500 MB       1 GB+
AI Credits / month     20        100         500        Unlimited    Unlimited VIP
Batch Zip Processing   — (No)    ✓ (Yes)     ✓ (Yes)    ✓ (Yes)      ✓ (Yes)
REST API Access        — (No)    — (No)      ✓ (Yes)    ✓ (Yes)      ✓ (Dedicated)
"""

from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from sqlalchemy import update as sql_update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SubscriptionPlan, User

MB = 1024 * 1024
GB = 1024 * MB

# Authoritative Plan Rules Dictionary
PLAN_RULES: Dict[str, Dict[str, Any]] = {
    SubscriptionPlan.FREE.value: {
        "plan_id": "free",
        "name": "Free",
        "monthly_conversions": 10,
        "storage_bytes": 500 * MB,  # 500 MB
        "storage_display": "500 MB",
        "max_file_size_bytes": 10 * MB,  # 10 MB
        "max_file_size_display": "10 MB",
        "ai_requests_per_month": 20,  # 20 free AI credits
        "batch_zip_processing": False,  # —
        "rest_api_access": False,  # —
    },
    SubscriptionPlan.STUDENT.value: {
        "plan_id": "student",
        "name": "Student",
        "monthly_conversions": 100,
        "storage_bytes": 5 * GB,  # 5 GB
        "storage_display": "5 GB",
        "max_file_size_bytes": 50 * MB,  # 50 MB
        "max_file_size_display": "50 MB",
        "ai_requests_per_month": 100,  # 100 AI credits / month
        "batch_zip_processing": True,  # ✓
        "rest_api_access": False,  # —
    },
    SubscriptionPlan.PRO.value: {
        "plan_id": "pro",
        "name": "Pro",
        "monthly_conversions": 1000,
        "storage_bytes": 25 * GB,  # 25 GB
        "storage_display": "25 GB",
        "max_file_size_bytes": 200 * MB,  # 200 MB
        "max_file_size_display": "200 MB",
        "ai_requests_per_month": 500,  # 500 requests
        "batch_zip_processing": True,  # ✓
        "rest_api_access": True,  # ✓
    },
    SubscriptionPlan.BUSINESS.value: {
        "plan_id": "business",
        "name": "Business",
        "monthly_conversions": -1,  # Unlimited
        "storage_bytes": 100 * GB,  # 100 GB
        "storage_display": "100 GB",
        "max_file_size_bytes": 500 * MB,  # 500 MB
        "max_file_size_display": "500 MB",
        "ai_requests_per_month": -1,  # Unlimited
        "batch_zip_processing": True,  # ✓
        "rest_api_access": True,  # ✓
    },
    SubscriptionPlan.ENTERPRISE.value: {
        "plan_id": "enterprise",
        "name": "Enterprise",
        "monthly_conversions": -1,  # Unlimited (SLA)
        "storage_bytes": 200 * GB,  # 200 GB
        "storage_display": "200 GB",
        "max_file_size_bytes": 1024 * MB,  # 1 GB+
        "max_file_size_display": "1 GB+",
        "ai_requests_per_month": -1,  # Unlimited VIP
        "batch_zip_processing": True,  # ✓
        "rest_api_access": True,  # ✓ Dedicated
    },
}
PLAN_LIMITS = PLAN_RULES


# Sequential Upgrade Ladder (Free -> Student/Pro -> Business -> Enterprise)
# Enterprise is the terminal/final tier; no further upgrades are permitted.
PLAN_LADDER = ["free", "student", "pro", "business", "enterprise"]

NEXT_PLAN_MAP = {
    "free": ("Pro", "Upgrade to Pro (or Student) to increase your limits."),
    "student": ("Pro", "Upgrade to Pro (1,000 conversions, 25 GB storage, 200 MB files) to continue."),
    "pro": ("Business", "Upgrade to Business (Unlimited conversions & AI, 100 GB storage, 500 MB files) to continue."),
    "business": ("Enterprise", "Upgrade to Enterprise (Unlimited SLA, 200 GB storage, 1 GB+ files) to continue."),
    "enterprise": (None, "Enterprise is the final subscription tier with maximum capacity."),
}


def get_plan_rules(plan: Optional[str]) -> Dict[str, Any]:
    """Retrieve limits and features for a given plan tier."""
    clean_plan = (plan or "free").lower()
    return PLAN_RULES.get(clean_plan, PLAN_RULES[SubscriptionPlan.FREE.value])


def get_next_plan_tier(plan: Optional[str]) -> Optional[str]:
    """Retrieve the next tier in the sequential upgrade ladder, or None if already at Enterprise."""
    clean = (plan or "free").lower()
    info = NEXT_PLAN_MAP.get(clean)
    return info[0] if info else None


def is_enterprise_tier(plan: Optional[str]) -> bool:
    """Check if the user is on the final Enterprise plan tier."""
    return (plan or "").lower() == SubscriptionPlan.ENTERPRISE.value


def check_max_file_size(user: Optional[User], file_size_bytes: int) -> None:
    """Enforce per-plan maximum file size upload restrictions."""
    if user and getattr(user, "role", None) == "admin":
        return

    plan_key = getattr(user, "plan", "free") if user else "free"
    rules = get_plan_rules(plan_key)
    max_allowed = rules["max_file_size_bytes"]

    if file_size_bytes > max_allowed:
        file_mb = file_size_bytes / MB
        allowed_mb = max_allowed / MB
        if is_enterprise_tier(plan_key):
            detail = (
                f"File size ({file_mb:.1f} MB) exceeds the maximum allowed file size of "
                f"{allowed_mb:.0f} MB for the Enterprise plan (highest subscription tier)."
            )
        else:
            next_tier = get_next_plan_tier(plan_key) or "Pro"
            detail = (
                f"File size ({file_mb:.1f} MB) exceeds your {rules['name']} plan limit "
                f"of {allowed_mb:.0f} MB. Upgrade to {next_tier} to upload larger files."
            )
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=detail,
        )


def check_storage_quota(user: Optional[User], incoming_bytes: int = 0) -> None:
    """Enforce user cloud storage allowance."""
    if not user or getattr(user, "role", None) == "admin" or getattr(user, "is_guest", False):
        return

    rules = get_plan_rules(user.plan)
    storage_limit = rules["storage_bytes"]
    used_bytes = user.storage_used_bytes or 0

    if (used_bytes + incoming_bytes) > storage_limit:
        used_mb = used_bytes / MB
        limit_mb = storage_limit / MB
        if is_enterprise_tier(user.plan):
            detail = (
                f"Storage quota exceeded: You have reached the maximum storage allocation of {limit_mb:.0f} MB "
                f"for the Enterprise plan (highest subscription tier). Please delete unused files."
            )
        else:
            next_tier = get_next_plan_tier(user.plan) or "Pro"
            detail = (
                f"Storage quota exceeded: You have used {used_mb:.1f} MB of your {limit_mb:.0f} MB "
                f"cloud storage limit ({rules['name']} plan). Please delete unused files or upgrade to {next_tier}."
            )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )


def check_conversion_quota(user: Optional[User]) -> None:
    """Enforce monthly document conversion limits with progressive tier recommendations."""
    if user and getattr(user, "role", None) == "admin":
        return

    plan_key = getattr(user, "plan", "free") if user else "free"
    rules = get_plan_rules(plan_key)
    monthly_limit = rules["monthly_conversions"]

    # -1 denotes unlimited
    if monthly_limit == -1:
        return

    used = getattr(user, "conversions_used", 0) if user else 0
    if used >= monthly_limit:
        next_tier = get_next_plan_tier(plan_key) or "Pro"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Monthly conversion limit reached ({used}/{monthly_limit} on {rules['name']} plan). "
                f"Upgrade to {next_tier} to continue converting."
            ),
        )


def check_ai_quota(user: Optional[User], required_credits: int = 1) -> None:
    """Enforce monthly AI credit allowance with progressive tier recommendations."""
    if user and getattr(user, "role", None) == "admin":
        return

    plan_key = getattr(user, "plan", "free") if user else "free"
    rules = get_plan_rules(plan_key)
    ai_limit = rules["ai_requests_per_month"]

    if ai_limit == 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "AI document features (Analyzer, Q&A, Classifier, Invoice AI, Translator) "
                "require AI credits. Upgrade to Student (100 credits/month) or Pro (500 credits/month) to unlock AI."
            ),
        )

    if ai_limit == -1:
        return  # Unlimited

    used = getattr(user, "ai_requests_used", 0) or 0 if user else 0
    remaining = max(0, ai_limit - used)
    if remaining < required_credits:
        next_tier = get_next_plan_tier(plan_key) or "Business"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Insufficient AI credits ({remaining} remaining of {ai_limit} credits on {rules['name']} plan, "
                f"requires {required_credits}). Upgrade to {next_tier} for higher AI credit capacity."
            ),
        )


def check_batch_zip_access(user: Optional[User]) -> None:
    """Enforce access to Batch Zip bulk conversion processing."""
    if user and getattr(user, "role", None) == "admin":
        return

    plan_key = getattr(user, "plan", "free") if user else "free"
    rules = get_plan_rules(plan_key)

    if not rules["batch_zip_processing"]:
        next_tier = get_next_plan_tier(plan_key) or "Student"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Batch Zip Processing is not available on Free tier. "
                f"Upgrade to {next_tier} to process bulk files into ZIP archives."
            ),
        )


def check_rest_api_access(user: Optional[User]) -> None:
    """Enforce access to Developer REST API and Webhooks."""
    if user and getattr(user, "role", None) == "admin":
        return

    plan_key = getattr(user, "plan", "free") if user else "free"
    rules = get_plan_rules(plan_key)

    if not rules["rest_api_access"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "REST API Access and API Key generation require a Pro, Business, or Enterprise plan. "
                "Upgrade to Pro to unlock automated REST API pipelines."
            ),
        )


async def increment_conversions_used(db: AsyncSession, user_id: Optional[str]) -> None:
    """Safely increment the user's monthly conversion counter."""
    if not user_id or user_id.startswith("guest_"):
        return
    try:
        await db.execute(sql_update(User).where(User.id == user_id).values(conversions_used=User.conversions_used + 1))
        await db.flush()
    except Exception:
        pass


def _find_tool_entry(tool_id: str, category: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Lookup tool metadata in dynamic registry supporting canonical IDs and legacy aliases."""
    from app.services.tool_registry import tool_registry

    return tool_registry.get_tool(tool_id, category=category)


def check_tool_operational(user: Optional[User], tool_id: str, category: Optional[str] = None) -> None:
    """Enforce admin-configured disabled/maintenance state without blocking on min_plan upfront."""
    if user and getattr(user, "role", None) == "admin":
        return

    tool = _find_tool_entry(tool_id, category=category)
    if not tool:
        return

    if not tool.get("enabled", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"{tool.get('name', tool_id)} is currently disabled by administrator.",
        )

    if tool.get("maintenance_mode", False):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{tool.get('name', tool_id)} is under maintenance: {tool.get('maintenance_reason', 'Please try again later.')}",
        )


def check_tool_access(user: Optional[User], tool_id: str, category: Optional[str] = None) -> None:
    """
    Enforce dynamic tool-level plan requirement and operational status.
    Configured dynamically by administrators via Tool Management.
    """
    if user and getattr(user, "role", None) == "admin":
        return

    check_tool_operational(user, tool_id, category=category)

    tool = _find_tool_entry(tool_id, category=category)
    if not tool:
        return

    min_plan = (tool.get("min_plan") or "free").lower()
    if min_plan == "free":
        return

    user_plan = (getattr(user, "plan", "free") or "free").lower()
    PLAN_RANKS = {"free": 0, "student": 1, "pro": 2, "paid": 2, "business": 3, "enterprise": 4}
    required_rank = PLAN_RANKS.get(min_plan, 0)
    user_rank = PLAN_RANKS.get(user_plan, 0)

    if user_rank < required_rank:
        plan_display = "Paid (Pro)" if min_plan in ("pro", "paid") else min_plan.capitalize()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Access Restricted: Downloading output from {tool.get('name', tool_id)} requires a {plan_display} subscription or higher. "
                f"Your current plan is {(user_plan or 'free').capitalize()}. Please upgrade your plan to download."
            ),
        )


# ── Role & Subscription-Plan Session Expiry Policy ─────────────────────────────
# Admin accounts hold unlimited non-expiring sessions (revoked only on logout or admin revoke).
# Standard user accounts receive strict session expiry lifetimes scaled by subscription tier.
ADMIN_SESSION_POLICY: Dict[str, Any] = {
    "session_unlimited": True,
    "access_token_ttl_seconds": None,
    "session_ttl_seconds": None,
    "session_label": "Unlimited (Never Expires)",
}

PLAN_SESSION_POLICIES: Dict[str, Dict[str, Any]] = {
    SubscriptionPlan.FREE.value: {
        "session_unlimited": False,
        "access_token_ttl_seconds": 15 * 60,  # 15 minutes
        "session_ttl_seconds": 2 * 3600,  # 2 hours
        "session_label": "2 Hours",
    },
    SubscriptionPlan.STUDENT.value: {
        "session_unlimited": False,
        "access_token_ttl_seconds": 20 * 60,  # 20 minutes
        "session_ttl_seconds": 24 * 3600,  # 24 hours
        "session_label": "24 Hours",
    },
    SubscriptionPlan.PRO.value: {
        "session_unlimited": False,
        "access_token_ttl_seconds": 30 * 60,  # 30 minutes
        "session_ttl_seconds": 7 * 86400,  # 7 days
        "session_label": "7 Days",
    },
    SubscriptionPlan.BUSINESS.value: {
        "session_unlimited": False,
        "access_token_ttl_seconds": 45 * 60,  # 45 minutes
        "session_ttl_seconds": 14 * 86400,  # 14 days
        "session_label": "14 Days",
    },
    SubscriptionPlan.ENTERPRISE.value: {
        "session_unlimited": False,
        "access_token_ttl_seconds": 60 * 60,  # 60 minutes
        "session_ttl_seconds": 30 * 86400,  # 30 days
        "session_label": "30 Days",
    },
}


def get_session_policy(role: Optional[str], plan: Optional[str]) -> Dict[str, Any]:
    """
    Resolve session & token lifetime rules by role and subscription tier.
    Administrators always receive an unlimited, non-expiring session.
    """
    clean_role = (getattr(role, "value", role) or "user").lower()
    if clean_role == "admin":
        return dict(ADMIN_SESSION_POLICY)
    clean_plan = (getattr(plan, "value", plan) or "free").lower()
    policy = PLAN_SESSION_POLICIES.get(clean_plan, PLAN_SESSION_POLICIES[SubscriptionPlan.FREE.value])
    return dict(policy)
