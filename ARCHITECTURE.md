# 🏗️ ConvertX AI (DocuFlow AI) — Architecture Overview

## System Architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                           Client Layer                                       │
├──────────────────────────────────────────────────────────────────────────────┤
│  React 18 + Vite 5 + TypeScript                                             │
│  ├── Zustand (State Management)                                             │
│  ├── TanStack React Query (Server State + Caching)                          │
│  ├── React Router v6 (55+ lazy-loaded routes)                               │
│  ├── Framer Motion (Animations)                                             │
│  └── Tailwind CSS 3.4 (Styling)                                             │
└────────────────────────┬─────────────────────────────────────────────────────┘
                         │ REST API / SSE
┌────────────────────────▼─────────────────────────────────────────────────────┐
│                          API Gateway (Nginx)                                 │
│  ├── Reverse Proxy (Frontend + API)                                         │
│  ├── TLS Termination (Production)                                           │
│  └── Static Asset Serving                                                   │
└────────────────────────┬─────────────────────────────────────────────────────┘
                         │
┌────────────────────────▼─────────────────────────────────────────────────────┐
│                      Application Layer (FastAPI)                             │
├──────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌──────────────┐  ┌────────────┐  ┌───────────────┐      │
│  │ Auth Module  │  │ File Router  │  │ AI Router  │  │ Admin Router  │      │
│  │ (JWT+OAuth) │  │ (Upload/DL)  │  │ (RAG/OCR)  │  │ (Dashboard)   │      │
│  └─────────────┘  └──────────────┘  └────────────┘  └───────────────┘      │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────┐  ┌───────────────┐      │
│  │ PDF Router  │  │ Media Router │  │ Social DL  │  │ Payments      │      │
│  │ (27 tools)  │  │ (Img/Aud/Vid)│  │ (yt-dlp)   │  │ (Razorpay)    │      │
│  └─────────────┘  └──────────────┘  └────────────┘  └───────────────┘      │
├──────────────────────────────────────────────────────────────────────────────┤
│  Middleware Stack:                                                           │
│  RequestID → SecurityHeaders → MaxBodySize → Observability →                │
│  SessionMiddleware → CORS → GZip                                            │
└──────┬──────────────────┬──────────────────┬─────────────────────────────────┘
       │                  │                  │
┌──────▼───────┐  ┌───────▼──────┐  ┌────────▼────────┐
│   Database   │  │    Redis     │  │   File Storage   │
│  PostgreSQL  │  │  (Cache +    │  │  Local / AWS S3  │
│  + pgvector  │  │   Broker)    │  │                  │
│  / SQLite    │  │              │  │                  │
└──────────────┘  └───────┬──────┘  └──────────────────┘
                          │
                  ┌───────▼──────┐
                  │ Celery       │
                  │ Workers      │
                  │ ├── PDF      │
                  │ ├── Image    │
                  │ ├── Audio    │
                  │ ├── Video    │
                  │ ├── Email    │
                  │ └── Cleanup  │
                  ├──────────────┤
                  │ Celery Beat  │
                  │ (Scheduler)  │
                  └──────────────┘
```

## Service Boundaries

### API Layer (`app/api/`)
| Module | Responsibility | Auth Required |
|--------|---------------|---------------|
| `auth.py` | Registration, login, logout, token refresh, password reset, email verification | Partial |
| `oauth.py` | Google/Facebook OAuth2 callback handling | No |
| `files.py` | File upload, download, listing, deletion | Yes |
| `pdf_convert.py` | PDF → DOCX/PPTX/XLSX/JPG/MD/TXT conversion | No (rate-limited) |
| `pdf_edit.py` | Merge, split, rotate, watermark, compress, page manipulation | No (rate-limited) |
| `pdf_security.py` | Encrypt (AES-256), unlock password-protected PDFs | No (rate-limited) |
| `media.py` | Image/Audio/Video conversion, compression, cropping | No (rate-limited) |
| `ai_rag.py` | Document Q&A with RAG (chunk + embed + search) | Yes |
| `ai_summarize.py` | Document summarization, key insights | Yes |
| `ai_translate.py` | Multi-language document translation | Yes |
| `invoice.py` | AI invoice parsing → structured JSON | Yes |
| `social.py` | Social media video/audio download (yt-dlp) | No (rate-limited) |
| `payments.py` | Razorpay order creation, verification, webhooks | Yes |
| `admin.py` | User management, audit logs, system stats, support tickets | Admin only |
| `gdpr.py` | Data export, account deletion, consent management | Yes |
| `developer.py` | API key management, webhook endpoints, usage stats | Yes |

### Security Layer (`app/security/`)
| Module | Purpose |
|--------|---------|
| `auth.py` | JWT creation/validation, bcrypt hashing, token blacklisting |
| `dependencies.py` | FastAPI dependency injection for auth guards |
| `rate_limiter.py` | Redis sliding-window + in-memory fallback rate limiter |
| `file_validation.py` | Extension + MIME type validation |
| `file_validation_hardening.py` | Magic-byte deep inspection, executable detection |
| `ai_safety.py` | Prompt injection detection, AI output sanitization |
| `envelope_crypto.py` | AES-256 envelope encryption for sensitive data |
| `idempotency.py` | Request deduplication for payment/mutation endpoints |

### AI Provider Chain
```
User Request
    │
    ▼
