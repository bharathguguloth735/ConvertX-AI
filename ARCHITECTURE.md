# ConvertX AI (ConvertXAI) — Production Architecture Specification

> **Document Version:** 2.4.0  
> **Status:** Production Standard  
> **Platform Classification:** High-Throughput Multi-Tenant AI Document & Media Processing Platform  
> **Target Environment:** Hybrid Cloud (Kubernetes / Helm / AWS S3 / PostgreSQL / MongoDB Atlas / Redis)

---

## Executive Summary

**ConvertX AI** (ConvertXAI) is an enterprise-grade, cloud-native document engineering and media transformation platform. Designed to process confidential documents, bulk multimedia, and complex AI reasoning workloads at scale, ConvertX AI couples a sub-millisecond asynchronous API gateway with a distributed Celery worker pool and a defense-in-depth security boundary.

### Core System Principles
1. **Asynchronous by Default:** All long-running compute operations (PDF transformations, video encoding, OCR, and AI document embeddings) execute out-of-band via decoupled worker queues, guaranteeing an interactive API latency under 50ms for synchronous routes.
2. **Hybrid Polyglot Persistence:** Structured relations, ACID billing transactions, and tenant metadata reside in **PostgreSQL 16** (with **pgvector**); high-throughput document chat transcripts, unstructured invoice payloads, and embeddings reside in **MongoDB Atlas**; and fast session state, cache entries, and sliding-window rate counters reside in **Redis 7**.
3. **Zero-Trust Security Mesh:** Defense-in-depth security featuring streaming ClamAV antivirus inspection, deep magic-byte file validation, ephemeral AES-256-GCM envelope encryption, PII redaction (credit cards, tax IDs, SSNs), and strict Content Security Policies with dynamic per-request nonces.
4. **Cloud-Native Elasticity:** Built for horizontal scaling via Kubernetes Horizontal Pod Autoscaling (HPA), with independent scaling policies for API gateways (3–15 replicas) and compute-heavy background workers (4–25 replicas).

---

## 1. High-Level System Architecture

The following diagram details the end-to-end system topology across Client, Edge, Gateway, Worker, Persistence, and External Integration tiers.

```mermaid
flowchart TD
    subgraph Clients["Client Layer"]
        SPA["React 18 SPA (Vite 5 + TypeScript)"]
        Mobile["Mobile Web / PWA Clients"]
        ExtAPI["Third-Party API & Webhook Clients"]
    end

    subgraph Edge["Edge & Ingress Tier"]
        Cloudflare["Cloudflare Edge (WAF, DNS, DDoS, Turnstile CAPTCHA)"]
        NginxIngress["Kubernetes Nginx Ingress Controller (TLS 1.3, Rate-Limit, 500MB Buffers)"]
    end

    subgraph BackendCluster["Application Tier (Kubernetes Pods)"]
        FastAPI["FastAPI API Gateway (Async ASGI, Python 3.12)<br/>- 3 to 15 Pod Replicas (HPA)"]
        MW["Middleware Chain<br/>(RequestID, SecurityHeaders, MaxBodySize, Observability, CORS)"]
        APIRouters["20 Specialized API Routers<br/>(Auth, PDF, AI, Files, Jobs, Media, Payments, Workspaces...)"]
    end

    subgraph QueueTier["Distributed Worker Tier (Celery + Redis)"]
        RedisBroker[("Redis 7 (Broker: DB 1 / Cache: DB 0)")]
        CeleryWorkers["Celery Compute Workers (Python 3.12)<br/>- 4 to 25 Pod Replicas (HPA)"]
        CeleryBeat["Celery Beat (Cron Scheduler)"]
        
        subgraph WorkerQueues["Dedicated Priority Queues"]
            Q_PDF["pdf_queue (Conversions, OCR, Merging)"]
            Q_Media["media_queue (Image, Audio, Video FFMPEG)"]
            Q_AI["ai_queue (RAG, Summarize, Invoices)"]
            Q_Default["default (Email, Webhooks, Cleanup)"]
            Q_DLQ["dead_letter_queue (Failed Task Auditing)"]
        end
    end

    subgraph StorageTier["Persistence & Data Tier"]
        Postgres[("PostgreSQL 16 + pgvector<br/>(Relational, ACID, RBAC, Jobs)")]
        MongoAtlas[("MongoDB Atlas<br/>(AI Chats, Chunks, Raw Invoices)")]
        ObjStorage[("Object Storage Engine<br/>(AWS S3 / Encrypted Local Storage)")]
    end

    subgraph ExternalServices["External Infrastructure & AI Backends"]
        AIProviders["AI Provider Hierarchy<br/>1. Groq (Llama-3/Mixtral)<br/>2. Google Gemini Flash<br/>3. OpenAI GPT-4o Fallback"]
        Razorpay["Razorpay Payment Gateway"]
        OAuthGateways["OAuth2 (Google & Facebook)"]
        ClamAV["ClamAV Daemon (zINSTREAM)"]
        Sentry["Sentry / OpenTelemetry Collector"]
    end

    %% Flow Connections
    Clients -->|HTTPS / WSS / REST| Cloudflare
    Cloudflare -->|Validated Ingress| NginxIngress
    NginxIngress -->|Internal ClusterIP| FastAPI
    FastAPI --> MW
    MW --> APIRouters

    APIRouters -->|Fast Metadata & Auth| Postgres
    APIRouters -->|Unstructured Docs| MongoAtlas
    APIRouters -->|Stream Uploads / Presigned URLs| ObjStorage
    APIRouters -->|Cache & Rate Limit| RedisBroker
    APIRouters -->|Dispatch Compute Job| RedisBroker

    RedisBroker --> WorkerQueues
    WorkerQueues --> CeleryWorkers
    CeleryBeat -->|Trigger Periodic Maintenance| RedisBroker

    CeleryWorkers -->|Read / Write Artifacts| ObjStorage
    CeleryWorkers -->|Update Status & Metrics| Postgres
    CeleryWorkers -->|Store Chat Vectors| MongoAtlas
    CeleryWorkers -->|Inference Requests| AIProviders

    APIRouters -->|Verify CAPTCHA| Cloudflare
    APIRouters -->|Virus Stream Check| ClamAV
    APIRouters -->|Billing & Checkout| Razorpay
    APIRouters -->|Social Auth| OAuthGateways
    FastAPI -.->|Traces & Exceptions| Sentry
    CeleryWorkers -.->|Traces & Exceptions| Sentry
```

