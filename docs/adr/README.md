# 🏛️ ConvertX AI — Architecture Decision Records (ADRs)

Architecture Decision Records (ADRs) capture critical architectural and design choices made throughout the evolution of the ConvertX AI platform, including the context, evaluated alternatives, consequences, and compliance guarantees.

## Index of Architecture Decision Records

| ADR | Title | Status | Date | Core Domain |
|---|---|:---:|:---:|---|
| [ADR 0001](0001-polyglot-persistence-strategy.md) | **Polyglot Persistence Strategy** | Accepted | 2026-11-22 | Data Architecture |
| [ADR 0002](0002-multi-provider-ai-cascade-with-circuit-breakers.md) | **Multi-Provider AI Cascade with Circuit Breakers** | Accepted | 2026-11-22 | AI / ML Engineering |
| [ADR 0003](0003-envelope-encryption-with-ephemeral-deks.md) | **Envelope Encryption with Ephemeral DEKs** | Accepted | 2026-11-22 | Cryptography & Security |
| [ADR 0004](0004-realtime-job-progress-websocket-and-sse.md) | **Real-Time Job Progress Architecture (WebSocket + SSE)** | Accepted | 2026-11-22 | Frontend & Distributed Real-Time |
| [ADR 0005](0005-distributed-celery-beat-redis-leader-election.md) | **Distributed Celery Beat Scheduler with Redis Leader Election** | Accepted | 2026-11-22 | High Availability Orchestration |
| [ADR 0006](0006-cloudevents-event-bus.md) | **CloudEvents v1.0 Event Bus with Redis Pub/Sub** | Accepted | 2026-11-25 | Event-Driven Architecture |
| [ADR 0007](0007-api-gateway-traefik-forwardauth.md) | **Lightweight API Gateway Pattern (Traefik v3 + ForwardAuth)** | Accepted | 2026-11-25 | API Gateway & Edge Security |

---

## ADR Process & Standards

All significant architectural changes (data store additions, encryption model alterations, distributed queuing modifications) must be documented using an ADR following the standard template:
1. **Title**: Numbered sequential identifier and clear noun phrase.
2. **Status**: `Proposed`, `Accepted`, `Superseded`, or `Deprecated`.
3. **Context**: Technical problem statement, business constraints, and forces.
4. **Decision**: The selected architectural approach and rationale.
5. **Consequences**: Explicit positive and negative tradeoffs resulting from the decision.
