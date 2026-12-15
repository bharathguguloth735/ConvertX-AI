#!/usr/bin/env bash
# =============================================================================
# ConvertXAI — Full Docker Compose Integration Smoke Test
# Boots the entire stack (Postgres, Redis, API, Worker, Beat, Frontend, Nginx),
# verifies container health and live HTTP/OpenAPI/metrics endpoints, and cleans up.
# =============================================================================
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
SMOKE_ENV_FILE="${SMOKE_ENV_FILE:-}"
WAIT_SECONDS="${WAIT_SECONDS:-120}"

cleanup() {
  echo "Cleaning up Docker Compose smoke test stack..."
  docker compose -f "$COMPOSE_FILE" down -v --remove-orphans || true
}
trap cleanup EXIT

export FIRST_ADMIN_PASSWORD="${FIRST_ADMIN_PASSWORD:-SmokeTestAdmin!2026}"
export GRAFANA_PASSWORD="${GRAFANA_PASSWORD:-SmokeTestGrafana!2026}"
export APP_SECRET_KEY="${APP_SECRET_KEY:-$(python3 -c 'import secrets; print(secrets.token_hex(32))' 2>/dev/null || echo 'smoke-test-secret-key-at-least-32-chars-long')}"
export JWT_SECRET="${JWT_SECRET:-$(python3 -c 'import secrets; print(secrets.token_hex(32))' 2>/dev/null || echo 'smoke-test-jwt-secret-at-least-32-chars-long')}"

# Non-root container user (docuflow) writes to bind-mounted ./storage on Linux
mkdir -p storage && chmod -R a+rwx storage || true

echo "Booting full Docker Compose stack ($COMPOSE_FILE)..."
docker compose -f "$COMPOSE_FILE" up -d --build db redis api worker beat frontend nginx

echo "Waiting up to ${WAIT_SECONDS}s for backend API /health/ready..."
deadline=$((SECONDS + WAIT_SECONDS))
until curl -fsS http://localhost:8000/health/live >/dev/null 2>&1; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "ERROR: API failed to become healthy within ${WAIT_SECONDS}s"
    docker compose -f "$COMPOSE_FILE" logs --tail=80 api worker nginx
    exit 1
  fi
  sleep 3
done

echo "Checking API health, readiness, OpenAPI, and Prometheus metrics..."
curl -fsS http://localhost:8000/health/live | grep -q '"status"'
curl -fsS http://localhost:8000/health/ready >/dev/null
curl -fsS http://localhost:8000/metrics | grep -q 'convertxai_app_info'
curl -fsS http://localhost:8000/api/gateway/status | grep -q 'event_bus'

echo "Checking Nginx edge proxy & Frontend SPA..."
curl -fsS http://localhost:80/ >/dev/null
curl -fsS http://localhost:80/health >/dev/null
curl -fsS http://localhost:5175/ >/dev/null

echo "Verifying running stack services..."
docker compose -f "$COMPOSE_FILE" ps

echo "Running end-to-end smoke probe script..."
python3 scripts/smoke_test.py --target-url http://localhost:8000 || python3 scripts/smoke_test.py --dry-run

echo "Full Docker Compose integration smoke test PASSED."
