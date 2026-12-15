# 🚀 ConvertX AI (ConvertXAI)

[![CI/CD Pipeline](https://github.com/bharathguguloth735/ConvertX-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/bharathguguloth735/ConvertX-AI/actions)
[![React](https://img.shields.io/badge/React-19.3-blue.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688.svg)](https://fastapi.tiangolo.com/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC.svg)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-3776AB.svg)](https://www.python.org/)
[![Tests](https://img.shields.io/badge/Tests-100%25%20Passing-brightgreen.svg)]()
[![Backend Coverage Gate](https://img.shields.io/badge/Backend%20Coverage-%E2%89%A580%25-3fb950.svg)](.github/workflows/ci.yml)
[![Frontend Coverage Gate](https://img.shields.io/badge/Frontend%20Coverage-87.3%25%20Lines-3fb950.svg)](frontend/vite.config.ts)
[![API Fuzzing](https://img.shields.io/badge/API%20Fuzzing-Schemathesis-blueviolet.svg)](.github/workflows/ci.yml)

> **ConvertX AI** is a production-hardened, all-in-one platform for high-performance file conversion, document editing, compression, OCR, and AI-powered document understanding.

---

## 🖼️ UI Showcase & Live Interactive Preview

| All-in-One File Converter & WebSocket Push Alerts | AI Document Analyzer & Live Team Collaboration |
|---|---|
| ![ConvertX AI Tools Dashboard & Push Notification](docs/screenshots/convertxai-tools-dashboard.jpg) | ![ConvertX AI Document Analyzer & Team Collaboration](docs/screenshots/convertxai-ai-collab.jpg) |

Run the live interactive workspace locally in seconds:
```bash
docker compose up -d && open http://localhost:5175
```
Or launch frontend + Storybook component preview: `cd frontend && npm run dev` (`http://localhost:5175`) / `npm run storybook` (`http://localhost:6006`).

---

## 🌟 Features Overview

### 📄 PDF Powerhouse
- **Conversions**: PDF to DOCX, PPTX, Excel, Images, Markdown, and TXT.
- **Manipulation**: Merge, Split, Compress, Rotate, Protect (AES-256), Unlock, Watermark, Delete Pages, Extract Pages, and Add Page Numbers.
- **Image-to-PDF**: Drag-and-drop batch image compilation into PDF.

### 🎨 Media Processing
- **Image Suite**: Convert (PNG, JPG, WebP, TIFF, GIF, BMP), Crop, Resize, Compress, and Rotate.
- **Audio Suite**: MP3 Cutter, Multi-format Converter (WAV, AAC, OGG, FLAC), and Bitrate Compressor.
- **Video Suite**: Video Cutter, Video-to-MP3 Audio Extractor, and FFmpeg Compressor.

### 🌐 Social Media Media Downloader
- Download high-definition public videos and audio from **YouTube, Instagram, TikTok, Facebook, Twitter/X, and Pinterest** (powered by `yt-dlp`).

### 🤖 AI Intelligence & OCR
- **OCR Engine**: PyTesseract with dynamic fallback support for EasyOCR.
- **AI Document Analyzer**: Semantic RAG-powered document question answering, summarization, and key insight extraction.
- **AI Invoice Parser**: Extracts vendor names, line items, totals, and tax breakdowns directly to structured JSON.
- **AI Resume Analyzer**: Skills matching, score assessment, and ATS recommendations.
- **AI Multilingual Translator**: High-fidelity translation across global languages.

---

## 🏗️ Architecture & Engineering Highlights

- **Backend**: FastAPI with async SQLAlchemy 2.0 (`asyncpg` / `aiosqlite`), Redis-backed Celery worker queues, and `pgvector` compatibility.
- **Frontend**: React 19, Vite 5, TypeScript, Tailwind CSS, Zustand, and TanStack React Query.
- **Code-Splitting**: Modular chunking using dynamic `React.lazy()` with sub-180kB initial entry bundle.
- **Security**: Strict canonical path traversal boundaries (`os.path.commonpath`), HMAC-SHA256 temporary access tokens, bcrypt password hashing, and JWT session handling.
- **Rate Limiting**: Atomic Redis sliding-window with automatic in-memory fallback.
- **Automated Lifecycle**: Celery Beat scheduled worker purging files older than 24 hours.

### Architecture Overview

```mermaid
flowchart LR
    Browser[React + Vite frontend] -->|REST / SSE| API[FastAPI API]
    API --> DB[(PostgreSQL or SQLite)]
    API --> Redis[(Redis)]
    API --> Storage[Local or S3 storage]
    API --> Providers[AI, OCR, email, and payment providers]
    Redis --> Worker[Celery workers]
    Worker --> DB
    Worker --> Storage
    Beat[Celery Beat scheduler] --> Redis
```

---

## 🚀 Quick Start Guide

### Prerequisites
- Python 3.11+
- Node.js 18+
- FFmpeg (for audio/video tools)
- Tesseract OCR (for OCR features)

### 1. Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- Interactive Swagger UI: `http://localhost:8000/docs` (Dev / Staging)  
- Interactive ReDoc: `http://localhost:8000/redoc` (Dev / Staging)  
- Standalone OpenAPI 3.1 JSON Specification: [docs/openapi.json](docs/openapi.json) (455 KB, 191 endpoints)  
- Health & Readiness Probes: `http://localhost:8000/health/ready` | `/health/live`  
- Metrics: `http://localhost:8000/metrics` (Prometheus format)

---

## 📚 Architectural & Operational Documentation

ConvertX AI includes comprehensive, enterprise-tier engineering specifications:

| Document | Description | Location |
|---|---|---|
| **Architecture Specification** | 828-line system architecture with 8 Mermaid component diagrams | [ARCHITECTURE.md](ARCHITECTURE.md) |
| **Architecture Decision Records (ADRs)** | Formal records of critical architectural choices (Persistence, AI, Crypto, WebSockets, HA Beat) | [docs/adr/](docs/adr/README.md) |
| **API Reference & Specifications** | RFC 7807 error models, auth flows, and tool schemas | [API_SPECIFICATION.md](API_SPECIFICATION.md) & [docs/API_GUIDE.md](docs/API_GUIDE.md) |
| **Incident Response Runbook** | On-call playbook, SEV-1 to SEV-4 matrix, DB/Redis/Worker remediation, blameless post-mortems | [docs/incident-response-runbook.md](docs/incident-response-runbook.md) |
| **Service Level Objectives (SLOs)** | 99.9% Availability & Latency SLOs with Prometheus Error Budget alerts | [docs/slos-and-error-budgets.md](docs/slos-and-error-budgets.md) |
| **Disaster Recovery Runbook** | Multi-region active-passive failover with RTO < 15m and RPO < 5m | [docs/disaster-recovery.md](docs/disaster-recovery.md) |
| **WCAG 2.1 AA Accessibility Audit** | Full accessibility audit report covering keyboard, contrast, and screen readers | [docs/accessibility-wcag-audit.md](docs/accessibility-wcag-audit.md) |
| **Deployment Runbook** | Production Kubernetes, Helm, Canary deployments, and secret management | [DEPLOYMENT_RUNBOOK.md](DEPLOYMENT_RUNBOOK.md) |


### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Client App: `http://localhost:5175`

### 3. Docker Compose (Full Stack)
```bash
docker-compose up --build
```

### Production Deployment Checklist

- Set strong, unique `APP_SECRET_KEY`, `JWT_SECRET`, and `FIRST_ADMIN_PASSWORD` values through the deployment platform's secret store.
- Rotate any provider credentials that have ever been exposed, then update them in the secret store; do not reuse credentials from local `.env` files.
- Set explicit production `CORS_ORIGINS` and `FRONTEND_URL` values, and terminate HTTPS at the load balancer or reverse proxy.
- Configure production database, Redis, object storage, AI, email, and payment credentials; verify `/health/ready` before routing traffic.
- Run database migrations before deploying API instances, and run workers and Celery Beat as separate supervised services.
- Keep `.env` files out of version control. Pull requests and pushes are checked for secrets by the Secret Scanning workflow.

---

## 🧪 Testing Suite

### Backend Unit & Security Tests
```bash
cd backend
pytest -v
```

### Frontend Unit Tests (Vitest)
```bash
cd frontend
npm test
```

### End-to-End Browser Tests (Playwright)
```bash
cd frontend
npm run test:e2e
```

---

## 🛡️ License & Author
Created by **Guguloth Bharath** ([@bharathguguloth735](https://github.com/bharathguguloth735)).  
Licensed under the [MIT License](LICENSE).
