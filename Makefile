# ============================================================================
# ConvertX AI — Development Makefile
# ============================================================================
# Quick reference:
#   make dev          — Start backend + frontend dev servers
#   make test         — Run all backend + frontend tests
#   make lint         — Lint + format check everything
#   make build        — Production build (backend check + frontend bundle)
#   make docker       — Full Docker Compose stack
#   make seed         — Populate dev database with sample data
#   make clean        — Remove all generated artifacts
# ============================================================================

.DEFAULT_GOAL := help
SHELL := /bin/bash

# Paths
BACKEND_DIR := backend
FRONTEND_DIR := frontend
VENV := $(BACKEND_DIR)/.venv

ifeq ($(OS),Windows_NT)
	VENV_BIN := .venv/Scripts
	EXE_EXT := .exe
else
	VENV_BIN := .venv/bin
	EXE_EXT :=
endif

PYTHON := $(if $(wildcard $(BACKEND_DIR)/$(VENV_BIN)/python$(EXE_EXT)),$(VENV_BIN)/python$(EXE_EXT),python)
ALEMBIC := $(if $(wildcard $(BACKEND_DIR)/$(VENV_BIN)/alembic$(EXE_EXT)),$(VENV_BIN)/alembic$(EXE_EXT),alembic)
PYRIGHT := $(if $(wildcard $(BACKEND_DIR)/$(VENV_BIN)/pyright$(EXE_EXT)),$(VENV_BIN)/pyright$(EXE_EXT),pyright)

