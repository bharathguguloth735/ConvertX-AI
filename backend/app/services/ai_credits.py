"""
ConvertXAI — Process-Based AI Credit & Guest Trial Management Engine

Provides:
1. Per-process AI credit cost definitions across all AI Intelligence tools.
2. Plan-based monthly credit allowances (Free: 20, Student: 100, Pro: 500, Business/Enterprise: Unlimited).
3. One-time guest trial tracking (1 process, or 1 document upload + 1 follow-up Q&A answer)
   before prompting the user to sign in and unlock Free Starter Credits.
4. Structured AppException errors (AI_GUEST_TRIAL_EXHAUSTED, AI_CREDITS_EXHAUSTED)
   carrying full balance, process cost, and upgrade metadata.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import Request, Response
from sqlalchemy import select
from sqlalchemy import update as sql_update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.exceptions import AppException
from app.models import AIRequest, SubscriptionPlan, User
from app.security.plan_limits import get_next_plan_tier, get_plan_rules

logger = logging.getLogger("convertxai.ai_credits")

GUEST_AI_COOKIE_NAME = "convertxai_guest_ai"
GUEST_AI_HEADER_NAME = "X-Guest-AI-Session"
GUEST_TRIAL_STORE_PATH = os.path.join(settings.storage_local_path, "guest_ai_trials.json")
FREE_SIGNUP_CREDITS = 20

# Canonical AI credit costs per process type
AI_PROCESS_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "summarize": {
        "cost": 1,
        "label": "Quick Text Summary",
        "tool_id": "ai-analyzer",
        "phase": "process",
    },
    "summarize_stream": {
        "cost": 1,
        "label": "Streaming Text Summary",
        "tool_id": "ai-analyzer",
        "phase": "process",
    },
    "summarize_file": {
        "cost": 2,
        "label": "Document Analysis & AI Summary",
        "tool_id": "ai-analyzer",
        "phase": "upload",
    },
    "index_document": {
        "cost": 2,
        "label": "Document RAG Indexing",
        "tool_id": "ask-document",
        "phase": "upload",
    },
    "index_bundle": {
        "cost": 3,
        "label": "Multi-Document Bundle Indexing",
        "tool_id": "ask-document",
        "phase": "upload",
    },
    "ask_document": {
        "cost": 1,
        "label": "Document Q&A Answer",
        "tool_id": "ask-document",
        "phase": "question",
    },
    "ask_document_stream": {
        "cost": 1,
        "label": "Streaming Document Q&A Answer",
        "tool_id": "ai-analyzer",
        "phase": "question",
    },
    "extract_invoice": {
        "cost": 2,
        "label": "Invoice Structured Extraction",
        "tool_id": "invoice-ai",
        "phase": "process",
    },
    "analyze_resume": {
        "cost": 2,
        "label": "Resume Neural Analysis",
        "tool_id": "resume-ai",
        "phase": "process",
    },
    "translate": {
        "cost": 1,
        "label": "Text Translation",
        "tool_id": "ai-translate",
        "phase": "process",
    },
    "translate_stream": {
        "cost": 1,
        "label": "Streaming Text Translation",
        "tool_id": "ai-translate",
        "phase": "process",
    },
    "translate_file": {
        "cost": 2,
        "label": "Document Translation",
        "tool_id": "ai-translate",
        "phase": "process",
    },
    "translate_transcript": {
        "cost": 1,
        "label": "Subtitle Transcript Translation",
        "tool_id": "transcribe",
        "phase": "process",
    },
    "classify": {
        "cost": 1,
        "label": "Document Classification",
        "tool_id": "ai-classify",
        "phase": "process",
    },
    "transcribe": {
        "cost": 3,
        "label": "Whisper Audio Transcription",
        "tool_id": "transcribe",
        "phase": "process",
    },
    "chat": {
        "cost": 1,
        "label": "AI Assistant Chat",
        "tool_id": "ai-chat",
        "phase": "process",
    },
    "chat_stream": {
        "cost": 1,
        "label": "Streaming AI Assistant Chat",
        "tool_id": "ai-chat",
        "phase": "process",
    },
}


class AIGuestTrialExhaustedException(AppException):
    """Raised when an anonymous guest completes their 1-time free AI trial and must log in."""

    status_code = 403
    error_code = "AI_GUEST_TRIAL_EXHAUSTED"
    message = (
        "Your 1-time free Guest AI trial is complete. "
        "Sign in or create a free account to claim 20 Free AI Starter Credits."
    )


class AICreditsExhaustedException(AppException):
    """Raised when a signed-in user does not have enough AI credits for the requested process."""

    status_code = 403
    error_code = "AI_CREDITS_EXHAUSTED"
    message = (
        "Insufficient AI credits remaining for this operation. "
        "Please upgrade your subscription plan for additional AI credits."
    )


class AIConsentWithdrawnException(AppException):
    """Raised when a signed-in user has withdrawn AI processing consent under DPDP Act Section 6(4)."""

    status_code = 403
    error_code = "AI_CONSENT_WITHDRAWN"
    message = (
        "AI processing consent is currently withdrawn under DPDP Act Section 6(4). "
        "Re-enable AI Processing consent in Dashboard -> Settings -> Privacy & DPDP Rights to run AI tools."
    )


@dataclass
class GuestTrialState:
    sid: str
    upload_used: bool = False
    questions_used: int = 0
    processes_completed: int = 0
    uploaded_doc_ids: List[str] = field(default_factory=list)
    last_process: Optional[str] = None
    updated_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    @property
    def is_exhausted(self) -> bool:
        return self.processes_completed >= 1 or self.questions_used >= 1

    @property
    def can_ask_trial_question(self) -> bool:
        return self.upload_used and self.questions_used == 0 and self.processes_completed == 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "sid": self.sid,
            "upload_used": self.upload_used,
            "questions_used": self.questions_used,
            "processes_completed": self.processes_completed,
            "uploaded_doc_ids": self.uploaded_doc_ids[-5:],
            "last_process": self.last_process,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "GuestTrialState":
        return cls(
            sid=str(data.get("sid") or f"gt_{uuid.uuid4().hex[:16]}"),
            upload_used=bool(data.get("upload_used", False)),
            questions_used=int(data.get("questions_used", 0) or 0),
            processes_completed=int(data.get("processes_completed", 0) or 0),
            uploaded_doc_ids=[str(d) for d in (data.get("uploaded_doc_ids") or []) if d],
            last_process=data.get("last_process"),
            updated_at=str(data.get("updated_at") or datetime.now(timezone.utc).isoformat()),
        )


_guest_store_lock = threading.Lock()
_guest_store_cache: Optional[Dict[str, Dict[str, Any]]] = None


def _load_guest_store() -> Dict[str, Dict[str, Any]]:
    global _guest_store_cache
    if _guest_store_cache is not None:
        return _guest_store_cache
    loaded: Dict[str, Dict[str, Any]] = {}
    try:
        if os.path.exists(GUEST_TRIAL_STORE_PATH):
            with open(GUEST_TRIAL_STORE_PATH, encoding="utf-8") as fh:
                raw = json.load(fh)
                if isinstance(raw, dict):
                    loaded = raw
    except Exception as exc:
        logger.debug("Could not read guest AI trial store: %s", exc)
    _guest_store_cache = loaded
    return _guest_store_cache


def _save_guest_store() -> None:
    if _guest_store_cache is None:
        return
    try:
        os.makedirs(os.path.dirname(GUEST_TRIAL_STORE_PATH), exist_ok=True)
        # Keep store bounded
        if len(_guest_store_cache) > 5000:
            sorted_keys = sorted(
                _guest_store_cache.keys(),
                key=lambda k: str(_guest_store_cache[k].get("updated_at", "")),
            )
            for stale_key in sorted_keys[: len(sorted_keys) - 3000]:
                _guest_store_cache.pop(stale_key, None)
        with open(GUEST_TRIAL_STORE_PATH, "w", encoding="utf-8") as fh:
            json.dump(_guest_store_cache, fh)
    except Exception as exc:
        logger.debug("Could not persist guest AI trial store: %s", exc)


def reset_guest_trial_store() -> None:
    """Clear in-memory & persisted guest trial records (useful for unit tests)."""
    global _guest_store_cache
    with _guest_store_lock:
        _guest_store_cache = {}
        try:
            if os.path.exists(GUEST_TRIAL_STORE_PATH):
                os.remove(GUEST_TRIAL_STORE_PATH)
        except Exception:
            pass


def _sign_payload(payload_json: str) -> str:
    secret = (settings.app_secret_key or "convertxai-dev-secret").encode("utf-8")
    return hmac.new(secret, payload_json.encode("utf-8"), hashlib.sha256).hexdigest()


def encode_guest_trial_token(state: GuestTrialState) -> str:
    import base64

    payload_json = json.dumps(state.to_dict(), separators=(",", ":"), sort_keys=True)
    b64 = base64.urlsafe_b64encode(payload_json.encode("utf-8")).decode("ascii")
    sig = _sign_payload(payload_json)
    return f"{b64}.{sig}"


def decode_guest_trial_token(token: Optional[str]) -> Optional[GuestTrialState]:
    import base64

    if not token or "." not in token:
        return None
    try:
        b64, sig = token.rsplit(".", 1)
        payload_json = base64.urlsafe_b64decode(b64.encode("ascii")).decode("utf-8")
        expected = _sign_payload(payload_json)
        if not hmac.compare_digest(expected, sig):
            return None
        data = json.loads(payload_json)
        if not isinstance(data, dict):
            return None
        return GuestTrialState.from_dict(data)
    except Exception:
        return None


def _get_guest_ip_key(request: Optional[Request]) -> Optional[str]:
    if not request or getattr(settings, "testing", False):
        return None
    from app.security.rate_limiter import extract_client_ip

    ip = extract_client_ip(request)
    if not ip or ip == "unknown":
        return None
    return f"ip:{ip}"


def get_guest_trial_state(request: Optional[Request] = None) -> GuestTrialState:
    """Resolve current guest trial state from signed header/cookie and server store."""
    token = None
    if request:
        token = request.headers.get(GUEST_AI_HEADER_NAME) or request.cookies.get(GUEST_AI_COOKIE_NAME)

    decoded = decode_guest_trial_token(token)
    with _guest_store_lock:
        store = _load_guest_store()
        if decoded:
            stored = store.get(decoded.sid)
            if stored:
                server_state = GuestTrialState.from_dict(stored)
                # Merge monotonically so replaying an older token cannot regain free uses
                merged = GuestTrialState(
                    sid=decoded.sid,
                    upload_used=decoded.upload_used or server_state.upload_used,
                    questions_used=max(decoded.questions_used, server_state.questions_used),
                    processes_completed=max(decoded.processes_completed, server_state.processes_completed),
                    uploaded_doc_ids=list(dict.fromkeys([*server_state.uploaded_doc_ids, *decoded.uploaded_doc_ids])),
                    last_process=server_state.last_process or decoded.last_process,
                    updated_at=server_state.updated_at or decoded.updated_at,
                )
                return merged
            return decoded

        ip_key = _get_guest_ip_key(request)
        if ip_key and ip_key in store:
            return GuestTrialState.from_dict(store[ip_key])

    return GuestTrialState(sid=f"gt_{uuid.uuid4().hex[:16]}")


def persist_guest_trial_state(
    state: GuestTrialState,
    request: Optional[Request] = None,
    response: Optional[Response] = None,
) -> str:
    """Save updated guest trial state to store and attach signed cookie/header if response supplied."""
    state.updated_at = datetime.now(timezone.utc).isoformat()
    with _guest_store_lock:
        store = _load_guest_store()
        store[state.sid] = state.to_dict()
        ip_key = _get_guest_ip_key(request)
        if ip_key:
            store[ip_key] = state.to_dict()
        _save_guest_store()

    token = encode_guest_trial_token(state)
    if response is not None:
        response.headers[GUEST_AI_HEADER_NAME] = token
        response.set_cookie(
            key=GUEST_AI_COOKIE_NAME,
            value=token,
            httponly=False,
            secure=settings.is_production,
            samesite="lax",
            max_age=7 * 86400,
            path="/",
        )
    return token


def is_guest_user(user: Optional[User]) -> bool:
    """Determine whether a User entity represents an unauthenticated/ephemeral guest."""
    if user is None:
        return True
    uid = str(getattr(user, "id", "") or "")
    email = str(getattr(user, "email", "") or "")
    return bool(getattr(user, "is_guest", False)) or uid.startswith("guest_") or email.endswith("@guest.convertxai.ai")


def get_process_meta(process_type: str) -> Dict[str, Any]:
    """Retrieve credit cost, label, tool ID, and phase metadata for an AI operation."""
    return AI_PROCESS_DEFINITIONS.get(
        process_type,
        {
            "cost": 1,
            "label": process_type.replace("_", " ").title(),
            "tool_id": "ai-analyzer",
            "phase": "process",
        },
    )


def get_credit_summary(
    user: Optional[User],
    guest_state: Optional[GuestTrialState] = None,
    guest_token: Optional[str] = None,
) -> Dict[str, Any]:
    """Build normalized AI credit summary ticket for UI displays & API responses."""
    guest_mode = is_guest_user(user)
    if guest_mode:
        gs = guest_state or GuestTrialState(sid=f"gt_{uuid.uuid4().hex[:16]}")
        used_trials = 1 if (gs.is_exhausted or gs.upload_used) else 0
        # Upload + Q&A means remaining=1 until question/single process completes,
        # while upload_used signals whether the 1-time upload slot is consumed.
        remaining_trials = 0 if gs.is_exhausted else 1
        return {
            "is_authenticated": False,
            "is_guest": True,
            "plan": "guest",
            "plan_name": "Guest Trial",
            "is_unlimited": False,
            "credits_used": used_trials,
            "credits_limit": 1,
            "credits_remaining": remaining_trials,
            "free_credits_on_signup": FREE_SIGNUP_CREDITS,
            "guest_trial": {
                "limit": 1,
                "used": 1 if gs.is_exhausted else 0,
                "remaining": remaining_trials,
                "upload_used": gs.upload_used,
                "questions_used": gs.questions_used,
                "can_ask_trial_question": gs.can_ask_trial_question,
                "exhausted": gs.is_exhausted,
                "session_token": guest_token or encode_guest_trial_token(gs),
            },
            "process_costs": {k: v["cost"] for k, v in AI_PROCESS_DEFINITIONS.items()},
        }

    is_admin = getattr(user, "role", None) == "admin"
    plan_key = (getattr(user, "plan", SubscriptionPlan.FREE.value) or "free").lower()
    if hasattr(plan_key, "value"):
        plan_key = plan_key.value
    rules = get_plan_rules(plan_key)
    limit = -1 if is_admin else int(rules.get("ai_requests_per_month", 20))
    used = int(getattr(user, "ai_requests_used", 0) or 0)
    is_unlimited = limit == -1
    remaining = -1 if is_unlimited else max(0, limit - used)
    next_tier = get_next_plan_tier(plan_key)

    return {
        "is_authenticated": True,
        "is_guest": False,
        "plan": plan_key,
        "plan_name": "Admin" if is_admin else rules.get("name", "Free"),
        "is_unlimited": is_unlimited,
        "credits_used": used,
        "credits_limit": limit,
        "credits_remaining": remaining,
        "next_recommended_plan": next_tier.lower() if next_tier else None,
        "free_credits_on_signup": FREE_SIGNUP_CREDITS,
        "guest_trial": {
            "limit": 1,
            "used": 0,
            "remaining": 1,
            "upload_used": False,
            "questions_used": 0,
            "can_ask_trial_question": False,
            "exhausted": False,
        },
        "process_costs": {k: v["cost"] for k, v in AI_PROCESS_DEFINITIONS.items()},
    }


def authorize_ai_process(
    user: Optional[User],
    process_type: str,
    request: Optional[Request] = None,
) -> tuple[Dict[str, Any], Optional[GuestTrialState]]:
    """
    Validate that the current user (authenticated or guest) is permitted to run `process_type`.

    Returns `(process_meta, guest_state)`.
    Raises `AIGuestTrialExhaustedException` or `AICreditsExhaustedException` if denied.
    """
    meta = get_process_meta(process_type)
    cost = int(meta["cost"])
    label = meta["label"]
    phase = meta["phase"]

    if is_guest_user(user):
        gs = get_guest_trial_state(request)
        if gs.is_exhausted:
            raise AIGuestTrialExhaustedException(
                message=(
                    "Your 1-time free Guest AI trial is complete. "
                    f"Sign in or create a free account to receive {FREE_SIGNUP_CREDITS} Free AI Starter Credits."
                ),
                details={
                    "requires_login": True,
                    "free_credits_on_signup": FREE_SIGNUP_CREDITS,
                    "process": process_type,
                    "process_label": label,
                    "process_cost": cost,
                    "guest_trial_used": 1,
                    "guest_trial_limit": 1,
                    "upload_used": gs.upload_used,
                    "questions_used": gs.questions_used,
                },
            )

        if phase == "upload":
            if gs.upload_used:
                raise AIGuestTrialExhaustedException(
                    message=(
                        "Your 1-time free Guest upload/indexing trial has already been used. "
                        f"Log in or sign up free to get {FREE_SIGNUP_CREDITS} AI Credits for unlimited document uploads within your credit limit."
                    ),
                    details={
                        "requires_login": True,
                        "free_credits_on_signup": FREE_SIGNUP_CREDITS,
                        "process": process_type,
                        "process_label": label,
                        "process_cost": cost,
                        "guest_trial_used": 1,
                        "guest_trial_limit": 1,
                        "upload_used": True,
                        "questions_used": gs.questions_used,
                    },
                )
        elif phase == "question":
            if gs.questions_used >= 1:
                raise AIGuestTrialExhaustedException(
                    message=(
                        "Your 1-time free Guest Q&A answer has already been used. "
                        f"Log in or create a free account to get {FREE_SIGNUP_CREDITS} Free AI Starter Credits and continue asking follow-up questions."
                    ),
                    details={
                        "requires_login": True,
                        "free_credits_on_signup": FREE_SIGNUP_CREDITS,
                        "process": process_type,
                        "process_label": label,
                        "process_cost": cost,
                        "guest_trial_used": 1,
                        "guest_trial_limit": 1,
                        "upload_used": gs.upload_used,
                        "questions_used": gs.questions_used,
                    },
                )
        else:  # single-step "process"
            if gs.upload_used or gs.processes_completed >= 1:
                raise AIGuestTrialExhaustedException(
                    message=(
                        "Your 1-time free Guest AI trial process is complete. "
                        f"Log in or register free to claim {FREE_SIGNUP_CREDITS} Free AI Starter Credits with per-process tracking."
                    ),
                    details={
                        "requires_login": True,
                        "free_credits_on_signup": FREE_SIGNUP_CREDITS,
                        "process": process_type,
                        "process_label": label,
                        "process_cost": cost,
                        "guest_trial_used": 1,
                        "guest_trial_limit": 1,
                        "upload_used": gs.upload_used,
                        "questions_used": gs.questions_used,
                    },
                )

        return meta, gs

    # DPDP Act Section 6(4) — Respect explicit AI processing consent withdrawal ("Permission Wapas")
    if user is not None and getattr(user, "ai_processing_consent", True) is False:
        raise AIConsentWithdrawnException(
            details={
                "requires_consent": True,
                "process": process_type,
                "process_label": label,
                "settings_path": "/dashboard/settings",
                "grievance_email": "grievance@ConvertXAI.com",
            }
        )

    # Authenticated user enforcement
    if getattr(user, "role", None) == "admin":
        return meta, None

    plan_key = (getattr(user, "plan", SubscriptionPlan.FREE.value) or "free").lower()
    if hasattr(plan_key, "value"):
        plan_key = plan_key.value
    rules = get_plan_rules(plan_key)
    credit_limit = int(rules.get("ai_requests_per_month", 20))

    if credit_limit == -1:
        return meta, None

    used = int(getattr(user, "ai_requests_used", 0) or 0)
    remaining = max(0, credit_limit - used)

    if credit_limit == 0 or remaining < cost:
        next_tier = get_next_plan_tier(plan_key) or "Pro"
        raise AICreditsExhaustedException(
            message=(
                f"Not enough AI credits for {label} (requires {cost} credit{'s' if cost != 1 else ''}, "
                f"{remaining} remaining of {credit_limit} on {rules['name']} plan). "
                f"Upgrade to {next_tier} to continue using AI Intelligence tools."
            ),
            details={
                "requires_upgrade": True,
                "process": process_type,
                "process_label": label,
                "required_credits": cost,
                "credits_used": used,
                "credits_limit": credit_limit,
                "credits_remaining": remaining,
                "current_plan": plan_key,
                "recommended_plan": next_tier.lower(),
            },
        )

    return meta, None


def attach_credit_headers(
    response: Optional[Response],
    summary: Dict[str, Any],
    process_cost: int = 0,
    guest_token: Optional[str] = None,
) -> None:
    """Attach live AI credit tracking headers to HTTP responses."""
    if response is None:
        return
    if guest_token:
        response.headers[GUEST_AI_HEADER_NAME] = guest_token
    response.headers["X-AI-Credits-Used"] = str(summary.get("credits_used", 0))
    response.headers["X-AI-Credits-Limit"] = str(summary.get("credits_limit", 0))
    response.headers["X-AI-Credits-Remaining"] = str(summary.get("credits_remaining", 0))
    response.headers["X-AI-Credit-Cost"] = str(process_cost)


def attach_streaming_credit_cookies(
    streaming_response: Response,
    user: Optional[User],
    guest_state: Optional[GuestTrialState],
    request: Optional[Request] = None,
) -> None:
    """Attach guest session token header/cookie on SSE StreamingResponse headers."""
    if is_guest_user(user):
        gs = guest_state or get_guest_trial_state(request)
        token = persist_guest_trial_state(gs, request=request, response=streaming_response)
        streaming_response.headers[GUEST_AI_HEADER_NAME] = token


async def record_ai_process_usage(
    db: Optional[AsyncSession],
    user: Optional[User],
    process_type: str,
    *,
    request: Optional[Request] = None,
    response: Optional[Response] = None,
    guest_state: Optional[GuestTrialState] = None,
    document_id: Optional[str] = None,
    prompt_preview: str = "",
    response_preview: str = "",
    log_ai_request: bool = True,
) -> Dict[str, Any]:
    """
    Deduct exact process credit cost (or consume guest trial phase) and log AIRequest ledger entry.
    Returns updated credit summary ticket.
    """
    meta = get_process_meta(process_type)
    cost = int(meta["cost"])
    phase = meta["phase"]

    if is_guest_user(user):
        gs = guest_state or get_guest_trial_state(request)
        gs.last_process = process_type
        if document_id and document_id not in gs.uploaded_doc_ids:
            gs.uploaded_doc_ids.append(document_id)

        if phase == "upload":
            gs.upload_used = True
        elif phase == "question":
            gs.questions_used = max(1, gs.questions_used + 1)
            gs.processes_completed = max(1, gs.processes_completed + 1)
        else:
            gs.processes_completed = max(1, gs.processes_completed + 1)
            gs.upload_used = True

        token = persist_guest_trial_state(gs, request=request, response=response)
        summary = get_credit_summary(user, guest_state=gs, guest_token=token)
        attach_credit_headers(response, summary, process_cost=cost, guest_token=token)
        return summary

    # Authenticated user credit deduction
    if user is not None:
        user_id = user.id
        plan_snapshot = getattr(user, "plan", SubscriptionPlan.FREE.value)
        role_snapshot = getattr(user, "role", "user")
        current_used = int(getattr(user, "ai_requests_used", 0) or 0)
        new_used = current_used + cost
        user.ai_requests_used = new_used
        if db is not None:
            try:
                if log_ai_request:
                    db.add(
                        AIRequest(
                            id=str(uuid.uuid4()),
                            user_id=user_id,
                            file_id=document_id,
                            request_type=f"{process_type}:{cost}cr",
                            prompt=(prompt_preview or meta["label"])[:2000],
                            response=(response_preview or f"Consumed {cost} AI credits")[:2000],
                        )
                    )
                await db.execute(
                    sql_update(User)
                    .where(User.id == user_id)
                    .values(ai_requests_used=new_used)
                    .execution_options(synchronize_session=False)
                )
                await db.flush()
            except Exception as exc:
                logger.debug("Non-fatal AI credit flush error: %s", exc)

        # Build summary from non-expired snapshot so async SQLAlchemy never triggers MissingGreenlet
        snapshot_user = User(
            id=user_id,
            email=f"{user_id}@snapshot",
            username=user_id,
            hashed_password="",
            role=role_snapshot,
            plan=plan_snapshot,
            ai_requests_used=new_used,
        )
        summary = get_credit_summary(snapshot_user)
    else:
        summary = get_credit_summary(None)

    attach_credit_headers(response, summary, process_cost=cost)
    return summary


async def record_ai_process_usage_detached(
    user_id: str,
    process_type: str,
    *,
    request: Optional[Request] = None,
    guest_state: Optional[GuestTrialState] = None,
    document_id: Optional[str] = None,
    prompt_preview: str = "",
    response_preview: str = "",
) -> Dict[str, Any]:
    """
    Detached session version for SSE StreamingResponse generators where request DB session closes early.
    """
    from app.database import AsyncSessionLocal

    meta = get_process_meta(process_type)
    cost = int(meta["cost"])
    phase = meta["phase"]

    if str(user_id).startswith("guest_"):
        gs = guest_state or get_guest_trial_state(request)
        gs.last_process = process_type
        if document_id and document_id not in gs.uploaded_doc_ids:
            gs.uploaded_doc_ids.append(document_id)
        if phase == "upload":
            gs.upload_used = True
        elif phase == "question":
            gs.questions_used = max(1, gs.questions_used + 1)
            gs.processes_completed = max(1, gs.processes_completed + 1)
        else:
            gs.processes_completed = max(1, gs.processes_completed + 1)
            gs.upload_used = True
        token = persist_guest_trial_state(gs, request=request, response=None)
        return get_credit_summary(None, guest_state=gs, guest_token=token)

    try:
        async with AsyncSessionLocal() as session:
            u_res = await session.execute(select(User).where(User.id == user_id))
            u = u_res.scalar_one_or_none()
            ai_req = AIRequest(
                id=str(uuid.uuid4()),
                user_id=user_id,
                file_id=document_id,
                request_type=f"{process_type}:{cost}cr",
                prompt=(prompt_preview or meta["label"])[:2000],
                response=(response_preview or "")[:2000],
            )
            session.add(ai_req)
            if u is not None:
                u.ai_requests_used = int(getattr(u, "ai_requests_used", 0) or 0) + cost
            await session.commit()
            if u is not None:
                return get_credit_summary(u)
    except Exception as exc:
        logger.debug("Detached AI credit recording failed: %s", exc)

    return {}


def parse_request_cost(request_type: Optional[str]) -> tuple[str, int]:
    """Extract clean process name and credit cost from an AIRequest.request_type string."""
    raw = str(request_type or "ai_process")
    if ":" in raw and raw.endswith("cr"):
        base, cost_part = raw.rsplit(":", 1)
        try:
            return base, int(cost_part[:-2])
        except ValueError:
            pass
    # Fallback lookup for historical rows
    meta = get_process_meta(raw)
    return raw, int(meta["cost"])
