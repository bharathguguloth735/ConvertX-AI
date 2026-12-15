# ADR 0001: Polyglot Persistence Strategy

## Deciders
Lead Systems Architect, Principal Data Engineer, Security Officer

## Context
ConvertX AI processes massive volumes of diverse file types, asynchronous conversion jobs, high-dimensional vector embeddings, user account profiles, and payment subscriptions. Storing all platform data within a single monolithic database engine introduces severe structural bottlenecks:

1. **User Accounts, Subscriptions, Invoices, and API Keys** require strict ACID guarantees, relational foreign keys, cryptographic integrity, and compliance auditing.
2. **Conversion Jobs and Temporary File Metadata** generate thousands of rapid status transitions (`PENDING → PROCESSING → COMPLETED`), requiring high-throughput inserts, fast status queries, and automated TTL expiration.
3. **AI Document Chunks, OCR Blocks, and Chat Memory** exhibit variable document schemas, multi-modal extracted tables, and high-dimensional dense embedding vectors (256-dim). Running DDL schema migrations across millions of document chunks causes unacceptable table locking.
4. **Job Progress, Distributed Mutex Locks, and Rate Limiting** require sub-millisecond in-memory read/write performance that disk-backed relational databases cannot sustain at peak load.

## Decision
We adopt a **Polyglot Persistence Architecture** comprising three specialized database engines, each optimized for its exact access patterns:

```mermaid
flowchart TD
    API[FastAPI Application Layer] -->|ACID Relational Queries| PG[(PostgreSQL 16 Engine)]
    API -->|Unstructured Chunks & Chat| Mongo[(MongoDB Atlas / Document Store)]
    API -->|In-Memory Locks, Cache & PubSub| Redis[(Redis 7 In-Memory Store)]
    
    subgraph PostgreSQL 16
        PG_Users[Users, Profiles & Teams]
        PG_Billing[Subscriptions & Invoices]
        PG_APIKeys[Hashed API Keys & Scopes]
        PG_Audit[Immutable Audit Logs]
    end

    subgraph MongoDB Atlas
        MG_Chunks[RAG Document Chunks]
        MG_OCR[Extracted Text & Visual Tables]
        MG_Chat[Threaded Conversation Memory]
    end

    subgraph Redis 7
        RD_Celery[Celery Task Broker & Queues]
        RD_Progress[WebSocket Job Progress Pub/Sub]
        RD_Locks[Celery Beat HA Leader Mutex]
        RD_RateLimit[Sliding Window Rate Limiter]
    end
```

### 1. PostgreSQL 16 (Primary Relational Store)
- **Engine**: Async SQLAlchemy 2.0 with `asyncpg` driver.
- **Role**: Source of truth for identity, authentication, billing subscriptions, API keys, and system configuration.
- **Connection Pooling**: Sized at `pool_size=20, max_overflow=30` with `pool_pre_ping=True` to auto-heal stale database connections.
- **Migrations**: Declarative Alembic migration chain with strict rollback support.

### 2. MongoDB Atlas (Unstructured Document & RAG Store)
- **Engine**: Async `motor` driver.
- **Role**: Flexible document store for multi-modal text chunks, OCR extraction trees, and conversation threads.
- **Resilience**: Operates in dual-mode (Cloudflare D1/KV edge fallback in serverless mode, or MongoDB Atlas in Kubernetes/Docker environments).

### 3. Redis 7 (In-Memory Cache & Message Broker)
- **Role**: Celery task queue broker across 5 priority queues (`pdf`, `media`, `ai`, `default`, `dead_letter`), atomic distributed mutex locks, real-time WebSocket progress routing, and SlowAPI rate limiting.

## Consequences

### Positive
- **Optimal Throughput**: Sub-millisecond latency for real-time states; zero table locks on relational data during high-volume document uploads.
- **Data Isolation**: Failure or maintenance on MongoDB Atlas does not impair user authentication, billing, or core file conversion pipelines.
- **Scalability**: Each storage tier scales independently based on its workload (memory-bound Redis vs storage-bound MongoDB vs IOPS-bound PostgreSQL).

### Negative
- **Operational Overhead**: Requires managing backups, monitoring, and replication across three distinct database engines.
- **Eventual Consistency**: Unstructured chat logs and relational job records maintain eventual consistency rather than atomic two-phase distributed commits.

## References in Codebase
- Relational Engine: [backend/app/database.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/database.py)
- Relational Models: [backend/app/models/core.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/models/core.py)
- MongoDB Repositories: [backend/app/services/mongo_service.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/services/mongo_service.py)
- Configuration: [backend/app/config.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/config.py)