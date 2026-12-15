"""ConvertXAI — CQRS & Event Sourcing Package."""

from app.cqrs.commands import (
    AuditCommand,
    ChangeUserPlanCommand,
    CommandBus,
    RecordAdminConfigAuditCommand,
    RecordGdprErasureCommand,
    RecordPaymentAuditCommand,
    RecordSecurityEventCommand,
    RefundPaymentAuditCommand,
    ReviewStudentVerificationCommand,
    ToggleUserActivationCommand,
    command_bus,
    dispatch_audit_command_best_effort,
)
from app.cqrs.event_store import (
    GENESIS_HASH,
    ConcurrencyConflictError,
    EventStore,
    compute_event_hash,
    event_store,
)
from app.cqrs.projections import apply_domain_event, describe_domain_event
from app.cqrs.queries import (
    AuditQuery,
    GetAggregateStateQuery,
    GetAuditProjectionStatsQuery,
    GetAuditTimelineQuery,
    QueryBus,
    VerifyAuditIntegrityQuery,
    query_bus,
)

__all__ = [
    "AuditCommand",
    "AuditQuery",
    "ChangeUserPlanCommand",
    "CommandBus",
    "ConcurrencyConflictError",
    "EventStore",
    "GENESIS_HASH",
    "GetAggregateStateQuery",
    "GetAuditProjectionStatsQuery",
    "GetAuditTimelineQuery",
    "QueryBus",
    "RecordAdminConfigAuditCommand",
    "RecordGdprErasureCommand",
    "RecordPaymentAuditCommand",
    "RecordSecurityEventCommand",
    "RefundPaymentAuditCommand",
    "ReviewStudentVerificationCommand",
    "ToggleUserActivationCommand",
    "VerifyAuditIntegrityQuery",
    "apply_domain_event",
    "command_bus",
    "compute_event_hash",
    "describe_domain_event",
    "dispatch_audit_command_best_effort",
    "event_store",
    "query_bus",
]
