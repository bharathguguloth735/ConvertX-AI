# 💻 ConvertX AI (ConvertXAI) — Developer & Contributor Guide

**Document Version**: `1.0.0`  
**Audience**: Core Developers, Contributors, and System Architects

---

## 📑 Table of Contents
1. [Repository Mental Model & Directory Map](#1-repository-mental-model--directory-map)
2. [Local Development Environment Setup](#2-local-development-environment-setup)
3. [Coding Standards & TypeScript/Python Conventions](#3-coding-standards--typescriptpython-conventions)
4. [Tutorial: Adding a New Tool End-to-End](#4-tutorial-adding-a-new-tool-end-to-end)
5. [Testing Discipline & Validation Commands](#5-testing-discipline--validation-commands)
6. [Git Workflow, PR Checklist & CI Gates](#6-git-workflow-pr-checklist--ci-gates)

---

## 1. Repository Mental Model & Directory Map

```
ConvertX AI/convertxai/
├── ARCHITECTURE.md            # High-level system architecture specification
├── API_SPECIFICATION.md       # Comprehensive REST API reference
├── DEPLOYMENT_RUNBOOK.md      # Production operations & deployment runbook
├── DEVELOPER_GUIDE.md         # This engineering contributor guide
├── backend/                   # FastAPI async application
│   ├── app/
│   │   ├── api/               # Domain API route controllers
│   │   ├── core/              # Custom exceptions & global error handlers
│   │   ├── models/            # SQLAlchemy 2.0 Mapped data models
│   │   ├── schemas/           # Pydantic v2 validation & response contracts
│   │   ├── security/          # Auth, JWT, rate limiting, and RBAC
│   │   ├── services/          # Pure business logic (PDF, image, audio, AI)
│   │   ├── templates/         # Jinja2 transactional email templates
│   │   ├── utils/             # Hybrid cache, validators, telemetry
│   │   └── workers/           # Celery background tasks & beat schedules
│   └── tests/                 # Pytest asynchronous integration & contract suites
├── frontend/                  # React 18 + Vite 5 single-page application
│   ├── src/
│   │   ├── api/               # Axios client with retry & SSE streaming
│   │   ├── components/        # Reusable UI components & sectional boundaries
│   │   │   └── admin/         # Decomposed modular admin subcomponents
│   │   ├── pages/             # Route pages
│   │   │   ├── auth/          # Modular login, register, OAuth, email verify
│   │   │   └── dashboard/     # Modular dashboard layout, overview, my files
│   │   ├── routes/            # Declarative route configuration & guards
│   │   ├── store/             # Zustand reactive state stores
│   │   ├── tools/             # Dedicated document editing studios & converters
│   │   └── utils/             # Helpers, formatters, and dropzone registries
│   └── src/test/              # Vitest test setup and mock configurations
```

---

## 2. Local Development Environment Setup

### Prerequisites
- **Node.js**: `>= 20.x` (LTS recommended)
- **Python**: `>= 3.11` (Python 3.11, 3.12, or 3.13)
- **FFmpeg**: Required for audio/video cutting, conversion, and compression
- **Redis**: Optional locally (in-memory fallbacks activate automatically if absent)

### 1. Backend Setup
```bash
cd backend
python -m venv venv

# Activate Virtualenv:
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env

# Dependency Management with pip-tools:
# 1. Direct dependencies are tracked in pyproject.toml and backend/requirements.in
# 2. Dev/test dependencies are tracked in backend/requirements-dev.in
# 3. Compile pinned lockfiles:
python ../scripts/compile_requirements.py
# Or using pip-compile directly:
pip-compile requirements.in -o requirements.txt
pip-compile requirements-dev.in -o requirements-dev.txt
# 4. Sync installed environment:
pip-sync requirements.txt requirements-dev.txt

# Run FastAPI development server:
uvicorn app.main:app --reload --port 8000
```
- Swagger UI Documentation: `http://localhost:8000/docs`
- Health Probe: `http://localhost:8000/health/ready`

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
- Vite Client UI: `http://localhost:5173`

---

## 3. Coding Standards & TypeScript/Python Conventions

### Python (Backend)
- **Type Hints**: Strict typing with Python 3.10+ syntax (`int | None`, `list[str]`, `Callable`).
- **SQLAlchemy 2.0**: Always use `Mapped[T] = mapped_column()` style in models. Never import legacy `Column` from `sqlalchemy`.
- **Database Queries**: Prefer 2.0 syntax: `await db.execute(select(Model).where(...))` over legacy `.query()`.
- **Error Handling**: Raise domain exceptions from `app.core.exceptions` (`ResourceNotFoundException`, `ConflictException`, `ValidationException`) rather than ad-hoc `HTTPException`.

### TypeScript / React (Frontend)
- **Strict Mode**: `tsconfig.json` enforces `noUnusedLocals: true` and `strict: true`. Do not leave unused imports or variables.
- **Component Decomposition**: Never allow a page or component file to exceed **350 lines**. Split into domain subcomponents under dedicated directories (`components/domain/` or `pages/domain/`).
- **React 18 JSX Transform**: Do not include unused `import React from 'react';` when only JSX tags are rendered unless types (like `React.FC` or `React.ReactNode`) are used.
- **Styling**: Adhere to the established Tailwind CSS palette. Avoid ad-hoc magic hex codes; use predefined design tokens (`brand-500`, `slate-900`, `emerald-500`).

---

## 4. Tutorial: Adding a New Tool End-to-End

Follow this 7-step checklist to add any new file conversion, editing, or AI tool:

### Step 1: Register Tool in Backend Registry (`backend/app/services/tool_registry.py`)
```python
tool_registry.register(
    tool_type="image_to_webp",
    category="image",
    name="Convert Image to WebP",
    description="High-speed conversion to modern WebP format",
    requires_pro=False
)
```

### Step 2: Implement Core Conversion Logic (`backend/app/services/media/image_service.py`)
```python
async def convert_to_webp(input_path: str, output_path: str, quality: int = 85) -> str:
    from PIL import Image
    with Image.open(input_path) as img:
        img.save(output_path, "WEBP", quality=quality)
    return output_path
```

### Step 3: Expose FastAPI Route Controller (`backend/app/api/media.py`)
```python
@image_router.post("/convert/webp")
async def convert_image_webp(
    file_id: str,
    db: AsyncSession = Depends(get_db),
    user: Optional[User] = Depends(get_current_user_optional)
):
    # Lookup file, process, and return result
    ...
```

### Step 4: Register Frontend Tool Card (`frontend/src/utils/tools.ts`)
```typescript
{
  id: 'image-to-webp',
  name: 'Image to WebP',
  description: 'Convert any image into compressed WebP format.',
  category: 'image',
  icon: '🖼️',
  route: '/tools/image/convert-webp',
  popular: true,
}
```

### Step 5: Add Frontend Route in Manifest (`frontend/src/routes/routesConfig.tsx`)
```typescript
const ImageToWebPTool = React.lazy(() => import('@/tools/ImageToWebPTool'));
// Add into tools route group:
{ path: '/tools/image/convert-webp', element: <ImageToWebPTool /> }
```

### Step 6: Write Automated Tests
- Backend: add test in `backend/tests/` verifying conversion execution and error cases.
- Frontend: add component test in `frontend/src/tools/__tests__/`.

---

## 5. Testing Discipline & Validation Commands

### Backend Test Execution
```bash
cd backend

# Run all test suites:
pytest -v

# Run with coverage report:
pytest --cov=app --cov-report=term-missing --cov-fail-under=70

# Run OpenAPI contract verification:
pytest tests/test_openapi_contract.py -v

# Run error handling tests:
pytest tests/test_error_handling.py -v
```

### Frontend Test Execution & Build Verification
```bash
cd frontend

# Run Vitest test suites:
npm run test

# Run TypeScript compilation check:
npx tsc --noEmit

# Run production bundle build:
npm run build
```

---

## 6. Git Workflow, PR Checklist & CI Gates

### Branch Naming Conventions
- `feature/feature-name` — New feature or tool implementation
- `fix/bug-description` — Defect or security patch
- `refactor/component-name` — Code reorganization without functional changes
- `docs/doc-update` — Documentation, OpenAPI spec, or runbook additions

### Pull Request Quality Gate
Before submitting any Pull Request, ensure:
- [ ] `pytest` passes with 0 failures and coverage `>= 70%`.
- [ ] `npx tsc --noEmit` exits with code 0.
- [ ] `npm run test` passes with 100% test success rate.
- [ ] `npm run build` compiles without bundle warnings or oversized chunks.
- [ ] Any new route or schema is documented in `API_SPECIFICATION.md`.