---

## 2. Backend Architecture

The backend is built with **FastAPI** on Python 3.12, designed around asynchronous I/O, strict Pydantic v2 schemas, and dependency-injected security primitives.

```
backend/app/
├── main.py                  # FastAPI entry point, ASGI lifespan, middleware stack
├── config.py                # Pydantic BaseSettings, strict environment validation
├── database.py              # Async SQLAlchemy 2.0 engine, pooled sessionmaker
├── database_mongo.py        # Motor async MongoDB Atlas connection with circuit breakers
├── api/                     # 20 Specialized presentation routers
│   ├── admin.py             # System telemetry, audit inspection, user controls
│   ├── ai.py / ai_rag.py    # Document intelligence, RAG semantic search, Q&A
│   ├── ai_summarize.py      # Abstractive & executive summarization
│   ├── ai_translate.py      # Polyglot document translation
│   ├── auth.py / oauth.py   # JWT lifecycle, OAuth2 (Google/Facebook), MFA
│   ├── batch.py             # Up to 50 concurrent file bundle transformations
│   ├── contact.py           # Inquiries and support intake
│   ├── developer.py         # API key management, rate-limit introspection
│   ├── files.py             # Chunked file upload, encrypted retrieval, streaming
│   ├── gdpr.py              # Right-to-be-forgotten & full data export pipelines
│   ├── invoice.py           # Structured JSON invoice parsing and NER
│   ├── jobs.py              # Real-time task polling and SSE event streams
│   ├── maintenance.py       # Global zero-downtime maintenance flags
│   ├── media.py             # Image, audio, and video conversion endpoints
│   ├── payments.py          # Razorpay order generation, signature verification
│   ├── pdf.py / pdf_*.py    # 27+ Granular PDF operations (split, merge, OCR...)
│   ├── rating.py            # User feedback and tool rating ingestion
│   ├── social.py            # yt-dlp authenticated multi-platform media downloader
│   ├── stats.py             # Public and administrative platform usage metrics
│   ├── student.py           # Academic identity verification & discount workflow
│   └── workspaces.py        # Multi-tenant organization boundaries and seat RBAC
├── core/                    # Core infrastructural services
│   ├── error_handlers.py    # Structured JSON error wrappers
│   ├── lifecycle.py         # Startup verification, DB pooling, cleanup
│   ├── logging.py           # Unified structlog JSON logging pipeline
│   └── telemetry.py         # OpenTelemetry distributed tracing & Sentry
├── models/                  # Declarative SQLAlchemy 2.0 ORM models
│   ├── core.py              # Users, Files, Jobs, Sessions, AuditLogs, Payments
│   ├── organization.py      # Workspaces, Members, Invites, Policies
│   ├── social.py            # Social download jobs and expiry states
│   └── student.py           # Student verification status and AI OCR credentials
├── schemas/                 # Pydantic v2 request/response validation schemas
├── security/                # 10+ Enterprise defense-in-depth security modules
├── services/                # Pure domain logic decoupled from HTTP transport
│   ├── ai/                  # AI provider hierarchy, fallback cascades, prompt sanitization
│   ├── media/               # FFMPEG, Pillow, and Libvips pipelines
│   ├── pdf/                 # PyMuPDF (fitz), pdf-lib, OCR, and PII redaction engines
│   └── storage/             # Abstract storage backend (AWS S3 vs Local POSIX)
├── utils/                   # Shared utility helpers (file hashing, caching, observability)
└── workers/                 # 9 Dedicated Celery background task modules
```

### 2.1 Configuration Management (`app/config.py`)
System configuration relies on Pydantic `BaseSettings` reading environment variables with strict typing:
- **Environment Detection:** Automatically configures log format (JSON in production, human-readable console in development) and disables interactive Swagger/ReDoc docs in production.
- **Connection Pools:** PostgreSQL connection pools configured with `DB_POOL_SIZE` (default 10) and `DB_MAX_OVERFLOW` (default 20), running under `asyncpg`.
- **Secret Hardening:** Validates `APP_SECRET_KEY` on startup, immediately aborting execution if default or insecure secrets are detected in production environments.

### 2.2 Middleware Pipeline Execution Order
Every incoming HTTP request traverses an ordered sequence of Starlette and custom middlewares before reaching any route handler:

```mermaid
flowchart LR
    Req[Incoming HTTP Request] --> M1[ApiVersionRouting<br/>/api/v1/* translation]
    M1 --> M2[RequestIDMiddleware<br/>Injects X-Request-ID]
    M2 --> M3[SecurityHeadersMiddleware<br/>CSP + Nonce, HSTS, X-Frame]
    M3 --> M4[MaxBodySizeMiddleware<br/>Hard 600MB payload ceiling]
    M4 --> M5[ObservabilityMiddleware<br/>Prometheus metrics & timer]
    M5 --> M6[HTTPSRedirectMiddleware<br/>Production SSL enforcement]
    M6 --> M7[SessionMiddleware<br/>Cookie-based sessions]
    M7 --> M8[CORSMiddleware<br/>Strict origin whitelisting]
    M8 --> M9[SlowAPIMiddleware<br/>Redis sliding window]
    M9 --> M10[GZipMiddleware<br/>Payload compression > 1000B]
    M10 --> Endpoint[Target Route Handler]
```

