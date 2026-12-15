"""
ConvertXAI — CQRS Write-Side Commands & Command Bus
Defines strongly typed, immutable domain commands for audit-critical operations
and routes them through registered CommandHandlers backed by the EventStore.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, Optional, Type, TypeVar

from sqlalchemy.ext.asyncio import AsyncSession

from app.cqrs.event_store import event_store
from app.models.event_store import DomainEventRecord

logger = logging.getLogger("convertxai.cqrs.commands")


@dataclass(frozen=True)
class AuditCommand:
    """Base immutable write-side command for audit-critical operations."""

    actor_id: Optional[str] = None
    correlation_id: Optional[str] = None
    idempotency_key: Optional[str] = None
    expected_version: Optional[int] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class RecordPaymentAuditCommand(AuditCommand):
    transaction_id: str = ""
    order_id: str = ""
    user_id: str = ""
    plan: str = ""
    amount: float = 0.0
    currency: str = "INR"
    payment_method: str = ""
    gateway: str = "razorpay"


@dataclass(frozen=True)
class RefundPaymentAuditCommand(AuditCommand):
    transaction_id: str = ""
    user_id: str = ""
    refund_amount: float = 0.0
    currency: str = "INR"
    refund_channel: str = "gateway_api"
    external_refund_id: str = ""
    refund_reason: str = ""
    user_downgraded: bool = False


@dataclass(frozen=True)
class ChangeUserPlanCommand(AuditCommand):
    target_user_id: str = ""
    new_plan: str = ""
    previous_plan: Optional[str] = None


@dataclass(frozen=True)
class ToggleUserActivationCommand(AuditCommand):
    target_user_id: str = ""
    is_active: bool = True


@dataclass(frozen=True)
class RecordSecurityEventCommand(AuditCommand):
    aggregate_id: str = ""
    event_type: str = "SecurityEventRecorded"
    payload: Dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class ReviewStudentVerificationCommand(AuditCommand):
    verification_id: str = ""
    user_id: str = ""
    action: str = ""
    status: str = ""
    reason: Optional[str] = None


@dataclass(frozen=True)
class RecordGdprErasureCommand(AuditCommand):
    target_user_id: str = ""
    stage: str = "requested"  # "requested" | "completed"
    reason: Optional[str] = None


@dataclass(frozen=True)
class RecordAdminConfigAuditCommand(AuditCommand):
    aggregate_id: str = ""
    event_type: str = "SystemSettingsUpdated"
    payload: Dict[str, Any] = field(default_factory=dict)


C = TypeVar("C", bound=AuditCommand)
CommandHandler = Callable[[Any, AsyncSession], Awaitable[DomainEventRecord]]


class CommandBus:
    """Dispatches write-side CQRS commands to their authoritative handlers."""

    def __init__(self) -> None:
        self._handlers: Dict[Type[AuditCommand], CommandHandler] = {}

    def register(self, command_type: Type[C], handler: CommandHandler) -> None:
        self._handlers[command_type] = handler

    async def dispatch(self, command: AuditCommand, db: AsyncSession) -> DomainEventRecord:
        handler = self._handlers.get(type(command))
        if handler is None:
            raise ValueError(f"No command handler registered for {type(command).__name__}")
        record = await handler(command, db)
        _emit_cloudevent_nonfatal(record)
        return record


def _emit_cloudevent_nonfatal(record: DomainEventRecord) -> None:
    """Bridge newly persisted domain events onto the CloudEvents EventBus."""
    try:
        from app.core.event_bus import CloudEvent, event_bus

        event_bus.publish_sync(
            CloudEvent(
                source="/convertxai/cqrs/command-bus",
                type=f"ai.convertx.audit.{record.aggregate_type}.{record.event_type}",
                subject=record.aggregate_id,
                correlation_id=record.correlation_id,
                data={
                    "event_id": record.id,
                    "sequence_no": record.sequence_no,
                    "stream_version": record.stream_version,
                    "actor_id": record.actor_id,
                    "event_hash": record.event_hash,
                    "skip_webhook": True,
                },
            )
        )
    except Exception:
        pass


# ── Command Handlers ──────────────────────────────────────────────────────────


async def _handle_record_payment(cmd: RecordPaymentAuditCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="payment",
        aggregate_id=cmd.transaction_id,
        event_type="PaymentRecorded",
        actor_id=cmd.actor_id or cmd.user_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "transaction_id": cmd.transaction_id,
            "order_id": cmd.order_id,
            "user_id": cmd.user_id,
            "plan": cmd.plan,
            "amount": cmd.amount,
            "currency": cmd.currency,
            "payment_method": cmd.payment_method,
            "gateway": cmd.gateway,
        },
    )


async def _handle_refund_payment(cmd: RefundPaymentAuditCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="payment",
        aggregate_id=cmd.transaction_id,
        event_type="PaymentRefunded",
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "transaction_id": cmd.transaction_id,
            "user_id": cmd.user_id,
            "refund_amount": cmd.refund_amount,
            "currency": cmd.currency,
            "refund_channel": cmd.refund_channel,
            "external_refund_id": cmd.external_refund_id,
            "refund_reason": cmd.refund_reason,
            "user_downgraded": cmd.user_downgraded,
        },
    )


async def _handle_change_user_plan(cmd: ChangeUserPlanCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="user_account",
        aggregate_id=cmd.target_user_id,
        event_type="UserPlanChanged",
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "target_user_id": cmd.target_user_id,
            "new_plan": cmd.new_plan,
            "previous_plan": cmd.previous_plan,
            "changed_by": cmd.actor_id,
        },
    )


async def _handle_toggle_user_activation(cmd: ToggleUserActivationCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="user_account",
        aggregate_id=cmd.target_user_id,
        event_type="UserActivationChanged",
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "target_user_id": cmd.target_user_id,
            "is_active": cmd.is_active,
            "changed_by": cmd.actor_id,
        },
    )


async def _handle_security_event(cmd: RecordSecurityEventCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="security",
        aggregate_id=cmd.aggregate_id,
        event_type=cmd.event_type,
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload=dict(cmd.payload),
    )


async def _handle_student_review(cmd: ReviewStudentVerificationCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="student_verification",
        aggregate_id=cmd.verification_id,
        event_type="StudentVerificationReviewed",
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "verification_id": cmd.verification_id,
            "user_id": cmd.user_id,
            "action": cmd.action,
            "status": cmd.status,
            "reviewed_by": cmd.actor_id,
            "reason": cmd.reason,
        },
    )


async def _handle_gdpr_erasure(cmd: RecordGdprErasureCommand, db: AsyncSession) -> DomainEventRecord:
    event_type = "GdprAccountErasureCompleted" if cmd.stage == "completed" else "GdprAccountErasureRequested"
    return await event_store.append_event(
        db,
        aggregate_type="gdpr",
        aggregate_id=cmd.target_user_id,
        event_type=event_type,
        actor_id=cmd.actor_id or cmd.target_user_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload={
            "user_id": cmd.target_user_id,
            "stage": cmd.stage,
            "reason": cmd.reason,
        },
    )


async def _handle_admin_config(cmd: RecordAdminConfigAuditCommand, db: AsyncSession) -> DomainEventRecord:
    return await event_store.append_event(
        db,
        aggregate_type="admin_config",
        aggregate_id=cmd.aggregate_id,
        event_type=cmd.event_type,
        actor_id=cmd.actor_id,
        correlation_id=cmd.correlation_id,
        idempotency_key=cmd.idempotency_key,
        expected_version=cmd.expected_version,
        metadata=cmd.metadata,
        payload=dict(cmd.payload),
    )


command_bus = CommandBus()
command_bus.register(RecordPaymentAuditCommand, _handle_record_payment)
command_bus.register(RefundPaymentAuditCommand, _handle_refund_payment)
command_bus.register(ChangeUserPlanCommand, _handle_change_user_plan)
command_bus.register(ToggleUserActivationCommand, _handle_toggle_user_activation)
command_bus.register(RecordSecurityEventCommand, _handle_security_event)
command_bus.register(ReviewStudentVerificationCommand, _handle_student_review)
command_bus.register(RecordGdprErasureCommand, _handle_gdpr_erasure)
command_bus.register(RecordAdminConfigAuditCommand, _handle_admin_config)


async def dispatch_audit_command_best_effort(
    command: AuditCommand,
    db: Optional[AsyncSession],
) -> Optional[DomainEventRecord]:
    """
    Dispatch an audit command onto the CQRS CommandBus using the active DB session.
    Safely skips if `db` is a mock or unavailable in isolated unit tests.
    """
    if db is None or not isinstance(db, AsyncSession):
        return None
    try:
        return await command_bus.dispatch(command, db)
    except Exception as exc:
        logger.warning("CQRS audit command dispatch notice (%s): %s", type(command).__name__, exc)
        return None
