# ADR 0006: CloudEvents v1.0 Event Bus with Redis Pub/Sub

## Deciders
Lead Systems Architect, Backend Platform Team

## Context
Previously, background Celery workers (`pdf_tasks.py`, `batch_tasks.py`) and API endpoints coupled cross-cutting side effects directly inline:
- Calling WebSocket broadcast helpers (`publish_job_progress`) and `dispatch_webhook_task.delay(...)` directly inside database update helpers.
- Publishing raw, schema-less JSON payloads to ad-hoc Redis channels without envelope metadata, trace correlation IDs, or unified subscriber registration.

As the platform adds analytics, audit logging, multi-pod WebSocket fan-out, and webhook integrations, direct point-to-point imports increase coupling and hinder extensibility.

## Decision
We adopt an **Event-Driven Architecture powered by CNCF CloudEvents v1.0 over Redis Pub/Sub (`app/core/event_bus.py`)**:

```mermaid
flowchart LR
    API["FastAPI Routers\n(auth, payments, jobs)"] -->|CloudEvent v1.0| Bus["EventBus\n(app.core.event_bus)"]
    Worker["Celery Workers\n(pdf, batch, media)"] -->|publish_sync| Bus
    Bus -->|Redis PSUBSCRIBE| Pod1["API Pod 1 Listener"]
    Bus -->|Redis PSUBSCRIBE| Pod2["API Pod 2 Listener"]
    Bus -.->|Fallback| Local["In-Process Async/Sync"]
    Pod1 --> WS["WebSocket Fan-Out"]
    Local --> WH["Webhook Task Dispatcher (local scope)"]
    Pod1 --> Obs["Structured Telemetry & Prometheus"]
```

### Key Guarantees
1. **Standardized Envelope**: All domain events carry `specversion="1.0"`, `id`, `source`, `type` (`ai.convertx.*`), `time`, `subject`, `correlation_id`, and structured `data`.
2. **Scoped Delivery (`all` vs `local`)**: Real-time WebSocket fan-out and metrics run across all subscribed API pods (`scope="all"`), while idempotent side-effect enqueuers like developer webhook dispatchers execute once at origin (`scope="local"`) to avoid duplicate deliveries in multi-replica deployments.
3. **Deduplication & Fault Isolation**: A bounded 2,048-ID ring prevents duplicate processing of a node's own Redis Pub/Sub echo, and failing subscribers are isolated and counted in `convertxai_events_failed_total`.
4. **Resilience**: Automatically degrades to in-process dispatch during local development or Redis outages.

## Consequences
- **Positive**: Clean decoupling of producers from downstream consumers, standardized CloudEvents payloads, native Prometheus observability (`/metrics`), and zero changes needed to existing Celery/WebSocket callers.
- **Trade-off**: Events published over Redis Pub/Sub are ephemeral (fire-and-forget at-most-once across offline consumers); durable retries continue to leverage Celery queues + Dead Letter Queues.