┌─────────────────────────────────────────────┐
│          AIProviderManager                   │
│  ┌─────────┐  ┌─────────┐  ┌─────────────┐ │
│  │  Groq   │→ │ Gemini  │→ │  OpenAI     │ │
│  │ (Fast)  │  │ (Flash) │  │ (Fallback)  │ │
│  └─────────┘  └─────────┘  └─────────────┘ │
│         ↓ Circuit Breaker (3 failures = 60s skip)  │
│         ↓ Exponential Backoff on 429                │
│         ↓ Mock fallback (dev only)                  │
└─────────────────────────────────────────────┘
```

### Worker Queue Architecture
| Queue | Tasks | Priority |
|-------|-------|----------|
| `pdf_queue` | PDF conversion, batch processing | High |
| `media_queue` | Image/Audio/Video processing | Medium |
| `ai_queue` | AI inference, embedding generation | Medium |
| `default` | Email delivery, file cleanup, session purge | Low |
| `dead_letter_queue` | Failed tasks after max retries | Archive |

### Celery Beat Scheduled Jobs
| Schedule | Task | Purpose |
|----------|------|---------|
| Every 6 hours | `purge_expired_files_task` | Delete temp files older than 24h |
| Every 12 hours | `purge_expired_sessions_task` | Remove expired refresh tokens |
| Every 4 hours | `purge_expired_social_downloads_task` | Clean social media temp files |
| Monthly (1st) | `reset_monthly_quotas_task` | Reset user conversion counters |

## Data Flow: File Conversion

```
1. Client uploads file via POST /api/pdf/convert
2. API validates: auth → rate limit → file size → magic bytes → extension
3. File saved to local storage or S3
4. If Celery broker available: dispatch to worker queue
   Else: process synchronously in API thread
5. Worker processes file, saves output to storage
6. Job status updated in PostgreSQL
7. If user has webhook: dispatch notification via Celery
8. Client polls GET /api/jobs/{id} or receives SSE update
9. Client downloads result via signed URL
```

## Environment Configuration

All configuration flows through `app/config.py` using Pydantic Settings. Key environment variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `APP_ENV` | `development` | `development` / `production` |
| `DATABASE_URL` | `sqlite+aiosqlite:///./docuflow.db` | Async DB connection string |
| `REDIS_URL` | `redis://localhost:6379/0` | Cache + rate limiter |
| `CELERY_BROKER_URL` | `redis://localhost:6379/1` | Task queue broker |
| `AI_API_KEY` | _(empty)_ | Primary AI provider key |
| `GROQ_API_KEY` | _(empty)_ | Groq inference API |
| `STORAGE_PROVIDER` | `local` | `local` or `s3` |
| `DB_POOL_SIZE` | `10` | PostgreSQL connection pool size |
| `DB_MAX_OVERFLOW` | `20` | Extra connections beyond pool size |

## Security Model

1. **Authentication**: JWT access tokens (30 min) + refresh tokens (30 days) with JTI nonces
2. **Token Revocation**: Redis blacklist with in-memory fallback + TTL eviction
3. **Password Storage**: bcrypt with random salt
4. **File Uploads**: DEFAULT-DENY magic-byte validation + extension whitelist
5. **Path Traversal**: `os.path.commonpath` boundary enforcement
6. **Rate Limiting**: Per-endpoint Redis sliding window (auth=12/min, upload=25/min, AI=30/min)
7. **CORS**: Explicit origin allowlist, no wildcard with credentials
8. **Headers**: CSP, HSTS, X-Frame-Options, Referrer-Policy on all responses
9. **Production Guards**: Startup validator rejects insecure secrets
