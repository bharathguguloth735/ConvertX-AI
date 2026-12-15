# ADR 0007: Lightweight API Gateway Pattern (Traefik v3 + ForwardAuth)

## Deciders
Lead Infrastructure Architect, Security Engineering Lead

## Context
In the initial deployment topology, the FastAPI application served directly behind a basic reverse proxy (`nginx`), meaning FastAPI carried the full burden of per-route edge rate limiting, ingress routing policies, header normalization, retry policy, and TLS entrypoint management.

## Decision
We introduce a **Lightweight API Gateway Layer using Traefik v3** (`docker/gateway/traefik.yml`, `docker/gateway/dynamic.yml`, `docker-compose.gateway.yml`, and optional Helm IngressRoute templates) paired with **FastAPI ForwardAuth Verification (`GET /api/gateway/verify`)** and **Anti-Spoofing Header Provenance Middleware (`GatewayContextMiddleware`)**:

```mermaid
flowchart LR
    Client["Client / Browser"] -->|HTTP/HTTPS/WS| Traefik["Traefik v3 API Gateway"]
    Traefik -->|1. Rate Limit & Headers| Policies["Policy Middlewares\n(API / Auth / AI limits)"]
    Policies -->|2. Protected Routes| ForwardAuth["GET /api/gateway/verify\n(JWT + Blacklist + Admin RBAC)"]
    ForwardAuth -->|X-Gateway-User-*| FastAPI["FastAPI Backend"]
    Policies -->|Public / SPA| SPA["React Frontend / Public API"]
```

### Key Capabilities
1. **Centralized Request Routing**: Separate route matchers and SLAs for `/api/admin`, `/api/auth`, `/api/ai`, WebSockets (`/api/jobs/ws`), and the SPA frontend.
2. **Centralized Edge Auth (`ForwardAuth`)**: Protected APIs validate JWT signatures, Redis JTI blacklists, account status, and admin role requirements at `/api/gateway/verify` before reaching downstream services.
3. **Gateway Context Security**: `GatewayContextMiddleware` uses `is_trusted_proxy()` to strip forged `X-Gateway-*` headers from untrusted client IPs while preserving verified identity headers across trusted container hops.
4. **Edge Resilience**: Native gateway rate limits, circuit-breaking retries, in-flight concurrency caps (`inFlightReq`), and Prometheus gateway metrics (`:8082/metrics`).

## Consequences
- **Positive**: Decouples edge traffic control, centralized ForwardAuth, and routing policies from application code while preserving local dev compatibility via Docker Compose overlays (`docker-compose.gateway.yml`).
- **Trade-off**: Introduces an additional network hop (~1ms local Docker bridge) on ForwardAuth-protected routes unless response caching is layered on top.