### 2.3 Resilient AI Multi-Provider Cascade
The AI subsystem (`app/services/ai/`) utilizes a fault-tolerant provider fallback chain designed to withstand upstream provider rate limits (HTTP 429) and outages.

```mermaid
flowchart TD
    Prompt[AI Request Dispatched] --> P1{Primary: Groq<br/>Llama-3 / Mixtral}
    P1 -- Success --> Res[Return Response]
    P1 -- Rate Limit 429 / Circuit Open --> P2{Secondary: Google Gemini<br/>Gemini 1.5/2.0 Flash}
    P2 -- Success --> Res
    P2 -- Error / Timeout --> P3{Fallback: OpenAI<br/>GPT-4o / GPT-4o-mini}
    P3 -- Success --> Res
    P3 -- All Failed --> DevCheck{APP_ENV == dev?}
    DevCheck -- Yes --> Mock[Dev Mock Synthesizer]
    DevCheck -- No --> Fail[HTTP 503 Provider Unavailable]

    subgraph CircuitBreaker[Circuit Breaker Policy]
        direction TB
        CB1["Failure Threshold: 3 consecutive errors"]
        CB2["Cooldown Window: 60 seconds skip"]
        CB3["Exponential Backoff with Jitter"]
    end
    P1 -.-> CircuitBreaker
    P2 -.-> CircuitBreaker
```

---

## 3. Frontend Architecture

The frontend is an enterprise Single Page Application built on **React 18**, **TypeScript**, and **Vite 5**, styled with **Tailwind CSS 3.4** and **Framer Motion**, and localized using **react-i18next**.

```
frontend/src/
├── api/                     # Axios/Fetch clients, interceptors, typed API SDKs
│   ├── client.ts            # Base Axios instance, Bearer token injection, auto-refresh
│   ├── ratingApi.ts         # User ratings & feedback endpoints
│   └── socialApi.ts         # Social media extraction endpoints
├── components/              # Atomic & composite UI components
│   ├── admin/               # Administrative graphs, user tables, audit drawers
│   ├── ai/                  # Chat document viewer, streaming markdown renderer
│   ├── auth/                # Modal forms, Turnstile CAPTCHA widget, OAuth buttons
│   ├── common/              # Buttons, inputs, modals, toasts, toolbars
│   ├── navbar/              # Contextual navigation, search palette, language selector
│   └── payment/             # Razorpay checkout script loader, transaction receipts
├── hooks/                   # Custom hooks (useAuth, useConversion, usePlanLimits)
├── i18n/                    # react-i18next setup (English: 'en', Hindi: 'hi')
├── layouts/                 # Page scaffolding (MainLayout, DashboardLayout, ToolLayout)
├── pages/                   # Top-level route pages (Landing, Pricing, Dashboard, Legal)
├── routes/                  # React Router v6 declarative routes and security guards
│   ├── guards.tsx           # RequireAuth, RequireAdmin, RequireStudentVerified
│   └── routesConfig.tsx     # Route manifest with lazy suspense wrappers
├── store/                   # Zustand state stores
│   ├── authStore.ts         # Access/Refresh tokens, User profile, Permissions
│   ├── conversionStore.ts   # Active uploads, processing progress, result artifacts
│   ├── favoritesStore.ts    # User's pinned and recent tools (persisted to LocalStorage)
│   ├── maintenanceStore.ts  # Global maintenance mode banner and feature gates
│   └── themeStore.ts        # Light/Dark/System theme preferences
├── tools/                   # 71+ Tool implementations across 7 categories
│   ├── ai/                  # AI Document Analyzer, Invoice AI, RAG Chat Studio
│   ├── audio/               # Audio Merger, MP3 Cutter, Compressor, Transcoder
│   ├── batch/               # Multi-file batch transformation studio
│   ├── common/              # ToolDropZone, ExecutionControls, ResultCards
│   ├── image/               # Image Crop Studio, Exam Photo & Signature Resizer
│   ├── pdf/                 # PDF Split Studio, PDF Merge, Watermark, Security
│   ├── signature/           # Canvas-based digital signature & placement studio
│   ├── social/              # yt-dlp social media video downloader
│   └── video/               # Video Merger, Trimmer, Compressor, WebM/MP4 Transcoder
└── utils/                   # Client-side validation, PDF engines (pdf-lib), helpers
```

### 3.1 State Management & Data Fetching Architecture
The application cleanly bifurcates client UI state from server-side asynchronous cache:

```mermaid
flowchart TD
    subgraph UIState["Client State (Zustand Stores)"]
        AuthStore["authStore<br/>- Access Token (Memory)<br/>- Refresh Token (Cookie)<br/>- User Role & Quotas"]
        ConvStore["conversionStore<br/>- Active Files<br/>- Upload & Job Progress<br/>- Result Download Links"]
        FavStore["favoritesStore<br/>- Pinned Tools<br/>- LocalStorage Synced"]
        ThemeStore["themeStore<br/>- Dark / Light / System"]
        MaintStore["maintenanceStore<br/>- Global Incident Status<br/>- Feature Freeze Gates"]
    end

    subgraph ServerCache["Server Cache (TanStack React Query)"]
        RQ_User["['user', 'me'] — User profile & usage stats"]
        RQ_Files["['files', page, filter] — Paginated file catalog"]
        RQ_Jobs["['jobs', jobId] — Real-time job polling (2s interval)"]
        RQ_Analytics["['admin', 'stats'] — Administrative telemetry"]
    end

    Components["React Components & Tools"] --> UIState
    Components --> ServerCache
    ServerCache -->|Axios with Interceptors| APIBackend["ConvertX AI FastAPI Gateway"]
```

### 3.2 Tool Categorization (71+ Flagship Tools)
Tools are mapped across 7 core domain categories:

