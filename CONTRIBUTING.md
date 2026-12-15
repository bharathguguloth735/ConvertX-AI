# Contributing to ConvertX AI (ConvertXAI)

Thank you for your interest in contributing to **ConvertX AI**! We are building a high-performance, privacy-first, modular document and media processing platform designed to convert, edit, cut, compress, and analyze files effortlessly.

Whether you are fixing a typo, fixing a bug, adding a new conversion tool, writing tests, or proposing architectural enhancements, your help is welcome and valued.

This document provides a comprehensive guide for contributors to get up and running quickly, maintain high code quality, and follow our team conventions.

---

## Table of Contents
1. [Getting Started](#1-getting-started)
   - [Tech Stack Overview](#tech-stack-overview)
   - [Prerequisites](#prerequisites)
   - [Fork & Clone](#fork--clone)
2. [Development Environment Setup](#2-development-environment-setup)
   - [Backend Setup (FastAPI & Virtualenv)](#backend-setup)
   - [Frontend Setup (React, Vite & npm)](#frontend-setup)
   - [Environment Configuration (.env)](#environment-configuration-env)
   - [Database Setup & Migrations (SQLite vs PostgreSQL)](#database-setup--migrations)
   - [Background Workers (Celery & Redis)](#background-workers-celery--redis)
   - [Docker Compose Alternative](#docker-compose-alternative)
3. [Project Structure Overview](#3-project-structure-overview)
4. [Coding Standards & Style Guide](#4-coding-standards--style-guide)
   - [Python Standards (Backend)](#python-standards-backend)
   - [TypeScript & React Standards (Frontend)](#typescript--react-standards-frontend)
5. [Git Workflow](#5-git-workflow)
   - [Branch Naming Conventions](#branch-naming-conventions)
   - [Workflow Steps](#workflow-steps)
6. [Commit Message Convention](#6-commit-message-convention)
7. [Pull Request Process](#7-pull-request-process)
   - [PR Submission Checklist](#pr-submission-checklist)
   - [Pull Request Template](#pull-request-template)
   - [Review & Merge Strategy](#review--merge-strategy)
8. [Testing Guidelines](#8-testing-guidelines)
   - [Backend Testing (Pytest)](#backend-testing-pytest)
   - [Frontend Unit Testing (Vitest)](#frontend-unit-testing-vitest)
   - [End-to-End Testing (Playwright)](#end-to-end-testing-playwright)
9. [Adding a New Tool (Step-by-Step Guide)](#9-adding-a-new-tool-step-by-step-guide)
10. [Internationalization (i18n)](#10-internationalization-i18n)
11. [Security Guidelines](#11-security-guidelines)
12. [Code of Conduct](#12-code-of-conduct)

---

## 1. Getting Started

### Tech Stack Overview

- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0 (async), Celery, Redis, Pytest, Pydantic v2
- **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS, Zustand, TanStack Query, Vitest, Playwright
- **Database**:
  - Development: SQLite (`aiosqlite`) for zero-friction local execution
  - Production: PostgreSQL 16+ with `pgvector`
- **Continuous Integration**: GitHub Actions (Linting, Unit Tests, Contract Tests, Secret Scans, Bundle Checks)

### Prerequisites

Ensure you have the following installed on your host system:

| Dependency | Minimum Version | Notes |
|---|---|---|
| **Python** | `>= 3.11` | Python 3.11, 3.12, or 3.13 |
| **Node.js** | `>= 20.x` LTS | Node 20 or 22 recommended |
| **npm** | `>= 10.x` | Bundled with Node.js |
| **Git** | `>= 2.30` | Version control |
| **FFmpeg** | Latest stable | Required for audio/video cutting, conversion, & compression |
| **Tesseract OCR** | Latest stable | Required for OCR extraction tools (`tesseract-ocr` & `tesseract-ocr-eng`) |
| **PostgreSQL & Redis** | Optional locally | Required for production / staging testing; development defaults to SQLite and in-memory caches |
| **Docker & Compose** | Optional | Convenient for running isolated multi-container stacks |

#### Installing System Dependencies

- **Windows**:
  - Using [Chocolatey](https://chocolatey.org/):
    ```powershell
    choco install ffmpeg tesseract
    ```
  - Or using [winget](https://learn.microsoft.com/en-us/windows/package-manager/winget/):
    ```powershell
    winget install Gyan.FFmpeg
    winget install UB-Mannheim.TesseractOCR
    ```
- **macOS** (Homebrew):
  ```bash
  brew install ffmpeg tesseract
  ```
- **Linux (Ubuntu/Debian)**:
  ```bash
  sudo apt-get update && sudo apt-get install -y ffmpeg tesseract-ocr tesseract-ocr-eng libmagic1
  ```

### Fork & Clone

1. **Fork the repository** on GitHub by clicking the **Fork** button at the top-right of the repository page.
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/<your-username>/convertx-ai.git
   cd convertx-ai/docuflow-ai
   ```
3. **Configure the upstream remote** to keep your local branch in sync with main:
   ```bash
   git remote add upstream https://github.com/convertxai/convertx-ai.git
   git fetch upstream
   ```

---

## 2. Development Environment Setup

ConvertX AI is split into two primary folders: `backend/` and `frontend/`. You will typically run both concurrently during development.

### Backend Setup

1. **Navigate to the backend directory and create a virtual environment**:
   ```bash
   cd backend
   python -m venv venv
   ```

2. **Activate the virtual environment**:
   - **Windows (PowerShell)**:
     ```powershell
     .\venv\Scripts\Activate.ps1
     ```
   - **Windows (Command Prompt)**:
     ```cmd
     .\venv\Scripts\activate.bat
     ```
   - **Linux / macOS**:
     ```bash
     source venv/bin/activate
     ```

3. **Install dependencies**:
   ```bash
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   pip install -r requirements-dev.txt
   ```

   > **Note on pip-tools**:
   > Direct backend dependencies are defined in `pyproject.toml` and `requirements.in`. Dev dependencies are tracked in `requirements-dev.in`. If you add or update dependencies, compile pinned lockfiles using:
   > ```bash
   > pip-compile requirements.in -o requirements.txt
   > pip-compile requirements-dev.in -o requirements-dev.txt
   > pip-sync requirements.txt requirements-dev.txt
   > ```

4. **Verify backend setup by starting the FastAPI server**:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   - **Interactive API Documentation (Swagger)**: `http://localhost:8000/docs`
   - **Alternative API Documentation (ReDoc)**: `http://localhost:8000/redoc`
   - **Health Readiness Check**: `http://localhost:8000/health/ready`

### Frontend Setup

1. **Navigate to the frontend directory**:
   ```bash
   cd ../frontend
   ```

2. **Install node dependencies**:
   ```bash
   npm install
   ```

3. **Start the Vite development server**:
   ```bash
   npm run dev
   ```
   - **Frontend Application URL**: `http://localhost:5175` (or `http://localhost:5173`)
   - Vite is configured to proxy API requests or communicate directly with `http://localhost:8000`.

### Environment Configuration (.env)

ConvertX AI reads configuration from a root `.env` file or `backend/.env`. A complete template is provided in `.env.example`.

1. Copy `.env.example` to create your local `.env`:
   - **Windows (PowerShell)**:
     ```powershell
     Copy-Item .env.example .env
     ```
   - **Linux / macOS**:
     ```bash
     cp .env.example .env
     ```

2. Key environment variables for local development:

```dotenv
# Application
APP_ENV=development
APP_SECRET_KEY=change-this-to-a-secure-local-dev-secret-key-32chars
APP_NAME=ConvertXAI
APP_VERSION=1.0.0
FRONTEND_URL=http://localhost:5175

# Relational Database (Defaults to SQLite for local development)
DATABASE_URL=sqlite+aiosqlite:///./convertxai.db
SYNC_DATABASE_URL=sqlite:///./convertxai.db

# For local PostgreSQL testing (matches CI/Production):
# DATABASE_URL=postgresql+asyncpg://convertxai:convertxai_pass@localhost:5432/convertxai_db
# SYNC_DATABASE_URL=postgresql://convertxai:convertxai_pass@localhost:5432/convertxai_db

# Redis & Celery (Optional locally; fallbacks activate automatically if absent)
REDIS_URL=redis://localhost:6379/0
CELERY_BROKER_URL=redis://localhost:6379/1
CELERY_RESULT_BACKEND=redis://localhost:6379/2

# Security & JWT
JWT_SECRET=change-this-to-another-secure-jwt-secret-key
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30
JWT_REFRESH_TOKEN_EXPIRE_DAYS=30

# File Storage
STORAGE_PROVIDER=local
STORAGE_LOCAL_PATH=./uploads

# AI & OCR Providers
AI_PROVIDER=mock
# Options: mock | openai | anthropic
AI_API_KEY=
OCR_PROVIDER=tesseract

# CORS Origins
CORS_ORIGINS=http://localhost:5175,http://localhost:5173,http://localhost:3000
```

### Database Setup & Migrations

ConvertX AI uses **Alembic** alongside **SQLAlchemy 2.0**.
- **SQLite (Default in Development)**: The local SQLite database (`convertxai.db`) will automatically initialize when tables are migrated or created.
- **PostgreSQL (Production & Staging)**: When `DATABASE_URL` is configured for PostgreSQL, run migrations to sync schema:

```bash
cd backend

# Apply all migrations to the latest revision
alembic upgrade head

# Generate a new migration after editing SQLAlchemy models
alembic revision --autogenerate -m "add column to conversions table"

# Check if model state matches migration scripts (CI gate check)
alembic check
```

### Background Workers (Celery & Redis)

For long-running tasks (such as large video transcode or batch ZIP compilation), Celery workers process background jobs:

```bash
cd backend
celery -A app.workers.celery_app worker --loglevel=info
```

If Redis is not running locally, synchronous in-memory task fallbacks are automatically utilized for lightweight local development.

### Docker Compose Alternative

If you prefer a pre-packaged multi-container development environment with PostgreSQL and Redis:

```bash
docker compose up -d
```
This spins up:
- Backend at `http://localhost:8000`
- Frontend at `http://localhost:5175`
- PostgreSQL at `localhost:5432`
- Redis at `localhost:6379`

---

## 3. Project Structure Overview

```
docuflow-ai/
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Main CI pipeline (test, lint, alembic check)
│       ├── ci-cd.yml              # Build, code quality, and deployment pipeline
│       └── secret-scan.yml        # Gitleaks security scanner
├── backend/                       # FastAPI asynchronous application
│   ├── alembic/                   # Alembic database migration scripts & versions
│   ├── app/
│   │   ├── api/                   # Domain API route controllers (pdf, media, auth, tools, etc.)
│   │   ├── core/                  # Exceptions, error handlers, events, and core lifecycle
│   │   ├── models/                # SQLAlchemy 2.0 Mapped ORM models
│   │   ├── schemas/               # Pydantic v2 request/response validation schemas
│   │   ├── security/              # JWT auth, OAuth2, RBAC, and rate limiting
│   │   ├── services/              # Pure business logic (PDF, image, audio, video, AI)
│   │   │   ├── ai/                # LLM summarization, RAG, and translation services
│   │   │   ├── audio/             # MP3 cutting, transcoding, compression
│   │   │   ├── image/             # Image resize, crop, filter, convert
│   │   │   ├── pdf/               # PDF merge, split, compress, watermark, edit
│   │   │   ├── video/             # FFmpeg video trimming, merging, audio extraction
│   │   │   └── tool_registry.py   # Central tool catalog and maintenance registry
│   │   ├── utils/                 # File hashing, MIME detection, validators
│   │   ├── workers/               # Celery async tasks & beat schedules
│   │   ├── config.py              # Central Pydantic Settings configuration
│   │   └── main.py                # FastAPI app initialization, middleware, routes
│   ├── tests/                     # Pytest test suites (contract, unit, and integration)
│   ├── pyproject.toml             # Python packaging, tool configurations, & dependencies
│   ├── requirements.txt           # Compiled production lockfile
│   └── requirements-dev.txt       # Compiled testing and development lockfile
├── frontend/                      # React 18 + Vite 5 single-page application
│   ├── src/
│   │   ├── api/                   # Axios client with interceptors & SSE streaming
│   │   ├── components/            # Reusable UI components (Navbar, Footer, Modals)
│   │   ├── hooks/                 # Custom React hooks (useAuth, useModelTier, etc.)
│   │   ├── i18n/                  # i18next configuration & locales (en.json, hi.json)
│   │   ├── layouts/               # Page layouts (DashboardLayout, etc.)
│   │   ├── pages/                 # Full view pages (LandingPage, Auth, Dashboard, Admin)
│   │   ├── routes/                # Declarative routes & auth guards (routesConfig.tsx)
│   │   ├── store/                 # Zustand reactive state stores
│   │   ├── tools/                 # Tool-specific studios & converters (PDF, Image, Video)
│   │   │   ├── common/            # Shared tool primitives (DropZone, Preview, Results)
│   │   │   ├── image/             # Image tool studios
│   │   │   ├── pdf/               # PDF manipulation studios
│   │   │   ├── signature/         # PDF visual signature canvas
│   │   │   └── FileToolPage.tsx   # Declarative harness for single/multi-file tools
│   │   ├── types/                 # TypeScript type declarations & interfaces
│   │   └── utils/                 # Helpers, client PDF engine, tool registry (tools.ts)
│   ├── package.json               # Frontend dependencies & npm scripts
│   ├── tailwind.config.js         # Tailwind CSS theme and palette configuration
│   ├── tsconfig.json              # Strict TypeScript compiler options
│   └── vite.config.ts             # Vite 5 build configuration
├── docker-compose.yml             # Local multi-service orchestration
├── .env.example                   # Master environment variable template
├── ARCHITECTURE.md                # System architectural design document
├── API_SPECIFICATION.md           # Comprehensive OpenAPI & endpoint specification
└── CONTRIBUTING.md                # This contributor guide
```

---

## 4. Coding Standards & Style Guide

Clean, consistent code ensures long-term maintainability. Follow these rules strictly.

### Python Standards (Backend)

- **PEP 8 Compliance**: Code must adhere to PEP 8 standards, formatted and checked using `ruff` and `black`.
  ```bash
  # Check for lint violations
  ruff check backend/
  
  # Check formatting
  ruff format --check backend/
  
  # Auto-fix linting issues
  ruff check --fix backend/
  ```
- **Strict Type Hints**:
  - Use Python 3.10+ modern union syntax (`int | None`, `list[str]`, `dict[str, Any]`).
  - All public function arguments and return types must be explicitly typed.
  - Avoid bare `Any` wherever a concrete type or `TypeVar` can be used.
- **SQLAlchemy 2.0 Syntax**:
  - Always use `Mapped[T] = mapped_column(...)` in ORM models.
  - **Never** import or declare legacy `Column` from `sqlalchemy`.
  - Always execute async queries with 2.0 syntax:
    ```python
    # Correct (SQLAlchemy 2.0 async):
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    
    # Incorrect (Legacy):
    # user = db.query(User).filter_by(email=email).first()
    ```
- **Pydantic v2**:
  - Use `model_config = ConfigDict(...)` instead of inner `class Config`.
  - Use `@field_validator` and `@model_validator(mode='before'|'after')`.
- **Domain Exceptions**:
  - Raise domain-specific exceptions from `app.core.exceptions` (e.g., `ResourceNotFoundException`, `ValidationException`, `ConflictException`, `RateLimitExceededException`).
  - Do not raise ad-hoc `HTTPException` inside domain services. Let the global exception handler in `app.core.exceptions` format standard API responses.

### TypeScript & React Standards (Frontend)

- **TypeScript Strict Mode**:
  - `tsconfig.json` enforces `strict: true`, `noImplicitAny: true`, and `noUnusedLocals: true`.
  - Check type errors before pushing:
    ```bash
    cd frontend
    npx tsc --noEmit
    ```
- **ESLint & Zero Warnings**:
  - Run `npm run lint`.
  - CI runs with `--max-warnings 0`. Unused imports or disable-directives without justification will fail the build.
- **React 18 Standards**:
  - Use functional components and React hooks.
  - Do not import `React` for JSX unless utilizing React types (`React.FC`, `React.ReactNode`, `React.MouseEvent`).
- **Component File Size Limit (Max 350 Lines)**:
  - No single React component or page file should exceed **350 lines of code**.
  - Decompose large views into focused subcomponents placed in domain folders (e.g., `components/signature/`, `pages/dashboard/components/`).
- **State Management**:
  - Use **Zustand** for global application state (auth, theme, active tool context, maintenance gates).
  - Use **TanStack Query** for asynchronous data fetching, mutation, and server cache invalidation.
- **Styling**:
  - Use Tailwind CSS utility classes adhering to design system tokens (`brand-500`, `brand-600`, `slate-900`, `emerald-500`).
  - Never use hardcoded arbitrary hex codes (e.g., `bg-[#1a2b3c]`) when an established theme color exists.

---

## 5. Git Workflow

We use a feature-branch workflow. All changes must be proposed via Pull Requests against the `main` branch.

### Branch Naming Conventions

Prefix your branch name according to the nature of the change:

| Prefix | Usage | Example |
|---|---|---|
| `feature/*` or `feat/*` | Adding new features, conversion tools, or endpoints | `feature/markdown-to-pdf` |
| `bugfix/*` or `fix/*` | Resolving bugs, logic errors, or styling glitches | `bugfix/pdf-split-memory-leak` |
| `hotfix/*` | Critical fixes meant for immediate production deployment | `hotfix/cors-origin-allowlist` |
| `docs/*` | Adding or updating documentation, specs, or guides | `docs/update-contributing-guide` |
| `refactor/*` | Code improvements that do not change functionality | `refactor/audio-service-modularization` |
| `test/*` | Adding or updating test suites and fixtures | `test/add-e2e-pdf-merge` |
| `chore/*` | Dependency upgrades, build configuration, CI tweaks | `chore/bump-vite-version` |

### Workflow Steps

1. **Synchronize your local `main` branch with upstream**:
   ```bash
   git checkout main
   git pull upstream main
   ```

2. **Create a dedicated branch for your task**:
   ```bash
   git checkout -b feature/markdown-to-pdf
   ```

3. **Make your changes, writing tests alongside implementation**.

4. **Verify all checks pass locally**:
   - Backend: `pytest` and `ruff check`
   - Frontend: `npx tsc --noEmit`, `npm run lint`, and `npm test`

5. **Commit your changes using Conventional Commits**:
   ```bash
   git add .
   git commit -m "feat(pdf): add markdown to pdf conversion service"
   ```

6. **Rebase against `upstream/main` to avoid merge conflicts**:
   ```bash
   git fetch upstream
   git rebase upstream/main
   ```

7. **Push the branch to your GitHub fork**:
   ```bash
   git push -u origin feature/markdown-to-pdf
   ```

8. **Open a Pull Request** via the GitHub web interface.

---

## 6. Commit Message Convention

ConvertX AI follows the [Conventional Commits](https://www.conventionalcommits.org/) specification. This convention enables automated changelog generation and maintains a clean git history.

### Format

```
<type>(<optional scope>): <description>

[optional body]

[optional footer(s)]
```

### Commit Types

- `feat`: A new feature or conversion tool
- `fix`: A bug fix
- `docs`: Documentation only changes
- `style`: Changes that do not affect the meaning of the code (whitespace, formatting, semicolons)
- `refactor`: A code change that neither fixes a bug nor adds a feature
- `perf`: A code change that improves performance
- `test`: Adding missing tests or correcting existing tests
- `chore`: Changes to the build process, scripts, auxiliary tools, or libraries
- `ci`: Changes to CI/CD workflows and configuration files

### Examples

```
feat(pdf): add support for password-protected PDF unlocking
fix(video): prevent FFmpeg process hang on corrupted MP4 uploads
docs(api): document rate limiting headers and error response payloads
refactor(auth): migrate token issuance logic to async security service
test(image): add unit tests for image compression ratios and webp export
chore(deps): update vite to version 5.2.0
```

### Golden Rules
1. Use the **imperative mood** in the description ("add", not "added" or "adds").
2. Do **not** capitalize the first letter after the colon.
3. Do **not** place a period (`.`) at the end of the subject line.
4. Keep the subject line under **72 characters**.

### Automated Commitlint Verification

ConvertX AI enforces Conventional Commits automatically both locally and in CI:
- **Local Git Hook**: Configured via `.husky/commit-msg` which automatically validates commit messages before they are recorded.
- **Manual Verification**: Test a commit message locally at any time:
  ```bash
  echo "feat(api): add new conversion tool" | npx commitlint
  ```
- **CI Enforcement**: The `commitlint` job in `.github/workflows/ci.yml` strictly gates every Pull Request.

---

### Python Typing & PEP 561 Package Export (`py.typed`)

ConvertX AI backend is fully typed (`pyright` and `mypy` compatible).
- The package root contains `app/py.typed` to signal PEP 561 compliance to downstream consumers and external typing tools.
- Package data is explicitly declared in `backend/pyproject.toml` under `[tool.setuptools.package-data]` to ensure `py.typed` is bundled in built wheels and source distributions.

---

## 7. Pull Request Process

### PR Submission Checklist

Before opening or requesting review on a Pull Request, confirm that:

- [ ] All new and existing backend tests pass (`pytest`).
- [ ] Backend code coverage does not decrease (must be `>= 80%`).
- [ ] Backend code passes `ruff check` and `ruff format --check`.
- [ ] Frontend compiles with zero TypeScript errors (`npx tsc --noEmit`).
- [ ] Frontend unit tests pass (`npm run test`).
- [ ] Frontend passes ESLint checks with zero warnings (`npm run lint`).
- [ ] All new user-facing strings are localized in both `en.json` and `hi.json`.
- [ ] No secrets, credentials, or private API keys are included in git history.
- [ ] Any new endpoint or schema changes are documented in `API_SPECIFICATION.md`.

### Pull Request Template

When creating a PR on GitHub, please use the following template:

```markdown
## Description
<!-- Provide a concise summary of the changes and the problem solved. -->

## Motivation & Context
<!-- Why is this change required? What issue does it resolve? -->
Closes #<!-- issue number -->

## Type of Change
- [ ] 🚀 New feature (non-breaking change which adds functionality)
- [ ] 🐛 Bug fix (non-breaking change which fixes an issue)
- [ ] 🛠️ Refactoring (code improvement with no functional change)
- [ ] 📝 Documentation update
- [ ] 🧪 Testing enhancement
- [ ] 🔒 Security fix

## Verification & Testing
<!-- Describe the tests you ran to verify your changes. Include steps to reproduce. -->
1. Run backend test suite: `pytest tests/test_my_feature.py -v`
2. Tested frontend manually via: `http://localhost:5175/tools/...`

## Pre-Flight Checklist
- [ ] My code adheres to the style guidelines of this project
- [ ] I have performed a self-review of my own code
- [ ] I have added tests that prove my fix or feature is effective
- [ ] All CI checks pass locally
- [ ] Symmetrical translation keys added in `en.json` and `hi.json` (if applicable)
```

### Review & Merge Strategy

1. **Maintainer Review**: At least one core maintainer must review and approve the PR.
2. **CI Gates**: All GitHub Actions workflows (`Backend Tests & Alembic Gate`, `Frontend Build & Type Check`, `Lint & Format`) must pass with green checks.
3. **Squash and Merge**: PRs are merged using **Squash and Merge** to maintain a linear and easily readable history on `main`.

---

## 8. Testing Guidelines

Automated testing is mandatory for all bug fixes and features.

### Backend Testing (Pytest)

Backend tests reside in `backend/tests/` and use `pytest` with `pytest-asyncio`.

```bash
cd backend

# Run the complete test suite
pytest -v

# Run with coverage report and fail if coverage is under 80%
pytest --cov=app --cov-report=term-missing --cov-fail-under=80

# Run a specific test file
pytest tests/test_pdf_service.py -v

# Run tests matching a specific pattern
pytest -k "test_convert_to_webp" -v
```

#### Writing an Asynchronous Backend Test

```python
import pytest
from httpx import AsyncClient
from app.main import app

@pytest.mark.asyncio
async def test_convert_endpoint_health():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        response = await ac.get("/health/ready")
    assert response.status_code == 200
    assert response.json()["status"] == "ready"
```

### Frontend Unit Testing (Vitest)

Frontend tests reside in `frontend/src/**/__tests__/` or next to components with the `.test.tsx` extension.

```bash
cd frontend

# Run all Vitest tests
npm run test

# Run tests with code coverage report
npm run test:coverage

# Run tests in watch mode
npx vitest
```

#### Writing a Component Test

```typescript
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import BackToToolsButton from '@/components/BackToToolsButton';
import { BrowserRouter } from 'react-router-dom';

describe('BackToToolsButton', () => {
  it('renders navigation link back to tools catalog', () => {
    render(
      <BrowserRouter>
        <BackToToolsButton />
      </BrowserRouter>
    );
    expect(screen.getByRole('link')).toBeInTheDocument();
  });
});
```

### End-to-End Testing (Playwright)

Playwright tests verify critical user workflows across browsers (file upload, tool processing, download).

```bash
cd frontend

# Run all Playwright tests
npm run test:e2e

# Run tests in interactive UI mode (useful for debugging)
npx playwright test --ui

# Run tests in a visible headed browser
npx playwright test --headed
```

---

## 9. Adding a New Tool (Step-by-Step Guide)

Follow this 8-step tutorial to add any new file conversion or processing tool end-to-end.

### Step 1: Implement the Core Processing Service
Create or extend the relevant domain service in `backend/app/services/<domain>/`. For example, a Markdown-to-PDF converter in `backend/app/services/pdf/markdown_pdf_service.py`:

```python
import os
import markdown
from weasyprint import HTML

class MarkdownPdfService:
    @staticmethod
    def convert_md_to_pdf(input_path: str, output_path: str) -> str:
        """Converts Markdown text content to a formatted PDF document."""
        with open(input_path, "r", encoding="utf-8") as f:
            md_text = f.read()

        html_body = markdown.markdown(md_text, extensions=["tables", "fenced_code"])
        styled_html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: sans-serif; line-height: 1.6; padding: 20px; }}
                pre {{ background: #f4f4f4; padding: 10px; border-radius: 5px; }}
            </style>
        </head>
        <body>{html_body}</body>
        </html>
        """
        HTML(string=styled_html).write_pdf(output_path)
        return output_path
```

### Step 2: Register Tool in Backend Registry
Register the tool in `backend/app/services/tool_registry.py` under `DEFAULT_TOOLS`:

```python
{"id": "md-to-pdf", "name": "Markdown to PDF", "category": "pdf", "enabled": True, "min_plan": "free", "maintenance_mode": False},
```

### Step 3: Expose FastAPI Route Controller
Create or update the endpoint in `backend/app/api/pdf.py`:

```python
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from app.services.pdf.markdown_pdf_service import MarkdownPdfService
import tempfile
import os

router = APIRouter(prefix="/pdf", tags=["pdf"])

@router.post("/convert/md-to-pdf")
async def convert_markdown_to_pdf(file: UploadFile = File(...)):
    if not file.filename.endswith((".md", ".markdown")):
        raise HTTPException(status_code=400, detail="Invalid file type. Please upload a .md file.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".md") as temp_in:
        content = await file.read()
        temp_in.write(content)
        input_path = temp_in.name

    output_path = input_path.replace(".md", ".pdf")
    try:
        MarkdownPdfService.convert_md_to_pdf(input_path, output_path)
        return FileResponse(
            path=output_path,
            filename=f"{os.path.splitext(file.filename)[0]}.pdf",
            media_type="application/pdf"
        )
    finally:
        if os.path.exists(input_path):
            os.remove(input_path)
```

### Step 4: Register Tool Definition in Frontend
Add the metadata card to `frontend/src/utils/tools.ts`:

```typescript
{
  id: 'md-to-pdf',
  title: 'Markdown to PDF',
  description: 'Convert Markdown documentation into styled PDF documents',
  icon: '📝',
  category: 'pdf',
  acceptedFormats: ['md', 'markdown'],
  route: '/tools/pdf/md-to-pdf',
}
```

### Step 5: Implement or Configure Frontend Tool Component
You can leverage `FileToolPage` in `frontend/src/tools/FileToolPage.tsx`:

```tsx
export const MarkdownToPDFTool: React.FC = () => (
  <FileToolPage
    title="Markdown to PDF"
    description="Convert your .md files into beautifully formatted PDF documents in seconds."
    icon="📝"
    acceptedFormats={['md', 'markdown']}
    maxSizeMB={20}
    endpoint="/api/v1/pdf/convert/md-to-pdf"
    outputExtension="pdf"
  />
);
```

### Step 6: Add Route in Route Manifest
Register the route in `frontend/src/routes/routesConfig.tsx`:

```typescript
// 1. Lazy load component
const MarkdownToPDFTool = React.lazy(() =>
  import('@/tools/FileToolPage').then(m => ({ default: m.MarkdownToPDFTool }))
);

// 2. Add to routesConfig array
{ path: '/tools/pdf/md-to-pdf', element: <MarkdownToPDFTool /> },
```

### Step 7: Add Translation Keys
Add translation keys to both `frontend/src/i18n/locales/en.json` and `hi.json` (see Section 10).

### Step 8: Write Tests
- Write a backend test in `backend/tests/test_pdf_service.py`.
- Write a frontend tool route test in `frontend/src/utils/__tests__/tools.test.ts`.

---

## 10. Internationalization (i18n)

ConvertX AI supports multiple languages using `react-i18next`. Currently, **English (`en`)** and **Hindi (`hi`)** are primary, with additional locales expanding.

### Symmetrical Localization Rule
**Strict Rule**: Every new key added to `frontend/src/i18n/locales/en.json` **MUST** also be added to `frontend/src/i18n/locales/hi.json`. Missing keys cause UI fallback issues and will be flagged in code reviews.

### JSON Translation Structure

#### English (`frontend/src/i18n/locales/en.json`):
```json
{
  "tools": {
    "mdToPdf": {
      "title": "Markdown to PDF",
      "description": "Convert Markdown files to beautiful PDF documents",
      "action": "Convert to PDF"
    }
  }
}
```

#### Hindi (`frontend/src/i18n/locales/hi.json`):
```json
{
  "tools": {
    "mdToPdf": {
      "title": "मार्कडाउन से पीडीएफ",
      "description": "मार्कडाउन फ़ाइलों को आकर्षक पीडीएफ दस्तावेजों में बदलें",
      "action": "पीडीएफ में बदलें"
    }
  }
}
```

### Using Translations in React Components

Never hardcode user-facing strings directly in JSX:

```tsx
import { useTranslation } from 'react-i18next';

export const MyComponent: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div>
      <h1>{t('tools.mdToPdf.title')}</h1>
      <p>{t('tools.mdToPdf.description')}</p>
      <button>{t('tools.mdToPdf.action')}</button>
    </div>
  );
};
```

---

## 11. Security Guidelines

Because ConvertX AI handles user files and document conversions, strict security practices are vital.

### 1. File Validation
- **Validate Magic Bytes / MIME Type**: Never trust the file extension provided by the client. Validate the true MIME type using `python-magic` or header byte inspection.
- **Enforce File Size Limits**: Ensure uploaded files do not exceed defined limits (`MAX_PDF_SIZE`, `MAX_IMAGE_SIZE`, `MAX_VIDEO_SIZE`).
- **Sanitize Filenames**: Prevent Directory Traversal attacks (`../../etc/passwd`). Always strip relative path components using `os.path.basename` and replace special characters before saving to disk.

### 2. Input Sanitization & Command Safety
- **No Unsafe Shell Execution**: When invoking external CLI tools (e.g., `ffmpeg`), never use `shell=True` with unvalidated user strings. Pass arguments as a list:
  ```python
  # Safe:
  subprocess.run(["ffmpeg", "-i", input_path, "-vn", output_path], check=True)

  # UNSAFE - NEVER DO THIS:
  # subprocess.run(f"ffmpeg -i {user_input}", shell=True)
  ```
- **Prevent SSRF (Server-Side Request Forgery)**: For tools that download media from remote URLs (such as `social_service`), strictly block requests targeting loopback (`127.0.0.1`), private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), and cloud metadata IP addresses (`169.254.169.254`).

### 3. Secrets & Sensitive Data Handling
- **Never commit `.env` files, API keys, private certificates, or passwords**.
- Use Gitleaks locally or via CI to scan for committed secrets before pushing:
  ```bash
  # Check git history for secrets
  git log --all -p | grep -E "(API_KEY|SECRET|PASSWORD|mongodb\+srv|rzp_)" | head -30
  ```
- **Never log secrets or PII**: Ensure logging statements do not print authorization headers, passwords, authentication tokens, or sensitive document text.

### 4. Reporting Security Vulnerabilities
If you discover a security vulnerability, please do **NOT** open a public issue on GitHub. Instead, report it privately to:
- **Email**: `security@convertx.ai` (or via private GitHub Security Advisories)
- Please provide details on the vulnerability, steps to reproduce, and impact. We will respond promptly within 48 hours.

---

## 12. Code of Conduct

ConvertX AI is dedicated to providing a welcoming, inclusive, and harassment-free experience for everyone, regardless of background, gender, sexual orientation, disability, physical appearance, race, ethnicity, or religion.

### Our Standards
- **Be Respectful**: Treat all contributors and users with dignity and professional empathy.
- **Collaborate Openly**: Provide constructive, helpful feedback in code reviews. Focus on the code, not the person.
- **Honor Confidentiality**: Respect privacy and sensitive project discussions.

### Unacceptable Behavior
Harassment, discriminatory comments, trolling, personal attacks, or unwelcome sexual attention will not be tolerated.

Violations can be reported to `community@convertx.ai`. Project maintainers have the right and responsibility to remove or edit comments, issues, and pull requests that do not align with this Code of Conduct.

---

Thank you for helping make **ConvertX AI** an outstanding tool for everyone! Happy coding! 🚀