# Colors
CYAN := \033[36m
GREEN := \033[32m
YELLOW := \033[33m
RED := \033[31m
RESET := \033[0m

# ── Help ──────────────────────────────────────────────────────────────────────

.PHONY: help
help: ## Show this help message
	@echo ""
	@echo "$(CYAN)ConvertX AI — Development Commands$(RESET)"
	@echo "$(CYAN)═══════════════════════════════════$(RESET)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  $(GREEN)%-18s$(RESET) %s\n", $$1, $$2}'
	@echo ""

# ── Setup ─────────────────────────────────────────────────────────────────────

.PHONY: install
install: install-backend install-frontend ## Install all dependencies

.PHONY: install-backend
install-backend: ## Install Python backend dependencies
	cd $(BACKEND_DIR) && python -m venv .venv
	cd $(BACKEND_DIR) && $(VENV_BIN)/pip$(EXE_EXT) install --upgrade pip
	cd $(BACKEND_DIR) && $(VENV_BIN)/pip$(EXE_EXT) install -r requirements.txt -r requirements-dev.txt

.PHONY: install-frontend
install-frontend: ## Install Node.js frontend dependencies
	cd $(FRONTEND_DIR) && npm ci

# ── Development Servers ───────────────────────────────────────────────────────

.PHONY: dev
dev: ## Start backend + frontend dev servers (requires two terminals)
	@echo "$(YELLOW)Start in two terminals:$(RESET)"
	@echo "  Terminal 1: $(GREEN)make dev-backend$(RESET)"
	@echo "  Terminal 2: $(GREEN)make dev-frontend$(RESET)"

.PHONY: dev-backend
dev-backend: ## Start FastAPI dev server with hot-reload
	cd $(BACKEND_DIR) && $(PYTHON) -m uvicorn app.main:app --reload --port 8000

.PHONY: dev-frontend
dev-frontend: ## Start Vite dev server with HMR
	cd $(FRONTEND_DIR) && npm run dev

.PHONY: dev-worker
dev-worker: ## Start Celery worker (requires Redis)
	cd $(BACKEND_DIR) && $(PYTHON) -m celery -A app.workers.celery_app worker --loglevel=info

.PHONY: dev-beat
dev-beat: ## Start Celery Beat scheduler (requires Redis)
	cd $(BACKEND_DIR) && $(PYTHON) -m celery -A app.workers.celery_app beat --loglevel=info

.PHONY: dev-storybook
dev-storybook: ## Start Storybook component explorer
	cd $(FRONTEND_DIR) && npm run storybook

# ── Testing ───────────────────────────────────────────────────────────────────

.PHONY: test
test: test-backend test-frontend ## Run all tests

.PHONY: test-backend
test-backend: ## Run backend Pytest suite
	cd $(BACKEND_DIR) && $(PYTHON) -m pytest -v --tb=short

.PHONY: test-backend-cov
test-backend-cov: ## Run backend tests with coverage report (fail under 80%)
	cd $(BACKEND_DIR) && $(PYTHON) -m pytest -v --tb=short \
		--cov=app --cov-report=term-missing --cov-fail-under=80

.PHONY: test-integration
test-integration: ## Run live Celery worker + Redis integration tests (requires Redis)
	cd $(BACKEND_DIR) && CI_REQUIRE_REDIS=true $(PYTHON) -m pytest -v --tb=short -m integration tests/test_integration_celery_redis.py

.PHONY: test-chaos
test-chaos: ## Run chaos & circuit-breaker resilience test suites
	cd $(BACKEND_DIR) && $(PYTHON) -m pytest -v --tb=short tests/test_advanced_chaos_resilience.py tests/test_chaos_and_resilience.py tests/test_reliability_and_circuit_breaker.py

.PHONY: test-versioning
test-versioning: ## Run API v1/v2 versioning & lifecycle header tests
	cd $(BACKEND_DIR) && $(PYTHON) -m pytest -v --tb=short tests/test_api_versioning_comprehensive.py tests/test_api_versioning.py

.PHONY: test-frontend
test-frontend: ## Run frontend Vitest unit tests
	cd $(FRONTEND_DIR) && npm run test

.PHONY: test-frontend-cov
test-frontend-cov: ## Run frontend tests with coverage
	cd $(FRONTEND_DIR) && npm run test:coverage

.PHONY: test-axe
test-axe: ## Run Vitest + axe-core component accessibility tests
	cd $(FRONTEND_DIR) && npm run test:axe

.PHONY: test-a11y
test-a11y: ## Run Playwright + @axe-core/playwright WCAG 2.1 AA audit
	cd $(FRONTEND_DIR) && npm run test:a11y

.PHONY: test-e2e
test-e2e: ## Run Playwright end-to-end tests
	cd $(FRONTEND_DIR) && npm run test:e2e

.PHONY: build-storybook
build-storybook: ## Verify static Storybook build compiles cleanly
	cd $(FRONTEND_DIR) && npm run build-storybook

.PHONY: test-load
test-load: ## Run k6 smoke load tests (requires running backend)
	k6 run -e K6_SCENARIO=smoke tests/load/k6-load-test.js

# ── Linting & Formatting ─────────────────────────────────────────────────────

.PHONY: lint
lint: lint-backend lint-frontend ## Lint everything

.PHONY: lint-backend
lint-backend: ## Lint Python code with Ruff
	cd $(BACKEND_DIR) && $(PYTHON) -m ruff check .
	cd $(BACKEND_DIR) && $(PYTHON) -m ruff format --check .

.PHONY: lint-frontend
lint-frontend: ## Lint TypeScript/React with ESLint
	cd $(FRONTEND_DIR) && npm run lint

.PHONY: format
format: ## Auto-format all code
	cd $(BACKEND_DIR) && $(PYTHON) -m ruff format .
	cd $(BACKEND_DIR) && $(PYTHON) -m ruff check --fix .

.PHONY: typecheck
typecheck: typecheck-backend typecheck-frontend ## Type-check everything

.PHONY: typecheck-backend
typecheck-backend: ## Run pyright on backend
	cd $(BACKEND_DIR) && $(PYRIGHT) app/ --level warning

.PHONY: typecheck-frontend
typecheck-frontend: ## Run TypeScript compiler check
	cd $(FRONTEND_DIR) && npx tsc --noEmit

# ── Build ─────────────────────────────────────────────────────────────────────

.PHONY: build
build: build-frontend ## Production build

.PHONY: build-frontend
build-frontend: ## Build frontend production bundle
	cd $(FRONTEND_DIR) && npm run build

# ── Database ──────────────────────────────────────────────────────────────────

.PHONY: migrate
migrate: ## Apply all Alembic database migrations
	cd $(BACKEND_DIR) && $(ALEMBIC) upgrade head

.PHONY: migrate-create
migrate-create: ## Create a new Alembic migration (usage: make migrate-create MSG="add users table")
	cd $(BACKEND_DIR) && $(ALEMBIC) revision --autogenerate -m "$(MSG)"

.PHONY: migrate-check
migrate-check: ## Verify migrations are in sync with ORM models
	cd $(BACKEND_DIR) && $(ALEMBIC) check

.PHONY: seed
seed: ## Populate dev database with sample data
	cd $(BACKEND_DIR) && $(PYTHON) -m scripts.seed_dev_data

# ── Docker ────────────────────────────────────────────────────────────────────

.PHONY: docker
docker: ## Start full Docker Compose stack
	docker compose up -d

.PHONY: docker-build
docker-build: ## Build and start Docker Compose stack
	docker compose up -d --build

.PHONY: docker-down
docker-down: ## Stop Docker Compose stack
	docker compose down

.PHONY: docker-logs
docker-logs: ## Tail Docker Compose logs
	docker compose logs -f

.PHONY: docker-clean
docker-clean: ## Stop and remove all containers, volumes, and images
	docker compose down -v --rmi local

# ── Utilities ─────────────────────────────────────────────────────────────────

.PHONY: clean
clean: ## Remove all generated artifacts
	find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
	find . -type d -name .pytest_cache -exec rm -rf {} + 2>/dev/null || true
	find . -type d -name .mypy_cache -exec rm -rf {} + 2>/dev/null || true
	find . -type f -name "*.pyc" -delete 2>/dev/null || true
	rm -rf $(FRONTEND_DIR)/dist $(FRONTEND_DIR)/coverage $(FRONTEND_DIR)/storybook-static
	rm -rf $(BACKEND_DIR)/htmlcov $(BACKEND_DIR)/coverage.xml $(BACKEND_DIR)/coverage.json
	@echo "$(GREEN)✅ Cleaned all generated artifacts$(RESET)"

.PHONY: pre-commit
pre-commit: lint typecheck test ## Run all pre-commit checks (lint + type-check + test)
	@echo "$(GREEN)✅ All pre-commit checks passed$(RESET)"

.PHONY: ci
ci: lint typecheck test-backend-cov test-frontend-cov build ## Run full CI pipeline locally
	@echo "$(GREEN)✅ Full CI pipeline passed locally$(RESET)"