| Category | Count | Key Tools & Operational Capabilities |
| :--- | :---: | :--- |
| **PDF** | 27+ | Merge, Split Studio, Compress, Unlock, Protect (AES-256), Organize, Rotate, Watermark, OCR, Page Numbering, PDF to Word/Excel/PPTX/JPG/PDF-A/Markdown/TXT |
| **Document** | 12+ | Word to PDF/TXT/MD/HTML/JPG/PNG/TIFF/SVG/RTF/ODT/XML, Excel to PDF, PowerPoint to PDF, HTML to PDF |
| **Image** | 10+ | Image Format Converter (JPG, PNG, WebP, HEIC, GIF, BMP), Image Crop Studio, Resize, Compress, Rotate, Images to PDF, **Exam Photo & Signature Studio** (UPSC/SSC/Passport dimensions) |
| **Audio** | 5+ | Audio Merger, MP3 Cutter/Trimmer, Audio Transcoder (MP3, WAV, AAC, FLAC, OGG), Compressor, Extract Audio from Video |
| **Video** | 6+ | Video Merger, Converter (MP4, WebM, AVI, MKV, MOV), Video Cutter, Compressor, Video to MP3, Video to Animated GIF |
| **Social Media** | 3+ | Multi-platform URL video & audio extractor (YouTube, Instagram, TikTok, Twitter/X, Facebook via `yt-dlp`) |
| **AI Tools** | 8+ | AI Document Analyzer, Ask Your Document (RAG with pgvector), AI Summarizer, Invoice AI (JSON extraction), Resume AI, AI Translator (10+ languages), Document Classifier, Whisper Speech-to-Text |

### 3.3 Code Splitting & Manual Vite Chunk Strategy
To preserve initial load times (<1.2s on mobile networks), Vite 5 is configured with strict code-splitting and dynamic chunk grouping:
- `vendor-react`: `['react', 'react-dom', 'react-router-dom']` (~140 KB)
- `vendor-ui`: `['lucide-react', 'framer-motion']` (~95 KB)
- `vendor-utils`: `['@tanstack/react-query', 'axios', 'zustand', 'date-fns', 'clsx']` (~80 KB)
- `vendor-pdf`: `['pdf-lib']` (loaded dynamically only when client-side canvas manipulation occurs)
- **Lazy Tools:** All 71+ tools are isolated into dedicated chunks using `React.lazy()` and loaded on demand.

---

## 4. Database Design & Hybrid Persistence

ConvertX AI combines relational integrity (PostgreSQL), vector similarity searching (`pgvector`), fast cache indexing (Redis), and flexible schema-less JSON storage (MongoDB Atlas).

### 4.1 Schema Overview & Enumerations
- **`UserRole`:** `user`, `admin`
- **`SubscriptionPlan`:** `free`, `student`, `pro`, `business`, `enterprise`
- **`FileStatus`:** `pending`, `uploaded`, `processing`, `completed`, `failed`, `deleted`
- **`ToolCategory`:** `pdf`, `document`, `image`, `audio`, `video`, `ai`, `social`
- **`JobStatus`:** `pending`, `processing`, `completed`, `failed`, `cancelled`
- **`OrganizationRole`:** `owner`, `admin`, `member`, `viewer`
- **`StudentVerificationStatus`:** `pending_review`, `approved`, `rejected`, `expired`

### 4.2 Entity Relationship Diagram (PostgreSQL)

```mermaid
erDiagram
    User ||--o{ Session : "maintains"
    User ||--o{ File : "owns"
    User ||--o{ Job : "triggers"
    User ||--o{ ApiKey : "generates"
    User ||--o{ PaymentTransaction : "executes"
    User ||--o{ WebhookEndpoint : "subscribes"
    User ||--o{ ToolRating : "submits"
    User ||--o{ SupportTicket : "opens"
    User ||--o{ OrganizationMember : "participates_in"
    User ||--o{ StudentVerification : "verifies"

    Organization ||--o{ OrganizationMember : "employs"
    Organization ||--o{ OrganizationInvite : "issues"
    Organization ||--o{ File : "shares"

    File ||--o{ Job : "processes"
    File ||--o{ DocumentChunk : "partitions"
    File ||--o{ InvoiceResult : "extracts"

    User {
        string id PK "UUID-v4"
        string email UK "Unique index"
        string username UK "Unique index"
        string hashed_password "Bcrypt salt=12"
        string role "UserRole: user|admin"
        string plan "SubscriptionPlan"
        boolean is_active "Account state"
        boolean is_email_verified "Auth state"
        int storage_used_bytes "Quota counter"
        int ai_requests_used "Monthly quota"
        int conversions_used "Monthly quota"
        datetime created_at "UTC timestamp"
        datetime last_login_at "Audit"
    }

    Session {
        string id PK "UUID-v4"
        string user_id FK "Cascade delete"
        string refresh_token "Hashed JTI"
        string ip_address "Audit"
        string user_agent "Client info"
        datetime created_at "Issued at"
        datetime expires_at "TTL 30 days"
    }

    File {
        string id PK "UUID-v4"
        string user_id FK "Owner index"
        string organization_id FK "Workspace tenancy"
        string file_hash "SHA-256 checksum"
        string original_filename "Display name"
        string stored_filename "UUID-on-disk"
        string storage_path "S3 URI / Local Path"
        string mime_type "Validated MIME"
        int file_size "Bytes"
        string file_extension "Normalized ext"
        string status "FileStatus"
        string tool_type "Processing tool"
        boolean is_output "Derived artifact"
        string parent_file_id FK "Origin reference"
        datetime created_at "Index"
    }

    Job {
        string id PK "UUID-v4"
        string user_id FK "Initiator"
        string job_type "Operation name"
        string category "ToolCategory"
        string status "JobStatus"
        int progress "0 to 100"
        string input_file_id "Source reference"
        string output_file_id "Output reference"
        string celery_task_id "Celery tracking UUID"
        int processing_time_ms "SLA metric"
        datetime created_at "Index"
        datetime completed_at "Nullable"
    }

    DocumentChunk {
        string id PK "UUID-v4"
        string file_id FK "File reference"
        int chunk_index "Ordering"
        text content "Normalized text"
        int page_number "Page reference"
        text embedding_json "Vector or pgvector(1536)"
        datetime created_at "UTC"
    }

    InvoiceResult {
        string id PK "UUID-v4"
        string file_id FK "Source File"
        string user_id FK "Audit"
        string vendor_name "Extracted entity"
        string invoice_number "Extracted entity"
        string total_amount "Extracted entity"
        string invoice_date "Extracted entity"
        text raw_json "Full structured schema"
        datetime created_at "UTC"
    }

    PaymentTransaction {
        string id PK "UUID-v4"
        string user_id FK "Customer"
        string order_id UK "Razorpay order_id"
        string transaction_id UK "Payment ID"
        string plan "Purchased tier"
        float amount "Transaction sum"
        string currency "INR / USD"
        string payment_status "success|failed"
        string idempotency_key UK "Deduplication"
        datetime created_at "Timestamp"
    }

    ApiKey {
        string id PK "UUID-v4"
        string user_id FK "Owner"
        string name "Key label"
        string key_prefix "Public prefix df_live_*"
        string key_hash "SHA-256 hash"
        int rate_limit_per_min "Tier limit"
        boolean is_active "Revocation flag"
    }

    Organization {
        string id PK "UUID-v4"
        string name "Workspace name"
        string slug UK "URL slug"
        string owner_id FK "Owner User"
        string plan "Enterprise tier"
        int max_seats "Purchased licenses"
        int storage_quota_bytes "Pooled quota"
        int storage_used_bytes "Tracked quota"
        datetime created_at "Timestamp"
    }

    OrganizationMember {
        string id PK "UUID-v4"
        string organization_id FK "Organization"
        string user_id FK "User"
        string role "OrganizationRole"
        string status "active|invited|suspended"
        datetime joined_at "Timestamp"
    }

    StudentVerification {
        string id PK "UUID-v4"
        string user_id FK "Student"
        string student_name "Full legal name"
        string college_name "Accredited institution"
        string student_id_number "Student ID"
        string id_card_path "Encrypted document"
        float ai_confidence_score "OCR matching confidence"
        string status "StudentVerificationStatus"
        datetime valid_until "Academic year expiry"
    }
```

