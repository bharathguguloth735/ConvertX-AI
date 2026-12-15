# ConvertXAI REST API — Comprehensive Developer & API Usage Guide

Welcome to the **ConvertXAI REST API** documentation. ConvertXAI is an enterprise-grade, high-throughput document conversion, compression, manipulation, media processing, and document intelligence platform built on **FastAPI**, **Celery**, **Redis**, and modern AI models.

---

## 📑 Table of Contents

1. [Architecture & Getting Started](#1-architecture--getting-started)
   - [Base URLs](#base-urls)
   - [API Routing & Transparent Versioning](#api-routing--transparent-versioning)
   - [Authentication Models](#authentication-models)
   - [Standard Request & Response Headers](#standard-request--response-headers)
2. [Universal Error Handling (RFC 7807)](#2-universal-error-handling-rfc-7807)
   - [Standard Error Envelope](#standard-error-envelope)
   - [Error Taxonomy & Status Codes](#error-taxonomy--status-codes)
   - [Validation Error Format (HTTP 422)](#validation-error-format-http-422)
3. [Rate Limiting & Tier Quotas](#3-rate-limiting--tier-quotas)
   - [Rate Limit Headers](#rate-limit-headers)
   - [Account Tier Privileges & Limits](#account-tier-privileges--limits)
   - [Handling 429 Too Many Requests](#handling-429-too-many-requests)
4. [Section 1: Authentication & User Accounts](#4-section-1-authentication--user-accounts)
   - [`POST /api/auth/register`](#post-apiauthregister)
   - [`POST /api/auth/login`](#post-apiauthlogin)
   - [`POST /api/auth/refresh`](#post-apiauthrefresh)
   - [`POST /api/auth/logout`](#post-apiauthlogout)
   - [`GET /api/auth/me`](#get-apiauthme)
   - [`POST /api/auth/forgot-password`](#post-apiauthforgot-password)
   - [`POST /api/auth/reset-password`](#post-apiauthreset-password)
   - [OAuth2 Social Authentication](#oauth2-social-authentication)
5. [Section 2: File Operations & Storage](#5-section-2-file-operations--storage)
   - [Upload Constraints & Size Limits](#upload-constraints--size-limits)
   - [`POST /api/files/upload`](#post-apifilesupload)
   - [`GET /api/files/{file_id}`](#get-apifilesfile_id)
   - [`GET /api/files`](#get-apifiles)
   - [`GET /api/files/raw/{path}` (Signed Download)](#get-apifilesrawpath-signed-download)
   - [`DELETE /api/files/{file_id}`](#delete-apifilesfile_id)
6. [Section 3: PDF Tools Suite](#6-section-3-pdf-tools-suite)
   - [Synchronous vs. Asynchronous Job Processing](#synchronous-vs-asynchronous-job-processing)
   - [`POST /api/pdf/merge`](#post-apipdfmerge)
   - [`POST /api/pdf/split`](#post-apipdfsplit)
   - [`POST /api/pdf/compress`](#post-apipdfcompress)
   - [`POST /api/pdf/rotate`](#post-apipdfrotate)
   - [`POST /api/pdf/protect`](#post-apipdfprotect)
   - [`POST /api/pdf/unlock`](#post-apipdfunlock)
   - [`POST /api/pdf/watermark`](#post-apipdfwatermark)
   - [`POST /api/pdf/convert`](#post-apipdfconvert)
   - [`POST /api/pdf/ocr`](#post-apipdfocr)
   - [Additional PDF Utilities](#additional-pdf-utilities)
7. [Section 4: AI Document Intelligence Tools](#7-section-4-ai-document-intelligence-tools)
   - [`POST /api/ai/ask` (Cross-Modal Document RAG)](#post-apiaiask-cross-modal-document-rag)
   - [`POST /api/ai/summarize`](#post-apiaisummarize)
   - [`POST /api/ai/analyze` (Invoice & Resume Extraction)](#post-apiaianalyze-invoice--resume-extraction)
   - [`POST /api/ai/translate`](#post-apiaitranslate)
   - [`POST /api/ai/classify`](#post-apiaiclassify)
8. [Section 5: Media Tools Suite](#8-section-5-media-tools-suite)
   - [Image Tools Suite (`/api/media/image/*` or `/api/image/*`)](#image-tools-suite)
   - [Audio Tools Suite (`/api/media/audio/*` or `/api/audio/*`)](#audio-tools-suite)
   - [Video Tools Suite (`/api/media/video/*` or `/api/video/*`)](#video-tools-suite)
9. [Section 6: Social Media Downloader](#9-section-6-social-media-downloader)
   - [`POST /api/social/validate`](#post-apisocialvalidate)
   - [`POST /api/social/analyze`](#post-apisocialanalyze)
   - [`POST /api/social/download`](#post-apisocialdownload)
10. [Section 7: Batch Processing](#10-section-7-batch-processing)
    - [`POST /api/batch/convert`](#post-apibatchconvert)
11. [Section 8: Asynchronous Jobs & Polling](#11-section-8-asynchronous-jobs--polling)
    - [`GET /api/jobs/{job_id}`](#get-apijobsjob_id)
    - [`GET /api/jobs/{job_id}/stream-progress` (SSE)](#get-apijobsjob_idstream-progress-sse)
    - [`POST /api/jobs/{job_id}/cancel`](#post-apijobsjob_idcancel)
    - [`GET /api/jobs/`](#get-apijobs)
12. [Section 9: Developer API & Webhooks](#12-section-9-developer-api--webhooks)
    - [API Key Authentication](#api-key-authentication)
    - [`POST /api/developer/keys` (Create API Key)](#post-apideveloperkeys-create-api-key)
    - [`GET /api/developer/keys` (List API Keys)](#get-apideveloperkeys-list-api-keys)
    - [`DELETE /api/developer/keys/{key_id}` (Revoke API Key)](#delete-apideveloperkeyskey_id-revoke-api-key)
    - [`POST /api/convert` (Public REST Endpoint)](#post-apiconvert-public-rest-endpoint)
    - [Webhooks Integration & HMAC Verification](#webhooks-integration--hmac-verification)
13. [Section 10: Health & Monitoring](#13-section-10-health--monitoring)
    - [`GET /health/live`](#get-healthlive)
    - [`GET /health/ready`](#get-healthready)
    - [`GET /metrics`](#get-metrics)
14. [Code Integration Examples](#14-code-integration-examples)
    - [Python (`httpx` / `requests`)](#python-httpx--requests)
    - [Node.js / TypeScript (`fetch`)](#nodejs--typescript-fetch)
    - [Bash Automated Workflow](#bash-automated-workflow)

---

## 1. Architecture & Getting Started

### Base URLs

| Environment | Base URL | Notes |
|:---|:---|:---|
| **Local Development** | `http://localhost:8000` | Default FastAPI backend development port |
| **Production** | `https://convertxai.com` | TLS 1.3 enforced, DDoS mitigated via Cloudflare |

### API Routing & Transparent Versioning

All primary API operations are served under the `/api/` prefix.

ConvertXAI features a transparent **`ApiVersionRoutingMiddleware`**:
- Any request directed to `/api/v1/*` is transparently routed directly to `/api/*` handlers internally (e.g. `/api/v1/auth/login` maps identically to `/api/auth/login`).
- Explicit versioned endpoints (such as `/api/v1/convert`) are handled directly by their dedicated public v1 controllers.
- This architecture guarantees backwards compatibility for legacy integrations while presenting a unified, future-proof API surface.

### Authentication Models

ConvertXAI supports two distinct authentication mechanisms:

1. **User JWT Bearer Authentication (Standard)**
   - Used for interactive web/mobile client sessions.
   - Header: `Authorization: Bearer <JWT_ACCESS_TOKEN>`
   - Token Validity: 30 minutes for access token; 7 days for refresh token.
   - Issued via `/api/auth/login` or OAuth2 callback.

2. **Developer API Key Authentication (B2B & Scripts)**
   - Used for automated server-to-server workflows and headless scripts.
   - Header: `X-API-Key: df_live_xxxxxxxxxxxxxxxxxxxxxxxx` **OR** `Authorization: Bearer df_live_xxxxxxxxxxxxxxxxxxxxxxxx`
   - Generated via `/api/developer/keys` (available to Pro, Business, and Enterprise plans).

### Standard Request & Response Headers

#### Request Headers

| Header | Format | Required | Description |
|:---|:---|:---|:---|
| `Authorization` | `Bearer <token>` | Conditional | User JWT access token or developer API key |
| `X-API-Key` | `df_live_...` | Conditional | Developer secret key (alternative to Bearer) |
| `Content-Type` | MIME string | Yes (for bodies) | `application/json` or `multipart/form-data` |
| `X-Request-ID` | UUID string | Optional | Client correlation ID (auto-generated if omitted) |

#### Response Headers

| Header | Description |
|:---|:---|
| `X-Request-ID` | Unique correlation identifier attached to server logs for distributed tracing |
| `X-Process-Time-Ms` | Execution duration on backend in milliseconds |
| `ETag` | Cryptographic SHA-256 entity tag for HTTP 304 cache validation |
| `Cache-Control` | Caching directives (`public, max-age=...` or `private, no-cache`) |
| `Retry-After` | Cooldown period in seconds sent during HTTP 429 rate limit events |

---

## 2. Universal Error Handling (RFC 7807)

ConvertXAI enforces the **IETF RFC 7807 (Problem Details for HTTP APIs)** standard across all errors. Every non-2xx status code returns a predictable, structured JSON payload.

### Standard Error Envelope

```json
{
  "status": 404,
  "error_code": "RESOURCE_NOT_FOUND",
  "message": "The requested file 'fil_77b10c' was not found or has expired.",
  "details": null,
  "timestamp": "2026-11-21T16:15:30.123456+00:00",
  "request_id": "8f12a9bc-341e-4dfb-90f7-18c7e923e441",
  "path": "/api/files/fil_77b10c"
}
```

### Error Taxonomy & Status Codes

| Status | Error Code | Description | Typical Cause |
|:---|:---|:---|:---|
| `400` | `BAD_REQUEST` | Syntax or parameter error | Missing required form field or invalid operation name |
| `401` | `UNAUTHORIZED` | Authentication missing or invalid | Expired JWT, blacklisted token, or missing header |
| `403` | `FORBIDDEN` | Access denied or quota exceeded | Attempting to access another user's file (IDOR guard) |
| `404` | `NOT_FOUND` | Resource not located | File, Job, or API Key ID does not exist |
| `409` | `RESOURCE_CONFLICT` | Uniqueness constraint violation | Email or username already registered |
| `413` | `PAYLOAD_TOO_LARGE` | File exceeds maximum allowable bytes | Exceeds tier limit or absolute 600 MB body ceiling |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Magic-byte or MIME mismatch | Uploading `.exe`, `.sh`, or corrupt header data |
| `422` | `VALIDATION_FAILED` | Pydantic schema validation error | Password doesn't meet complexity criteria |
| `429` | `TOO_MANY_REQUESTS` | Rate limit threshold breached | Exceeded request limit; check `Retry-After` |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected internal exception | Unhandled server error (correlated via `request_id`) |
| `502` | `BAD_GATEWAY` | External provider error | AI engine or upstream service failure |
| `503` | `SERVICE_UNAVAILABLE` | Dependent subsystem offline | Redis cache or storage subsystem unavailable |

### Validation Error Format (HTTP 422)

When a request payload fails Pydantic schema validation, the `details` field contains an array of specific field-level validation errors:

```json
{
  "status": 422,
  "error_code": "VALIDATION_FAILED",
  "message": "Request validation failed for one or more fields.",
  "details": [
    {
      "field": "password",
      "message": "Password must contain at least one special character",
      "type": "value_error"
    },
    {
      "field": "email",
      "message": "value is not a valid email address",
      "type": "value_error"
    }
  ],
  "timestamp": "2026-11-21T16:15:30.123456+00:00",
  "request_id": "7b83d1c4-640a-412e-9df1-e7a91fc0218e",
  "path": "/api/auth/register"
}
```

---

## 3. Rate Limiting & Tier Quotas

API usage is governed by an intelligent Redis sliding-window rate limiter with automatic in-memory fallback.

### Rate Limit Headers

When calling rate-limited endpoints, the response includes standard telemetry headers:

```http
HTTP/1.1 200 OK
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 58
X-RateLimit-Reset: 1732204800
```

When a rate limit is exceeded:

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 60

{
  "status": 429,
  "error_code": "TOO_MANY_REQUESTS",
  "message": "Rate limit exceeded: 60 requests per 1 minute. Please retry after 60 seconds.",
  "details": null,
  "timestamp": "2026-11-21T16:15:30.123456+00:00",
  "request_id": "3e9b11fa-8088-4695-9ab3-01826f58f001",
  "path": "/api/pdf/convert"
}
```

### Account Tier Privileges & Limits

| Parameter | Free / Guest | Student | Pro | Business / Enterprise |
|:---|:---|:---|:---|:---|
| **Max PDF File Size** | 10 MB | 50 MB | 200 MB | 500 MB |
| **Max Image File Size** | 10 MB | 20 MB | 50 MB | 100 MB |
| **Max Audio File Size** | 25 MB | 50 MB | 100 MB | 250 MB |
| **Max Video File Size** | 50 MB | 100 MB | 500 MB | 1 GB |
| **Storage Quota** | 100 MB | 2 GB | 20 GB | 100 GB+ |
| **Monthly Conversions** | 10 / mo | 100 / mo | 1,000 / mo | Unlimited |
| **AI Q&A / Requests** | 0 / mo | 50 / mo | 500 / mo | Unlimited |
| **Batch File Limit** | ❌ None | 10 files | 50 files | 50 files |
| **Developer REST API** | ❌ Disabled | ❌ Disabled | 1,000 req/min | 5,000 req/min |
| **Priority Worker Queue**| Normal | Normal | High Priority | Dedicated Queue |

### Handling 429 Too Many Requests

Clients must inspect the `Retry-After` header (in seconds) and implement **exponential backoff with jitter**:

$$\text{Delay} = \min(\text{Retry-After}, 2^{\text{attempt}} + \text{random\_uniform}(0, 1))$$

---

## 4. Section 1: Authentication & User Accounts

Authentication endpoints manage user registration, credential login, dual-token JWT lifecycle, password recovery, and OAuth2 identity linking.

### `POST /api/auth/register`

Register a new ConvertXAI user account.

#### Request Parameters (JSON)
- `email` (string, required): Valid email address.
- `username` (string, required): 3–50 alphanumeric characters (plus `.`, `_`, `-`).
- `password` (string, required): Minimum 8 characters; must contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special symbol (`[!@#$%^&*...]`).
- `full_name` (string, optional): User's legal or display name.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "developer@example.com",
    "username": "dev_alex",
    "password": "SecurePassword123!",
    "full_name": "Alex Mercer"
  }'
```

#### Example Response (`201 Created`)
```json
{
  "id": "usr_9b1a82f0",
  "email": "developer@example.com",
  "username": "dev_alex",
  "full_name": "Alex Mercer",
  "avatar_url": null,
  "role": "user",
  "plan": "free",
  "is_active": true,
  "is_email_verified": false,
  "storage_used_bytes": 0,
  "ai_requests_used": 0,
  "conversions_used": 0
}
```

---

### `POST /api/auth/login`

Authenticate using user credentials. Returns both a short-lived **access token** and a long-lived **refresh token**. Also sets a secure `HttpOnly` cookie for browser clients.

> [!IMPORTANT]
> **Brute-Force Lockout Policy**: After 5 consecutive failed login attempts within 5 minutes, the account is temporarily locked for 15 minutes (`HTTP 429`).

#### Request Parameters
Accepts both `application/json` and `application/x-www-form-urlencoded`:
- `email` or `username` (string, required)
- `password` (string, required)

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "developer@example.com",
    "password": "SecurePassword123!"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "dGhpcy1pcy1hLXNlY3VyZS1yZWZyZXNo...",
  "token_type": "bearer",
  "user": {
    "id": "usr_9b1a82f0",
    "email": "developer@example.com",
    "username": "dev_alex",
    "full_name": "Alex Mercer",
    "role": "user",
    "plan": "free",
    "is_active": true,
    "is_email_verified": false,
    "storage_used_bytes": 0,
    "ai_requests_used": 0,
    "conversions_used": 0
  }
}
```

---

### `POST /api/auth/refresh`

Exchange an active refresh token for a newly rotated access token and a refreshed token pair.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/refresh" \
  -H "Content-Type: application/json" \
  -d '{
    "refresh_token": "dGhpcy1pcy1hLXNlY3VyZS1yZWZyZXNo..."
  }'
```

#### Example Response (`200 OK`)
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.new_access...",
  "refresh_token": "dGhpcy1pcy1hLXNlY3VyZS1yZWZyZXNo.rotated...",
  "token_type": "bearer",
  "user": { ... }
}
```

---

### `POST /api/auth/logout`

Revokes the active session and **blacklists the access token JTI** in Redis for the remainder of its natural lifespan.

#### Request Parameters (JSON, Optional)
- `refresh_token` (string, optional): Specific refresh token to invalidate.
- `all_devices` (boolean, default: `false`): If `true`, revokes all active sessions across all devices.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/logout" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "all_devices": false
  }'
```

#### Example Response (`200 OK`)
```json
{
  "message": "Logged out from this device successfully",
  "all_devices": false
}
```

---

### `GET /api/auth/me`

Retrieve the full profile and quota usage counters for the authenticated caller.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/auth/me" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK`)
```json
{
  "id": "usr_9b1a82f0",
  "email": "developer@example.com",
  "username": "dev_alex",
  "full_name": "Alex Mercer",
  "avatar_url": "https://convertxai.com/static/avatars/alex.png",
  "role": "user",
  "plan": "pro",
  "is_active": true,
  "is_email_verified": true,
  "storage_used_bytes": 48291040,
  "ai_requests_used": 14,
  "conversions_used": 68
}
```

---

### `POST /api/auth/forgot-password`

Request a password reset email. The endpoint returns an immediate 200 response (<20ms) with a generic message to prevent email enumeration.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/forgot-password" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "developer@example.com"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "message": "If that email is registered in our system, a password reset link has been dispatched."
}
```

---

### `POST /api/auth/reset-password`

Reset account password using a single-use signed cryptographic token received via email.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/auth/reset-password" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.reset_token...",
    "new_password": "NewUltraSecurePassword456!"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "message": "Password has been successfully updated. All active sessions have been terminated. Please log in again."
}
```

---

### OAuth2 Social Authentication

ConvertXAI provides federated social login using Google and Facebook OAuth2 / OpenID Connect.

#### Endpoints
- **Google OAuth Login**: `GET /api/oauth/google` (also mapped to `GET /api/auth/oauth/google/login`)
- **Facebook OAuth Login**: `GET /api/oauth/facebook` (also mapped to `GET /api/auth/oauth/facebook/login`)

#### Flow
1. Redirect the user's browser to `GET /api/oauth/google` or `GET /api/oauth/facebook`.
2. The user authenticates with Google/Facebook and consents to share email and profile.
3. Upstream redirects to ConvertXAI callback handler (`/api/auth/oauth/{provider}/callback`).
4. The server creates or links the account, initializes a session, and redirects to:
   ```
   https://convertxai.com/auth/callback#access_token=<JWT>&refresh_token=<REFRESH>
   ```
5. Frontend extracts tokens from the URL fragment and stores them securely.

---

## 5. Section 2: File Operations & Storage

The file subsystem handles multi-category uploads, strict magic-byte validation, ClamAV antivirus scanning, quota management, and IDOR-safe access control.

### Upload Constraints & Size Limits

| Category | Default Max Size | Supported Content Types |
|:---|:---|:---|
| **PDF Documents** | 50 MB (200MB Pro) | `application/pdf` |
| **Images** | 20 MB (50MB Pro) | `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/tiff`, `image/avif`, `image/bmp` |
| **Audio** | 100 MB | `audio/mpeg`, `audio/wav`, `audio/aac`, `audio/ogg`, `audio/flac`, `audio/m4a` |
| **Video** | 500 MB (1GB Ent) | `video/mp4`, `video/webm`, `video/quicktime`, `video/x-msvideo`, `video/x-matroska` |
| **Absolute Cap** | 600 MB | Any single upload above 600 MB is rejected via `MaxBodySizeMiddleware` |

> [!WARNING]
> All incoming uploads undergo a **Default-Deny Magic Byte Inspection**. Executables (`.exe`, `.dll`, `.bin`), shell scripts (`.sh`, `.bat`, `.ps1`), and active HTML/SVG scripts are strictly blocked (`HTTP 415`).

---

### `POST /api/files/upload`

Upload a file for conversion, transformation, or AI indexing.

#### Request (Multipart Form-Data)
- `file` (binary, required): Target file to upload.
- `category` (string, optional): One of `pdf`, `image`, `audio`, `video`, `document`.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/files/upload" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@financial_report.pdf" \
  -F "category=pdf"
```

#### Example Response (`201 Created` / `200 OK`)
```json
{
  "id": "c71a399f-7a42-4f11-8c44-5ee891001a1e",
  "filename": "financial_report.pdf",
  "mime_type": "application/pdf",
  "size": 4194304,
  "status": "uploaded"
}
```

---

### `GET /api/files/{file_id}`

Retrieve metadata and download state for a file.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/files/c71a399f-7a42-4f11-8c44-5ee891001a1e" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK`)
```json
{
  "id": "c71a399f-7a42-4f11-8c44-5ee891001a1e",
  "filename": "financial_report.pdf",
  "mime_type": "application/pdf",
  "size": 4194304,
  "status": "completed",
  "category": "pdf",
  "tool_type": "upload",
  "created_at": "2026-11-21T16:20:00Z",
  "download_url": "/api/files/download/c71a399f-7a42-4f11-8c44-5ee891001a1e"
}
```

---

### `GET /api/files`

List uploaded and converted files belonging to the authenticated user.

#### Query Parameters
- `page` (int, default: 1): Page index.
- `per_page` (int, default: 20, max: 100): Results per page.
- `category` (string, optional): Filter by `pdf`, `image`, `audio`, `video`, `document`.
- `status` (string, optional): Filter by `uploaded`, `processing`, `completed`, `failed`.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/files?page=1&per_page=10&category=pdf" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK`)
```json
{
  "total": 45,
  "page": 1,
  "per_page": 10,
  "items": [
    {
      "id": "c71a399f-7a42-4f11-8c44-5ee891001a1e",
      "filename": "financial_report.pdf",
      "mime_type": "application/pdf",
      "size": 4194304,
      "status": "completed",
      "category": "pdf",
      "tool_type": "compress",
      "is_output": true,
      "created_at": "2026-11-21T16:20:00Z",
      "download_url": "/api/files/download/c71a399f-7a42-4f11-8c44-5ee891001a1e"
    }
  ]
}
```

---

### `GET /api/files/raw/{path}` (Signed Download)

Direct raw file download from storage. Access requires a valid, time-limited cryptographic signed token.

#### Query Parameters
- `token` (string, required for private files): HMAC signed verification token.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/files/raw/outputs/user_123/doc_compressed.pdf?token=a8f901c..." \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  --output "downloaded_file.pdf"
```

#### Response
Streams the file binary with appropriate headers:
```http
HTTP/1.1 200 OK
Content-Type: application/pdf
Content-Disposition: attachment; filename="doc_compressed.pdf"; filename*=UTF-8''doc_compressed.pdf
ETag: W/"1732204800-4194304"
Cache-Control: private, max-age=3600
```

---

### `DELETE /api/files/{file_id}`

Permanently delete a file from disk/S3 and soft-delete the database record. Automatically decrements the user's `storage_used_bytes` quota.

#### Example Request
```bash
curl -X DELETE "http://localhost:8000/api/files/c71a399f-7a42-4f11-8c44-5ee891001a1e" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK`)
```json
{
  "message": "File deleted"
}
```

---

## 6. Section 3: PDF Tools Suite

The PDF Tools Suite is mounted under the `/api/pdf/` route prefix.

### Synchronous vs. Asynchronous Job Processing

- **Small files (< 15 MB)**: Processed synchronously and completed directly within the HTTP response (typically 200ms–2s).
- **Large files (≥ 15 MB)**: Automatically offloaded to Celery background workers. The endpoint returns `202 Accepted` with a `job_id`. Clients track execution via `GET /api/jobs/{job_id}`.

---

### `POST /api/pdf/merge`

Merge 2 to 20 PDF files into a single unified document.

#### Request (Multipart Form-Data)
- `files` (array of binaries, required): 2 to 20 PDF files in the desired merge order.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/merge" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "files=@chapter1.pdf" \
  -F "files=@chapter2.pdf" \
  -F "files=@chapter3.pdf"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "90e1f4bc-8d99-4a01-b3b4-e771c990bfa2",
  "filename": "chapter1_merged.pdf",
  "download_url": "/api/files/download/90e1f4bc-8d99-4a01-b3b4-e771c990bfa2",
  "size": 9182300,
  "pages": 42
}
```

---

### `POST /api/pdf/split`

Split a PDF document into multiple files based on chunks, custom page ranges, or even/odd page parity.

#### Request (Multipart Form-Data)
- `file` (binary, required): Target PDF document.
- `split_mode` (string, default: `"chunk"`): One of `"chunk"`, `"range"`, or `"even_odd"`.
- `pages_per_split` (int, default: 1): Pages per chunk when mode is `"chunk"`.
- `ranges` (string, optional): Comma-separated ranges when mode is `"range"` (e.g. `"1-3, 5, 8-12"`).

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/split" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@annual_report.pdf" \
  -F "split_mode=range" \
  -F "ranges=1-2, 5-8"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "parts": [
    {
      "part": 1,
      "file_id": "b109e20a-f01a-4d43-85e7-a90f12c30001",
      "filename": "annual_report_range_1-2.pdf",
      "download_url": "/api/files/download/b109e20a-f01a-4d43-85e7-a90f12c30001"
    },
    {
      "part": 2,
      "file_id": "b109e20a-f01a-4d43-85e7-a90f12c30002",
      "filename": "annual_report_range_5-8.pdf",
      "download_url": "/api/files/download/b109e20a-f01a-4d43-85e7-a90f12c30002"
    }
  ]
}
```

---

### `POST /api/pdf/compress`

Compress PDF file size while retaining visual text and vector fidelity.

#### Request (Multipart Form-Data)
- `file` (binary, required): PDF to compress.
- `quality` (int, default: 75): Compression quality slider (1–100).
- `target_kb` (int, optional): Desired output ceiling in kilobytes.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/compress" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@heavy_presentation.pdf" \
  -F "quality=65"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "4e1a0b59-9941-47c3-8f00-112c8e3909a1",
  "filename": "heavy_presentation_compressed.pdf",
  "download_url": "/api/files/download/4e1a0b59-9941-47c3-8f00-112c8e3909a1",
  "original_size": 25165824,
  "compressed_size": 6291456,
  "reduction_percent": 75.0
}
```

---

### `POST /api/pdf/rotate`

Rotate all or specified pages by 90°, 180°, or 270°.

#### Request (Multipart Form-Data)
- `file` (binary, required): PDF document.
- `angle` (int, default: 90): Clockwise rotation angle (`90`, `180`, `270`).

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/rotate" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@scanned_pages.pdf" \
  -F "angle=90"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "7f80da12-1a4e-4f19-91a0-98ccbe3010ef",
  "filename": "scanned_pages_rotated.pdf",
  "download_url": "/api/files/download/7f80da12-1a4e-4f19-91a0-98ccbe3010ef"
}
```

---

### `POST /api/pdf/protect`

Encrypt a PDF document with military-grade AES-256 password protection.

#### Request (Multipart Form-Data)
- `file` (binary, required): PDF document.
- `password` (string, required): Encryption password.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/protect" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@confidential_report.pdf" \
  -F "password=SuperSecretPassword99!"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "31b088de-4809-4781-a392-f01a337199bc",
  "filename": "confidential_report_protected.pdf",
  "download_url": "/api/files/download/31b088de-4809-4781-a392-f01a337199bc"
}
```

---

### `POST /api/pdf/unlock`

Remove password encryption from a protected PDF document.

#### Request (Multipart Form-Data)
- `file` (binary, required): Password-protected PDF.
- `password` (string, required): Decryption password.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/unlock" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@confidential_report_protected.pdf" \
  -F "password=SuperSecretPassword99!"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "55c910aa-231a-4d22-b091-89fa21e54012",
  "filename": "confidential_report_protected_unlocked.pdf",
  "download_url": "/api/files/download/55c910aa-231a-4d22-b091-89fa21e54012"
}
```

---

### `POST /api/pdf/watermark`

Apply custom text or continuous diagonal security watermarks across all pages.

#### Request (Multipart Form-Data)
- `file` (binary, required): PDF document.
- `text` (string, default: `"CONFIDENTIAL"`): Watermark text stamp.
- `mode` (string, default: `"continuous"`): `"continuous"` (tiled) or `"single"` (centered).
- `font_size` (int, default: 32)
- `font_color` (string, default: `"#64748b"`)
- `opacity` (float, default: 0.3): Transparency level (0.05 to 1.0).
- `rotation` (int, default: 45): Rotation angle in degrees.
- `layer` (string, default: `"background"`): `"background"` or `"foreground"`.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/watermark" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@internal_draft.pdf" \
  -F "text=INTERNAL USE ONLY" \
  -F "opacity=0.25" \
  -F "rotation=45"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "01af8920-55e1-4bb2-a102-39bf781190cd",
  "filename": "internal_draft_watermarked.pdf",
  "download_url": "/api/files/download/01af8920-55e1-4bb2-a102-39bf781190cd"
}
```

---

### `POST /api/pdf/convert`

Convert between PDF and Microsoft Office, images, or markup formats.

#### Supported Operations
- **PDF to Other**: `to_docx`, `to_txt`, `to_md`, `to_jpg`, `to_png`, `to_pptx`, `to_xlsx`, `to_pdfa`
- **Other to PDF**: `docx_to_pdf`, `xlsx_to_pdf`, `pptx_to_pdf`, `jpg_to_pdf`, `html_to_pdf`
- **Word to Other**: `word_to_txt`, `word_to_md`, `word_to_html`, `word_to_xml`, `word_to_rtf`, `word_to_odt`

#### Request (Multipart Form-Data)
- `file` (binary, required): Document to convert.
- `operation` (string, required): Operation identifier (e.g. `to_docx`, `docx_to_pdf`).

#### Example Request (Synchronous — <15MB)
```bash
curl -X POST "http://localhost:8000/api/pdf/convert" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@whitepaper.pdf" \
  -F "operation=to_docx"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "e91b40ca-34e1-4f99-90bc-88a1005fbc31",
  "download_url": "/api/files/download/e91b40ca-34e1-4f99-90bc-88a1005fbc31",
  "filename": "whitepaper_to_docx.docx",
  "size": 1845200,
  "processing_time_sec": 1.25
}
```

#### Example Response (Asynchronous — Large File ≥15MB)
```json
{
  "status": "processing",
  "job_id": "job_77b10c82f9"
}
```

---

### `POST /api/pdf/ocr`

Extract text from scanned PDFs and rasterized document pages using optical character recognition, outputting searchable text or a reconstructed searchable PDF.

#### Request (Multipart Form-Data)
- `file` (binary, required): Scanned PDF document or image.
- `language` (string, default: `"eng"`): OCR language code (e.g. `"eng"`, `"spa"`, `"deu"`, `"fra"`).
- `output_format` (string, default: `"pdf"`): `"pdf"` (searchable PDF) or `"txt"` (raw extracted text).

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/pdf/ocr" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@scanned_receipt.pdf" \
  -F "language=eng" \
  -F "output_format=pdf"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "output_file_id": "67da10e4-99cf-41ab-bc92-56784300bbac",
  "filename": "scanned_receipt_ocr.pdf",
  "download_url": "/api/files/download/67da10e4-99cf-41ab-bc92-56784300bbac",
  "detected_language": "eng",
  "confidence_score": 0.984
}
```

---

### Additional PDF Utilities

| Endpoint | Method | Description |
|:---|:---|:---|
| `/api/pdf/info` | `POST` | Inspect page count, metadata, fonts, author, creation date |
| `/api/pdf/render-preview` | `POST` | Render pages as high-resolution PNG previews for browser canvases |
| `/api/pdf/images-to-pdf` | `POST` | Combine up to 20 images (`.jpg`, `.png`, `.webp`) into a PDF |
| `/api/pdf/scan-pii` | `POST` | Identify and report sensitive PII (Social Security, Credit Cards, Emails) |
| `/api/pdf/repair` | `POST` | Repair corrupted or damaged PDF cross-reference tables |

---

## 7. Section 4: AI Document Intelligence Tools

Mounted under `/api/ai/`, these endpoints leverage state-of-the-art LLMs (Gemini 2.0 Flash / GPT-4o) with strict safety boundaries, prompt injection sanitization, and hybrid RAG chunking.

---

### `POST /api/ai/ask` (Cross-Modal Document RAG)

Ask questions across one or multiple uploaded documents. Chunks the document vector space, runs semantic embedding retrieval, and returns an answer with grounded citations.

> [!TIP]
> **Real-Time Streaming**: Use `POST /api/ai/ask-document/stream` for token-by-token Server-Sent Events (`text/event-stream`).

#### Request Parameters (JSON)
- `question` (string, required): Query or prompt.
- `file_id` (string, optional): Specific target document ID.
- `document_ids` (array of strings, optional): Multi-doc synthesis across multiple files.
- `model` (string, default: `"gemini-2.0-flash"`): LLM model engine.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/ai/ask" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "file_id": "c71a399f-7a42-4f11-8c44-5ee891001a1e",
    "question": "What was the year-over-year revenue growth in Q3?"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "answer": "According to Section 4.2 of the report, Q3 year-over-year revenue grew by 24.8%, driven primarily by expansion in cloud subscriptions.",
  "citations": [
    {
      "page_number": 14,
      "snippet": "Q3 2026 total revenue reached $18.2M representing a 24.8% YoY growth over Q3 2025 ($14.6M)."
    }
  ],
  "model_used": "gemini-2.0-flash"
}
```

---

### `POST /api/ai/summarize`

Generate executive summaries, key bullet takeaways, or TL;DR briefs of raw text or documents.

#### Request Parameters (JSON)
- `text` (string, optional): Raw string to summarize.
- `file_id` (string, optional): ID of an uploaded file.
- `style` (string, default: `"bullet"`): One of `"bullet"`, `"executive"`, `"concise"`, `"technical"`.
- `model` (string, default: `"gemini-2.0-flash"`)

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/ai/summarize" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "file_id": "c71a399f-7a42-4f11-8c44-5ee891001a1e",
    "style": "executive"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "summary": "Executive Summary:\n• Operational efficiency increased by 32% following pipeline automation.\n• Enterprise clients grew from 140 to 310 across North America.\n• Net operating margin expanded to 18.5%.",
  "style": "executive",
  "word_count": 48
}
```

---

### `POST /api/ai/analyze` (Invoice & Resume Extraction)

Extract structured entity fields from complex real-world documents (invoices, receipts, resumes).

#### Request Parameters (JSON or Multipart Form)
- `file_id` (string, optional): Document ID.
- `doc_type` (string, default: `"invoice"`): `"invoice"` or `"resume"`.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/ai/analyze" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "file_id": "fil_inv_980123",
    "doc_type": "invoice"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "vendor": "Amazon Web Services",
  "invoice_number": "INV-2026-9081",
  "invoice_date": "2026-11-01",
  "due_date": "2026-11-15",
  "currency": "USD",
  "subtotal": 4200.00,
  "tax": 378.00,
  "total": 4578.00,
  "line_items": [
    {
      "description": "EC2 Compute Instances",
      "quantity": 1,
      "unit_price": 3200.00,
      "total": 3200.00
    },
    {
      "description": "S3 Standard Storage",
      "quantity": 1,
      "unit_price": 1000.00,
      "total": 1000.00
    }
  ]
}
```

---

### `POST /api/ai/translate`

High-fidelity document and text translation across 50+ languages with domain terminology preservation.

#### Request Parameters (JSON)
- `text` (string, required): Source text.
- `target_language` (string, required): Target language (e.g. `"es"`, `"fr"`, `"de"`, `"zh"`, `"ja"`, `"hi"`).
- `source_language` (string, optional): Detected automatically if omitted.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/ai/translate" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "text": "ConvertXAI provides lightning-fast document conversion with enterprise security.",
    "target_language": "es"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "translated_text": "ConvertXAI proporciona conversión de documentos ultrarrápida con seguridad empresarial.",
  "target_language": "es"
}
```

---

### `POST /api/ai/classify`

Classify an arbitrary document or text into standardized industry document taxonomies.

#### Example Request (Multipart Form-Data)
```bash
curl -X POST "http://localhost:8000/api/ai/classify" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@unknown_scan.pdf"
```

#### Example Response (`200 OK`)
```json
{
  "category": "Contract / Agreement",
  "confidence": 0.965,
  "detected_entities": ["Non-Disclosure Agreement", "Effective Date", "Governing Law"],
  "language": "en"
}
```

---

## 8. Section 5: Media Tools Suite

Media routes are accessible via `/api/media/image/*`, `/api/media/audio/*`, and `/api/media/video/*` (and directly via `/api/image/*`, `/api/audio/*`, `/api/video/*`).

### Image Tools Suite

#### 1. Crop Image (`POST /api/image/crop`)
- Form Fields: `file`, `x` (int), `y` (int), `width` (int), `height` (int)
```bash
curl -X POST "http://localhost:8000/api/image/crop" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@banner.jpg" \
  -F "x=100" -F "y=50" -F "width=800" -F "height=400"
```

#### 2. Resize Image (`POST /api/image/resize`)
- Form Fields: `file`, `width` (int), `height` (int), `keep_aspect` (bool)
```bash
curl -X POST "http://localhost:8000/api/image/resize" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@photo.png" \
  -F "width=1280" -F "height=720" -F "keep_aspect=true"
```

#### 3. Compress Image (`POST /api/image/compress`)
- Form Fields: `file`, `quality` (int: 1–100)
```bash
curl -X POST "http://localhost:8000/api/image/compress" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@photo.jpg" \
  -F "quality=70"
```

#### 4. Convert Image Format (`POST /api/image/convert`)
- Form Fields: `file`, `target_format` (one of `"png"`, `"jpg"`, `"webp"`, `"avif"`, `"tiff"`, `"bmp"`)
```bash
curl -X POST "http://localhost:8000/api/image/convert" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@graphic.png" \
  -F "target_format=webp"
```

#### 5. Rotate Image (`POST /api/image/rotate`)
- Form Fields: `file`, `angle` (`90`, `180`, `270`)

---

### Audio Tools Suite

#### 1. Cut / Trim Audio (`POST /api/audio/cut`)
- Form Fields: `file`, `start_time` (float/seconds or `"MM:SS"`), `end_time` (float/seconds)
```bash
curl -X POST "http://localhost:8000/api/audio/cut" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@podcast.mp3" \
  -F "start_time=15.0" \
  -F "end_time=45.0"
```

#### 2. Convert Audio Format (`POST /api/audio/convert`)
- Form Fields: `file`, `target_format` (one of `"mp3"`, `"wav"`, `"aac"`, `"ogg"`, `"flac"`, `"m4a"`)
```bash
curl -X POST "http://localhost:8000/api/audio/convert" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@voice.wav" \
  -F "target_format=mp3"
```

#### 3. Compress Audio Bitrate (`POST /api/audio/compress`)
- Form Fields: `file`, `bitrate` (one of `"64k"`, `"128k"`, `"192k"`, `"256k"`, `"320k"`)
```bash
curl -X POST "http://localhost:8000/api/audio/compress" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@interview.mp3" \
  -F "bitrate=128k"
```

---

### Video Tools Suite

#### 1. Cut / Trim Video (`POST /api/video/cut`)
- Form Fields: `file`, `start_time` (seconds), `end_time` (seconds)
```bash
curl -X POST "http://localhost:8000/api/video/cut" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@screencast.mp4" \
  -F "start_time=0" \
  -F "end_time=30"
```

#### 2. Extract Audio from Video (`POST /api/video/extract-audio`)
- Form Fields: `file`, `format` (default: `"mp3"`)
```bash
curl -X POST "http://localhost:8000/api/video/extract-audio" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@lecture.mp4" \
  -F "format=mp3"
```

#### 3. Compress Video (`POST /api/video/compress`)
- Form Fields: `file`, `target_size_mb` (optional), `crf` (int, default: 28), `preset` (default: `"fast"`)
```bash
curl -X POST "http://localhost:8000/api/video/compress" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@raw_recording.mp4" \
  -F "crf=26"
```

#### 4. Convert Video Format (`POST /api/video/convert`)
- Form Fields: `file`, `target_format` (one of `"mp4"`, `"webm"`, `"mkv"`, `"avi"`, `"mov"`)
```bash
curl -X POST "http://localhost:8000/api/video/convert" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "file=@clip.mov" \
  -F "target_format=mp4"
```

---

## 9. Section 6: Social Media Downloader

The Social Media Downloader is mounted under `/api/social/`. It operates via a two-stage flow: **Analyze URL** $\rightarrow$ **Download Media Option**.

Supported Platforms: **YouTube**, **TikTok**, **Instagram**, **Twitter/X**, **Pinterest**, **Facebook**.

### `POST /api/social/validate`

Validate URL format and confirm platform compatibility.

```bash
curl -X POST "http://localhost:8000/api/social/validate" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}'
```

Response:
```json
{
  "valid": true,
  "platform": "youtube",
  "message": "Valid YouTube link"
}
```

---

### `POST /api/social/analyze`

Analyze video metadata, retrieve title, thumbnail, duration, and list of downloadable formats and resolutions.

```bash
curl -X POST "http://localhost:8000/api/social/analyze" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}'
```

Response:
```json
{
  "id": "soc_item_88192a",
  "platform": "youtube",
  "title": "Rick Astley - Never Gonna Give You Up (Official Music Video)",
  "author": "Rick Astley",
  "thumbnail_url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "duration": 213,
  "options": [
    {
      "id": "1080p_mp4",
      "label": "1080p Full HD",
      "format": "mp4",
      "quality": "1080p",
      "media_type": "video",
      "file_size_approx": 52428800
    },
    {
      "id": "720p_mp4",
      "label": "720p HD",
      "format": "mp4",
      "quality": "720p",
      "media_type": "video",
      "file_size_approx": 29360128
    },
    {
      "id": "audio_mp3",
      "label": "Audio Only (MP3)",
      "format": "mp3",
      "quality": "320kbps",
      "media_type": "audio",
      "file_size_approx": 5120000
    }
  ]
}
```

---

### `POST /api/social/download`

Download the selected quality/format option. Returns a temporary download link (1 hour TTL).

#### Request Parameters (JSON)
- `media_id` (string, required): Session ID returned by `/api/social/analyze`.
- `option_id` (string, required): Target option ID (e.g. `"1080p_mp4"`, `"audio_mp3"`).

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/social/download" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "media_id": "soc_item_88192a",
    "option_id": "1080p_mp4"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "download_id": "dl_9011af20",
  "title": "Rick Astley - Never Gonna Give You Up",
  "filename": "Never_Gonna_Give_You_Up_1080p.mp4",
  "file_size": 52428800,
  "download_url": "/api/files/download/dl_9011af20",
  "expires_in_seconds": 3600
}
```

---

## 10. Section 7: Batch Processing

Mounted under `/api/batch/`, this endpoint allows power users to convert up to **50 files simultaneously** in a single parallel operation, exporting all converted results as a compressed `.zip` archive.

### `POST /api/batch/convert`

#### Request (Multipart Form-Data)
- `files` (array of binaries, required): 1 to 50 files.
- `operation` (string, required): One of `"pdf_to_docx"`, `"pdf_to_jpg"`, `"pdf_to_txt"`, `"docx_to_pdf"`, `"images_to_pdf"`.
- `quality` (int, default: 80)

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/batch/convert" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -F "files=@invoice_01.pdf" \
  -F "files=@invoice_02.pdf" \
  -F "files=@invoice_03.pdf" \
  -F "operation=pdf_to_docx"
```

#### Example Response (`200 OK`)
```json
{
  "status": "completed",
  "batch_id": "batch_9921bc44",
  "total_files": 3,
  "successful": 3,
  "failed": 0,
  "download_url": "/api/files/download/batch_9921bc44/bundle.zip",
  "zip_filename": "batch_converted_files.zip",
  "details": [
    {"filename": "invoice_01.pdf", "status": "converted", "output_filename": "invoice_01.docx"},
    {"filename": "invoice_02.pdf", "status": "converted", "output_filename": "invoice_02.docx"},
    {"filename": "invoice_03.pdf", "status": "converted", "output_filename": "invoice_03.docx"}
  ]
}
```

---

## 11. Section 8: Asynchronous Jobs & Polling

All operations exceeding 2 seconds (large file conversions, video transcoding, multi-page OCR) are dispatched asynchronously to distributed Celery workers.

### Job State Lifecycle
```mermaid
stateDiagram-v2
    [*] --> PENDING: Job Created
    PENDING --> PROCESSING: Worker Picked Up
    PROCESSING --> COMPLETED: Success
    PROCESSING --> FAILED: Worker Error
    PENDING --> CANCELLED: User Revoked
    PROCESSING --> CANCELLED: User Revoked
    COMPLETED --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

---

### `GET /api/jobs/{job_id}`

Poll the status and progress of an asynchronous task.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/jobs/job_77b10c82f9" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK` — Processing)
```json
{
  "id": "job_77b10c82f9",
  "job_type": "pdf_convert",
  "status": "processing",
  "progress": 65,
  "celery_status": "STARTED",
  "result": null,
  "error_message": null,
  "processing_time_ms": null,
  "created_at": "2026-11-21T16:30:00Z",
  "completed_at": null,
  "output_file_id": null
}
```

#### Example Response (`200 OK` — Completed)
```json
{
  "id": "job_77b10c82f9",
  "job_type": "pdf_convert",
  "status": "completed",
  "progress": 100,
  "celery_status": "SUCCESS",
  "result": {
    "output_file_id": "out_file_991823",
    "filename": "heavy_manual_converted.docx",
    "download_url": "/api/files/download/out_file_991823"
  },
  "error_message": null,
  "processing_time_ms": 3410,
  "created_at": "2026-11-21T16:30:00Z",
  "completed_at": "2026-11-21T16:30:03Z",
  "output_file_id": "out_file_991823"
}
```

---

### `GET /api/jobs/{job_id}/stream-progress` (SSE)

Real-time Server-Sent Events stream providing automatic job updates every 1.5 seconds until terminal status.

```bash
curl -N -X GET "http://localhost:8000/api/jobs/job_77b10c82f9/stream-progress" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

Event Stream Output:
```
data: {"id": "job_77b10c82f9", "status": "processing", "progress": 25, "done": false}

data: {"id": "job_77b10c82f9", "status": "processing", "progress": 70, "done": false}

data: {"id": "job_77b10c82f9", "status": "completed", "progress": 100, "done": true, "output_file_id": "out_file_991823"}
```

---

### `POST /api/jobs/{job_id}/cancel`

Cancel and revoke an ongoing background job.

```bash
curl -X POST "http://localhost:8000/api/jobs/job_77b10c82f9/cancel" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

---

### `GET /api/jobs/`

List recent jobs for the current user with pagination.

```bash
curl -X GET "http://localhost:8000/api/jobs/?page=1&per_page=20" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

---

## 12. Section 9: Developer API & Webhooks

The Developer API is tailored for B2B SaaS integrations, CLI automation, and external systems. Developer endpoints are mounted at `/api/developer/keys` (and `/api/developer/api-keys`).

### API Key Authentication

Authenticate requests using your live API key via either:
- Header: `X-API-Key: df_live_4a123f8901bcde5678901234`
- Bearer: `Authorization: Bearer df_live_4a123f8901bcde5678901234`

---

### `POST /api/developer/keys` (Create API Key)

Generate a new secret API key.

> [!CAUTION]
> The full secret key is returned **once only** upon creation. Store it securely in your secrets manager.

#### Request Parameters (JSON)
- `name` (string, default: `"Production App"`): Descriptive identifier.

#### Example Request
```bash
curl -X POST "http://localhost:8000/api/developer/keys" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Backend Microservice Production"
  }'
```

#### Example Response (`200 OK`)
```json
{
  "id": "key_c891a0ef",
  "name": "Backend Microservice Production",
  "key": "df_live_a1b2c3d4e5f60718293a4b5c6d7e8f901a2b3c4d",
  "key_prefix": "df_live_a1b2c3d4...",
  "rate_limit_per_min": 1000,
  "warning": "Save this secret key securely. It will never be displayed again."
}
```

---

### `GET /api/developer/keys` (List API Keys)

List all active API keys associated with your account.

#### Example Request
```bash
curl -X GET "http://localhost:8000/api/developer/keys" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

#### Example Response (`200 OK`)
```json
[
  {
    "id": "key_c891a0ef",
    "name": "Backend Microservice Production",
    "key_prefix": "df_live_a1b2c3d4...",
    "rate_limit_per_min": 1000,
    "is_active": true,
    "created_at": "2026-11-21T12:00:00Z",
    "last_used_at": "2026-11-21T16:30:00Z"
  }
]
```

---

### `DELETE /api/developer/keys/{key_id}` (Revoke API Key)

Permanently revoke and deactivate an API key.

```bash
curl -X DELETE "http://localhost:8000/api/developer/keys/key_c891a0ef" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1Ni..."
```

---

### `POST /api/convert` (Public REST Endpoint)

A streamlined, developer-first conversion endpoint using API Key authentication. Also accessible via `/api/v1/convert`.

```bash
curl -X POST "http://localhost:8000/api/convert" \
  -H "X-API-Key: df_live_a1b2c3d4e5f60718293a4b5c6d7e8f901a2b3c4d" \
  -F "file=@source.pdf" \
  -F "operation=pdf_to_docx"
```

Response:
```json
{
  "status": "success",
  "operation": "pdf_to_docx",
  "input_filename": "source.pdf",
  "output_filename": "source_converted.docx",
  "output_file_id": "out_991823",
  "file_size": 1824000,
  "download_url": "/api/files/download/out_991823",
  "created_at": "2026-11-21T16:35:00Z"
}
```

---

### Webhooks Integration & HMAC Verification

Configure webhooks to receive real-time notifications when asynchronous jobs finish.

- **Create Webhook**: `POST /api/developer/webhooks`
- **List Webhooks**: `GET /api/developer/webhooks`
- **Delete Webhook**: `DELETE /api/developer/webhooks/{id}`

Every outgoing webhook request carries an HMAC-SHA256 signature in the header:
```http
X-ConvertXAI-Signature: sha256=5f3d791a8c01...
```

Verify in Python:
```python
import hmac, hashlib

def verify_signature(payload_bytes: bytes, secret: str, header_sig: str) -> bool:
    computed = "sha256=" + hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(computed, header_sig)
```

---

## 13. Section 10: Health & Monitoring

ConvertXAI provides native Kubernetes health probes and Prometheus metrics.

### `GET /health/live`

Kubernetes liveness probe. Returns 200 if the FastAPI application process is alive and accepting connections.

```bash
curl -X GET "http://localhost:8000/health/live"
```

Response (`200 OK`):
```json
{
  "status": "ok",
  "app": "ConvertXAI",
  "version": "1.0.0"
}
```

---

### `GET /health/ready`

Kubernetes readiness probe. Verifies that the primary database, Redis cache, and storage disk subsystems are operating within acceptable thresholds.

```bash
curl -X GET "http://localhost:8000/health/ready"
```

Response (`200 OK`):
```json
{
  "status": "ready",
  "database": "connected",
  "redis": "connected",
  "storage_free_bytes": 52428800000,
  "uptime_seconds": 172800
}
```

---

### `GET /metrics`

Prometheus metrics scraper endpoint. Exposes request throughput, response duration percentiles, Celery task durations, and error rates.

```bash
curl -X GET "http://localhost:8000/metrics"
```

Response (`200 OK`):
```text
# HELP convertxai_http_requests_total Total number of HTTP requests processed
# TYPE convertxai_http_requests_total counter
convertxai_http_requests_total{method="POST",endpoint="/api/pdf/convert",status="200"} 8420
convertxai_http_requests_total{method="POST",endpoint="/api/auth/login",status="200"} 1290

# HELP convertxai_http_request_duration_seconds_sum Latency of HTTP requests
# TYPE convertxai_http_request_duration_seconds_sum counter
convertxai_http_request_duration_seconds_sum{endpoint="/api/pdf/convert"} 4210.55
```

---

## 14. Code Integration Examples

### Python (`httpx` / `requests`)

```python
import httpx

BASE_URL = "http://localhost:8000"

# 1. Login to obtain JWT
auth_resp = httpx.post(f"{BASE_URL}/api/auth/login", json={
    "email": "developer@example.com",
    "password": "SecurePassword123!"
})
auth_resp.raise_for_status()
tokens = auth_resp.json()
token = tokens["access_token"]

headers = {"Authorization": f"Bearer {token}"}

# 2. Upload file
with open("contract.pdf", "rb") as f:
    upload_resp = httpx.post(
        f"{BASE_URL}/api/files/upload",
        headers=headers,
        files={"file": ("contract.pdf", f, "application/pdf")},
        data={"category": "pdf"}
    )
upload_resp.raise_for_status()
file_id = upload_resp.json()["id"]

# 3. Compress PDF
with open("contract.pdf", "rb") as f:
    compress_resp = httpx.post(
        f"{BASE_URL}/api/pdf/compress",
        headers=headers,
        files={"file": ("contract.pdf", f, "application/pdf")},
        data={"quality": "75"}
    )
result = compress_resp.json()
print("Compressed file download URL:", result["download_url"])
```

---

### Node.js / TypeScript (`fetch`)

```typescript
const BASE_URL = 'http://localhost:8000';

async function convertPdfToDocx(filePath: string, token: string) {
  const fs = require('fs');
  const FormData = require('form-data');
  
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('operation', 'to_docx');

  const response = await fetch(`${BASE_URL}/api/pdf/convert`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      ...form.getHeaders()
    },
    body: form
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`[${error.error_code}] ${error.message}`);
  }

  const data = await response.json();
  console.log('Conversion successful:', data.download_url);
}
```

---

### Bash Automated Workflow

```bash
#!/usr/bin/env bash
set -euo pipefail

BASE_URL="http://localhost:8000"

# 1. Authenticate and extract token
TOKEN=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"developer@example.com","password":"SecurePassword123!"}' \
  | jq -r '.access_token')

echo "Authenticated with token: ${TOKEN:0:15}..."

# 2. Submit conversion
CONVERT_RES=$(curl -s -X POST "$BASE_URL/api/pdf/convert" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@document.pdf" \
  -F "operation=to_docx")

DOWNLOAD_URL=$(echo "$CONVERT_RES" | jq -r '.download_url')

# 3. Download converted file
curl -s -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL$DOWNLOAD_URL" \
  --output "converted_document.docx"

echo "Document successfully converted and saved to converted_document.docx"
```

---

## 🔒 Security Best Practices

1. **Keep Access Tokens Short-Lived**: Access tokens expire in 30 minutes. Always handle 401 Unauthorized by executing token renewal against `POST /api/auth/refresh`.
2. **Never Expose Developer API Keys in Client-Side Code**: Store `df_live_...` keys exclusively in server-side environments or backend microservices.
3. **Validate Webhook HMAC Signatures**: Always compute `hmac.new(secret, payload, sha256)` before acting on incoming webhook events.
4. **Leverage HTTP 304 Validation**: Inspect `ETag` headers on downloads to minimize redundant bandwidth consumption.
