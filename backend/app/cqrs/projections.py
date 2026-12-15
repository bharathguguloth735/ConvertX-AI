"""
ConvertXAI — CQRS Projections & Deterministic Event Folding
Transforms immutable domain events into materialized read-side projections
and reconstructs current aggregate state by replaying event streams.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any, Dict, Tuple


def apply_domain_event(
    current_state: Dict[str, Any],
    event_type: str,
    payload: Dict[str, Any],
    stream_version: int,
    occurred_at_iso: str,
) -> Dict[str, Any]:
    """
    Pure deterministic reducer: fold a single domain event onto aggregate state.
    Enables full point-in-time state reconstruction from the append-only event log.
    """
    state = deepcopy(current_state) if current_state else {}
    state["version"] = stream_version
    state["last_event_type"] = event_type
    state["updated_at"] = occurred_at_iso

    if event_type == "PaymentRecorded":
        state.update(
            {
                "status": "succeeded",
                "user_id": payload.get("user_id"),
                "plan": payload.get("plan"),
                "amount": payload.get("amount"),
                "currency": payload.get("currency", "INR"),
                "payment_method": payload.get("payment_method"),
                "gateway": payload.get("gateway"),
                "transaction_id": payload.get("transaction_id"),
                "order_id": payload.get("order_id"),
                "refunded_amount": 0.0,
            }
        )
    elif event_type == "PaymentRefunded":
        prev_refunded = float(state.get("refunded_amount", 0.0) or 0.0)
        refund_amt = float(payload.get("refund_amount", 0.0) or 0.0)
        state.update(
            {
                "status": "refunded",
                "refunded_amount": round(prev_refunded + refund_amt, 2),
                "refund_channel": payload.get("refund_channel"),
                "external_refund_id": payload.get("external_refund_id"),
                "refund_reason": payload.get("refund_reason"),
                "user_downgraded": bool(payload.get("user_downgraded", False)),
            }
        )
    elif event_type == "UserPlanChanged":
        state["plan"] = payload.get("new_plan")
        state["previous_plan"] = payload.get("previous_plan")
        state["changed_by"] = payload.get("changed_by")
    elif event_type == "UserActivationChanged":
        state["is_active"] = bool(payload.get("is_active", True))
        state["changed_by"] = payload.get("changed_by")
    elif event_type == "PasswordResetCompleted":
        state["last_password_reset_at"] = occurred_at_iso
        state["sessions_revoked"] = True
    elif event_type == "SessionRevoked":
        revoked = list(state.get("revoked_sessions", []))
        sid = payload.get("session_id")
        if sid and sid not in revoked:
            revoked.append(sid)
        state["revoked_sessions"] = revoked[-50:]
        state["last_revoked_session_id"] = sid
    elif event_type == "IPBanned":
        state.update(
            {
                "is_banned": True,
                "reason": payload.get("reason"),
                "banned_by": payload.get("banned_by"),
            }
        )
    elif event_type == "IPUnbanned":
        state.update(
            {
                "is_banned": False,
                "unbanned_by": payload.get("unbanned_by"),
            }
        )
    elif event_type == "StudentVerificationReviewed":
        state.update(
            {
                "verification_status": payload.get("status"),
                "action": payload.get("action"),
                "reviewed_by": payload.get("reviewed_by"),
                "reason": payload.get("reason"),
            }
        )
    elif event_type == "GdprAccountErasureRequested":
        state.update(
            {
                "erasure_status": "scheduled",
                "reason": payload.get("reason"),
                "requested_at": occurred_at_iso,
            }
        )
    elif event_type == "GdprAccountErasureCompleted":
        state.update(
            {
                "erasure_status": "completed",
                "anonymized": True,
                "completed_at": occurred_at_iso,
            }
        )
    elif event_type == "SystemSettingsUpdated":
        settings_map = dict(state.get("settings", {}))
        settings_map.update(payload.get("settings") or {})
        state["settings"] = settings_map
    elif event_type == "ToolConfigUpdated":
        state["tool_id"] = payload.get("tool_id")
        state["last_updates"] = payload.get("updates")
    else:
        for key, value in payload.items():
            state[key] = value

    return state


def describe_domain_event(
    event_type: str,
    aggregate_type: str,
    aggregate_id: str,
    payload: Dict[str, Any],
) -> Tuple[str, str]:
    """Return `(severity, concise_summary)` for CQRS read-side audit projection."""
    if event_type == "PaymentRecorded":
        amt = payload.get("amount", 0)
        cur = payload.get("currency", "INR")
        plan = payload.get("plan", "unknown")
        return ("info", f"Payment recorded for {plan} ({cur} {amt}) [agg={aggregate_id}]")

    if event_type == "PaymentRefunded":
        amt = payload.get("refund_amount", 0)
        channel = payload.get("refund_channel", "gateway_api")
        return ("warning", f"Refund processed ({amt}) via {channel} for txn {aggregate_id}")

    if event_type == "UserPlanChanged":
        return ("info", f"User {aggregate_id} plan changed to {payload.get('new_plan')}")

    if event_type == "UserActivationChanged":
        status = "activated" if payload.get("is_active") else "deactivated"
        sev = "info" if payload.get("is_active") else "warning"
        return (sev, f"User {aggregate_id} account {status}")

    if event_type == "PasswordResetCompleted":
        return ("warning", f"Single-use password reset completed for user {aggregate_id}")

    if event_type == "SessionRevoked":
        return ("warning", f"Session {payload.get('session_id')} revoked for user {aggregate_id}")

    if event_type == "IPBanned":
        return ("critical", f"IP {aggregate_id} banned: {payload.get('reason') or 'abuse'}")

    if event_type == "IPUnbanned":
        return ("info", f"IP {aggregate_id} unbanned")

    if event_type == "StudentVerificationReviewed":
        return ("info", f"Student verification {aggregate_id} {payload.get('action')}")

    if event_type in ("GdprAccountErasureRequested", "GdprAccountErasureCompleted"):
        return ("critical", f"GDPR erasure event ({event_type}) for user {aggregate_id}")

    if event_type in ("SystemSettingsUpdated", "ToolConfigUpdated"):
        return ("warning", f"Admin configuration changed ({event_type}) on {aggregate_id}")

    return ("info", f"{event_type} on {aggregate_type}:{aggregate_id}")