### 4.3 MongoDB Atlas Document Collections
MongoDB Atlas is leveraged for unstructured and append-heavy conversational datasets:
- **`ai_conversations`:** Stores multi-turn chat dialogues for "Ask Your Document" RAG sessions. Indexed on `(document_id, user_id, created_at)`.
- **`document_chunks`:** Backup and flexible text storage for long documents exceeding standard relational text fields.
- **`invoices`:** Full raw nested JSON structures extracted from invoices, enabling complex line-item filtering and nested object queries without rigid SQL migrations.

---

## 5. Security Architecture

ConvertX AI implements a zero-trust, defense-in-depth architecture spanning 10+ integrated security modules.

```mermaid
flowchart TD
    Req[Incoming User Request / Upload] --> S1[1. Cloudflare Turnstile CAPTCHA<br/>Verifies bot token on auth/public routes]
    S1 --> S2[2. Redis Sliding Window Rate Limiter<br/>Per-IP & Per-User tier throttle]
    S2 --> S3[3. Security Headers Middleware<br/>CSP with dynamic Nonce, HSTS, X-Frame]
    S3 --> S4[4. Input Sanitization Engine<br/>XSS script stripping, SQLi patterns, Unicode normalization]
    S4 --> S5[5. JWT & Session Auth Guard<br/>Bcrypt, HS256/RS256, JTI Blacklist in Redis]
    S5 --> S6[6. Ownership & Multi-Tenant Guard<br/>Enforces workspace and file user_id isolation]
    S6 --> S7[7. Anti-Virus Daemon Scanner<br/>ClamAV zINSTREAM + Heuristic regex scan]
    S7 --> S8[8. File Hardening & Magic-Byte Validator<br/>Polyglot rejection, extension/MIME check]
    S8 --> S9[9. Idempotency Guard<br/>SHA-256 payload cache prevents duplicate mutations]
    S9 --> S10[10. AES-256-GCM Envelope Encryption<br/>Per-file ephemeral DEK wrapped by HKDF KEK]
    S10 --> S11[11. PII Redaction Engine<br/>Permanent black-box redaction for CC, SSN, PAN]
    S11 --> S12[12. AI Safety Guardrails<br/>Prompt injection detection, toxic output filtering]
```

### Security Modules Specification

1. **Authentication & Session Lifecycle (`app/security/auth.py`):**
   - Implements dual HS256 (symmetric) and RS256 (asymmetric) JWT signing.
   - Access tokens have a short lifespan (30 minutes) carrying unique `jti` nonces.
   - Refresh tokens (30 days) are hashed with SHA-256 and stored in PostgreSQL; revocation cascades to Redis blacklist for instant invalidation.
   - Passwords hashed via **bcrypt** with work factor 12.
2. **FastAPI Authorization Dependencies (`app/security/dependencies.py`):**
   - Declarative route guards: `get_current_user`, `get_current_active_user`, `require_admin`, and `require_verified_email`.
3. **Adaptive Rate Limiting (`app/security/rate_limiter.py`):**
   - Redis sliding window counter powered by SlowAPI.
   - Default quotas: Auth endpoints: 12/min; File uploads: 25/min; AI queries: 30/min; Public routes: 60/min.
   - Automatic fallback to in-memory sliding logs if Redis connection is interrupted.
4. **Anti-Bot & CAPTCHA Verification (`app/security/captcha.py`):**
   - Cloudflare Turnstile cryptographic token verification evaluated server-side (`siteverify` endpoint) on registration, login, and support submission.
5. **Anti-Malware & Antivirus (`app/security/antivirus.py`):**
   - High-speed async streaming of uploaded file bytes directly to the **ClamAV daemon** over TCP using the `zINSTREAM` protocol (32 KB chunks).
   - Real-time heuristic fallback scanning for EICAR strings, Windows PE executables (`MZ` header), ELF headers, and embedded malicious Office macro/powershell commands.
6. **File Validation & Polyglot Hardening (`app/security/file_validation.py`, `file_validation_hardening.py`):**
   - Multi-stage default-deny validation: Extension check $\rightarrow$ MIME type check $\rightarrow$ `python-magic` libmagic byte signature inspection.
   - Polyglot detection: Blocks executable binaries disguised as images or PDFs.
   - Path traversal prevention: Canonical path resolution enforcing that stored paths strictly reside within configured root folders using `os.path.commonpath`.
7. **Ephemeral Envelope Encryption (`app/security/envelope_crypto.py`):**
   - All customer documents at rest are encrypted using authenticated **AES-256-GCM**.
   - **Key Hierarchy:** A Master App Key derives a Key Encryption Key (KEK) via HKDF-SHA256 (RFC 5869). For each file, a unique 256-bit Data Encryption Key (DEK) is randomly generated. The DEK encrypts the document, and the KEK wraps the DEK.
   - Binary envelope structure: `[1B Version][12B DEK Nonce][48B Wrapped DEK][12B Payload Nonce][Ciphertext + Tag]`.
8. **Input Sanitization & Injection Defense (`app/security/input_sanitizer.py`):**
   - Strips malicious HTML/JavaScript tags and event handlers (`onclick`, `<script>`, `javascript:` URIs).
   - Inspects text for SQL injection markers (`UNION SELECT`, chained drops, comments) and shell metacharacters (`;`, `|`, `&`, `$(...)`).
   - Applies NFKC Unicode normalization to eliminate homoglyph obfuscation attacks.
9. **PII Masking & Redaction (`app/services/pdf/pii_redaction_service.py`):**
   - Integrates PyMuPDF (`fitz`) and high-performance regex NER engines to locate and redact sensitive PII before document sharing or AI analysis.
   - Supported patterns: Credit Card numbers (with Luhn checksum validation), Social Security Numbers (SSN), Indian Aadhaar cards, PAN cards, phone numbers, and email addresses.
   - Redactions are permanently burned into the PDF visual layer and underlying stream objects are completely purged.
10. **Idempotency Engine (`app/security/idempotency.py`):**
    - Prevents duplicate credit card billing and repeat file generation.
    - Hashes client-provided `Idempotency-Key` headers along with the request path and user ID, caching successful responses in Redis for 24 hours.
11. **Tenant Isolation & Ownership (`app/security/ownership.py`):**
    - Strict object-level permission verification ensuring users can only read, transform, or delete files and jobs belonging to their individual user ID or their assigned organization workspace.

---

## 6. Worker & Queue Architecture

Compute-heavy tasks run on an asynchronous, decoupled worker cluster powered by **Celery** with **Redis** as the message broker.

```mermaid
flowchart TD
    API[FastAPI Gateway Router] --> Dispatcher[Task Dispatcher]
    Dispatcher -->|celery.send_task| Redis[("Redis Broker (redis://:6379/1)")]

    subgraph Queues["Celery Broker Queues"]
        Q1["pdf_queue"]
        Q2["media_queue"]
        Q3["ai_queue"]
        Q4["default"]
        Q5["dead_letter_queue"]
    end

    Redis --> Q1
    Redis --> Q2
    Redis --> Q3
    Redis --> Q4
    Redis --> Q5

    subgraph Workers["Celery Worker Pods (Replica 4 to 25)"]
        W_PDF["PDF Worker Pool<br/>- PyMuPDF, pdf-lib, Tesseract OCR"]
        W_Media["Media Worker Pool<br/>- FFMPEG, Pillow, Libvips"]
        W_AI["AI Worker Pool<br/>- Async HTTP client, LLM inference"]
        W_Default["Default Worker Pool<br/>- SMTP Email, Webhooks, S3 Purge"]
    end

    Q1 --> W_PDF
    Q2 --> W_Media
    Q3 --> W_AI
    Q4 --> W_Default
    Q5 --> DLQMonitor["Dead Letter Auditing & Alerting"]

    subgraph BeatScheduler["Celery Beat (Single Pod Leader)"]
        Cron1["Hourly: Purge Expired Temp Files"]
        Cron2["Every 6h: Purge Social Temp Downloads"]
        Cron3["Every 24h: Purge Expired Auth Sessions"]
        Cron4["Monthly (1st): Reset Monthly User Quotas"]
    end
    BeatScheduler --> Redis
```

### 6.1 Worker Configuration & Task Module Distribution

The worker configuration enforces fair scheduling, bounded timeouts, and strict task acknowledgment:
- `task_acks_late = True`: Tasks are acknowledged only **after** successful execution; if a worker pod crashes mid-conversion, the task is immediately re-queued.
- `worker_prefetch_multiplier = 1`: Prevents a single worker from hoarding tasks, ensuring optimal distribution for heterogeneous workloads (e.g., 200MB video conversions vs. 1-page PDF rotations).
- `task_soft_time_limit = 600` (10 minutes) & `task_time_limit = 900` (15 minutes hard SIGKILL).

#### The 9 Specialized Task Modules:
1. **`app.workers.pdf_tasks`:** Document conversion (Word/Excel/PPTX to PDF via LibreOffice/PyMuPDF), document repair, page extraction, watermark burn-in, OCR indexing. Routed to `pdf_queue`.
2. **`app.workers.image_tasks`:** High-speed image transformation (WebP/AVIF conversions), EXIF stripping, resolution resizing, passport photo and signature standardization. Routed to `media_queue`.
3. **`app.workers.audio_tasks`:** Audio concatenation, trimming, bitrate normalization, format transcoding (MP3, WAV, AAC, FLAC). Routed to `media_queue`.
4. **`app.workers.video_tasks`:** Video re-encoding, resolution scaling, frame-accurate trimming, GIF synthesis, audio track stripping. Routed to `media_queue`.
5. **`app.workers.ai_tasks`:** Asynchronous chunk embedding, long-document summarization, polyglot translation, structured invoice extraction. Routed to `ai_queue`.
6. **`app.workers.batch_tasks`:** Orchestrates bulk operations up to 50 files; fans out subtasks to relevant queues and packages completed results into a single encrypted ZIP bundle. Routed to `pdf_queue`.
7. **`app.workers.cleanup_tasks`:** Ephemeral disk sanitation, pruning temporary files older than 24 hours, clearing expired JWT blacklists and orphaned uploads. Routed to `default`.
8. **`app.workers.email_tasks`:** Asynchronous transactional email dispatch (SMTP/SES) for email verification, password reset tokens, and billing invoices. Routed to `default`.
9. **`app.workers.webhook_tasks`:** Outbound HMAC-SHA256 signed event delivery to external developer endpoints upon job completion with exponential backoff retry. Routed to `default`.

---

## 7. Deployment & Infrastructure Architecture

ConvertX AI is packaged as containerized microservices managed via **Helm** on a **Kubernetes** cluster.

```mermaid
flowchart TD
    subgraph Internet["Public Internet"]
        ClientBrowser["Web Browsers & Mobile Clients"]
    end

    subgraph K8sCluster["Kubernetes Cluster (Production)"]
        subgraph IngressController["Nginx Ingress Controller"]
            CertManager["cert-manager (Let's Encrypt TLS)"]
            Ingress["Nginx Ingress<br/>convertxai.com"]
        end

        subgraph FrontendDeploy["Frontend Deployment (2 Replicas)"]
            FE_Pods["Nginx Alpine Pods<br/>Serving Vite Static Assets + SPA fallback"]
        end

        subgraph APIDeploy["API Gateway Deployment (3-15 Replicas)"]
            API_HPA["API HPA (CPU: 75% / RAM: 80%)"]
            API_Pods["FastAPI Pods<br/>(Gunicorn + Uvicorn Workers)"]
            API_HPA -.-> API_Pods
        end

        subgraph WorkerDeploy["Worker Deployment (4-25 Replicas)"]
            Worker_HPA["Worker HPA (CPU: 80% / RAM: 85%)"]
            Worker_Pods["Celery Worker Pods<br/>(Concurrency: 4 per Pod)"]
            Worker_HPA -.-> Worker_Pods
        end

        subgraph BeatDeploy["Celery Beat Deployment (1 Replica)"]
            Beat_Pod["Celery Beat Scheduler Pod"]
        end

        subgraph InternalStorage["Storage & Cache Services"]
            RedisCluster["Redis 7 (In-Memory Broker & Cache)"]
            LocalPVC["Shared ReadWriteMany PVC (Temp Buffers)"]
        end
    end

    subgraph ManagedCloud["Managed Cloud Services"]
        PG_DB[("Amazon RDS / Cloud SQL<br/>PostgreSQL 16 + pgvector")]
        Mongo_DB[("MongoDB Atlas<br/>Multi-Region Cluster")]
        S3_Bucket[("AWS S3 Bucket<br/>Encrypted Object Store")]
    end

    subgraph MonitoringSuite["Monitoring & Observability"]
        Prometheus["Prometheus Server (15s scrape interval)"]
        Grafana["Grafana Dashboards"]
        Alertmanager["Alertmanager (Slack/PagerDuty alerts)"]
    end

    %% Connections
    ClientBrowser -->|HTTPS 443| Ingress
    Ingress -->|/api and /health| API_Pods
    Ingress -->|/ (Default)| FE_Pods

    API_Pods --> RedisCluster
    Worker_Pods --> RedisCluster
    Beat_Pod --> RedisCluster

    API_Pods --> PG_DB
    API_Pods --> Mongo_DB
    API_Pods --> S3_Bucket
    API_Pods --> LocalPVC

    Worker_Pods --> PG_DB
    Worker_Pods --> Mongo_DB
    Worker_Pods --> S3_Bucket
    Worker_Pods --> LocalPVC

    Prometheus -->|Scrape /metrics| API_Pods
    Prometheus --> Alertmanager
    Grafana --> Prometheus
```

### 7.1 Kubernetes Resource & Autoscaling Policies

Configuration values defined in `deploy/helm/convertxai/values.yaml`:

| Component | Min Replicas | Max Replicas | HPA Target Metric | CPU Request / Limit | Memory Request / Limit |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **API Gateway** | 3 | 15 | CPU > 75%, RAM > 80% | `500m` / `2000m` | `512Mi` / `2048Mi` |
| **Worker Pool** | 4 | 25 | CPU > 80%, RAM > 85% | `1000m` / `4000m` | `1024Mi` / `4096Mi` |
| **Frontend** | 2 | 2 | Static Rolling Update | `100m` / `500m` | `128Mi` / `512Mi` |

### 7.2 CI/CD Automation Pipeline (GitHub Actions)
Continuous integration and continuous deployment are managed through `.github/workflows/ci-cd.yml`:
1. **Job 1: Lint & Code Quality:**
   - Secret scanning via **Gitleaks**.
   - Python code formatting and linting via **Ruff**.
   - Frontend static checks via Node 22 `npm ci` and `npm audit`.
2. **Job 2: Backend CI & Security:**
   - Spin up live service containers: `pgvector/pgvector:pg16` and `redis:7-alpine`.
   - Run asynchronous test suite via `pytest` with coverage reports.
   - Run vulnerability and security linting via `bandit`.
   - Validate database migrations against live PostgreSQL.
3. **Job 3: Frontend Build & Type Validation:**
   - Execute TypeScript compiler (`tsc --noEmit`).
   - Run Vitest unit tests with JSDOM environment.
   - Execute Vite production build and verify bundle sizes under threshold.
4. **Job 4: Docker Container Publish & Helm Deploy:**
   - Build hardened multi-stage Docker images for Backend and Frontend.
   - Push signed images to GitHub Container Registry (`ghcr.io/convertxai/*`).
   - Package Helm charts and perform canary deployment to Kubernetes.

---

## 8. API Request Lifecycle (End-to-End Walkthrough)

The following sequence diagram details the complete operational lifecycle of a file conversion request, from client interaction to background execution and secure download.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser Client
    participant WAF as Cloudflare / Nginx
    participant Gateway as FastAPI API Gateway
    participant Security as Security & Validation Stack
    participant S3 as Storage Engine (S3 / Local)
    participant DB as PostgreSQL Database
    participant Broker as Redis Queue Broker
    participant Worker as Celery Background Worker
    participant AI as AI / FFMPEG Engine

    Client->>WAF: POST /api/pdf/convert (Multipart Form + JWT)
    Note over WAF: Checks TLS, Rate-Limits IP, Buffers Body (<500MB)
    WAF->>Gateway: Forward Request (X-Request-ID, IP Headers)

    activate Gateway
    Gateway->>Security: 1. Validate JWT & Extract User Context
    Security-->>Gateway: Authenticated (User ID, Plan: Pro)

    Gateway->>Security: 2. Check Sliding-Window Rate Limit
    Security-->>Gateway: Quota OK (24/25 remaining)

    Gateway->>Security: 3. Deep File Inspection (Magic Bytes + ClamAV)
    Security-->>Gateway: Clean (MIME: application/pdf, Virus: Clean)

    Gateway->>S3: 4. Encrypt Payload & Save (AES-256 Envelope)
    S3-->>Gateway: Stored at storage_path (UUIDv4.enc)

    Gateway->>DB: 5. Create File & Job Records (Status: PENDING)
    DB-->>Gateway: Job Created (ID: job_987xyz)

    Gateway->>Broker: 6. Dispatch Task to pdf_queue (job_id, options)
    Broker-->>Gateway: Task Enqueued (celery_task_id)

    Gateway-->>Client: 7. HTTP 202 Accepted {job_id: "job_987xyz", status: "PENDING"}
    deactivate Gateway

    activate Worker
    Broker->>Worker: 8. Consume Task from pdf_queue
    Worker->>DB: Update Job Status -> PROCESSING (progress: 10%)
    
    Worker->>S3: 9. Fetch & Decrypt Source Envelope
    S3-->>Worker: Plaintext Document Bytes

    Worker->>AI: 10. Execute Core Processing (PDF conversion / OCR)
    AI-->>Worker: Transformed Artifact Bytes

    Worker->>S3: 11. Encrypt & Store Result File
    S3-->>Worker: Result Stored at output_path

    Worker->>DB: 12. Create Output File & Mark Job COMPLETED (progress: 100%)
    Worker->>Broker: 13. Publish Job Completion Notification
    deactivate Worker

    loop Client Polling / SSE Stream (Every 2s)
        Client->>Gateway: GET /api/jobs/job_987xyz
        Gateway->>DB: Query Job Status
        DB-->>Gateway: Job Data {status: "COMPLETED", output_file_id: "file_321"}
        Gateway-->>Client: HTTP 200 {status: "COMPLETED", download_url: "/api/files/file_321/download"}
    end

    Client->>Gateway: GET /api/files/file_321/download
    activate Gateway
    Gateway->>Security: Verify User Ownership / Workspace Permission
    Gateway->>S3: Generate Time-Limited Signed URL / Stream Decrypted File
    Gateway-->>Client: HTTP 200 Stream (Content-Disposition: attachment)
    deactivate Gateway
```

---

## 9. Observability, Health Checks & Disaster Recovery

### 9.1 Metrics & Telemetry Endpoints
- **`/health/live` (Liveness Probe):** Verifies the ASGI web application loop is responsive and accepting network traffic. Returns HTTP 200.
- **`/health/ready` (Readiness Probe):** Deep diagnostic check that validates active connectivity to:
  1. PostgreSQL database (runs `SELECT 1` via async session).
  2. Redis message broker and cache (issues `PING` command).
  3. MongoDB Atlas (issues admin ping and measures round-trip latency in ms).
  4. Local/S3 storage read/write accessibility.
- **`/metrics` (Prometheus Scrape Target):** Exposes application-level metrics including request counts partitioned by HTTP status code, response time histograms, active Celery worker thread counts, and queue depth.

### 9.2 Structured Logging Standard
All logs across the backend application and Celery workers conform to structured JSON formatting via **structlog**:

```json
{
  "timestamp": "2026-11-21T16:20:00.123456Z",
  "level": "info",
  "logger": "convertxai.pdf",
  "event": "file_conversion_completed",
  "request_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "user_id": "usr_550e8400-e29b-41d4-a716-446655440000",
  "job_id": "job_987xyz",
  "tool": "pdf_to_docx",
  "duration_ms": 1420,
  "file_size_bytes": 4518290
}
```

### 9.3 Backup & Disaster Recovery Protocols
1. **Relational Database (PostgreSQL):** Automated point-in-time recovery (PITR) with continuous WAL archiving to an isolated, immutable S3 bucket; daily full snapshots with 30-day retention.
2. **Document Database (MongoDB Atlas):** Continuous cloud backups with 1-hour snapshot intervals and cross-region replica fallbacks.
3. **Object Storage (AWS S3):** Bucket versioning enabled; cross-region replication (CRR) with Object Lock to safeguard customer documents against accidental data loss or ransomware.
