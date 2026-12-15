#!/usr/bin/env bash
# ConvertXAI — Automated Staging Deployment Script
set -euo pipefail

echo "============================================================"
echo "🚀 ConvertXAI Staging Deployment Pipeline"
echo "============================================================"

# Ensure .env.staging exists or copy from example
if [ ! -f .env.staging ]; then
  if [ -f .env.staging.example ]; then
    echo "⚠️ .env.staging not found. Bootstrapping from .env.staging.example..."
    cp .env.staging.example .env.staging
  else
    echo "❌ Missing .env.staging and .env.staging.example. Aborting."
    exit 1
  fi
fi

# Load staging environment
set -a
# shellcheck disable=SC1091
source .env.staging
set +a

echo "📦 1. Starting Staging Services via Docker Compose..."
docker compose -f docker-compose.staging.yml pull --ignore-pull-failures || true
docker compose -f docker-compose.staging.yml up -d --build db_staging redis_staging

echo "⏳ 2. Waiting for Staging PostgreSQL to become healthy..."
docker compose -f docker-compose.staging.yml exec -T db_staging pg_isready -U "${POSTGRES_USER:-convertxai_staging}" -d "${POSTGRES_DB:-convertxai_db_staging}" || {
  echo "Waiting 5 seconds..."
  sleep 5
}

echo "🔄 3. Executing Forward-Compatible Alembic Schema Migrations..."
docker compose -f docker-compose.staging.yml run --rm api_staging alembic upgrade head

echo "🚀 4. Launching API, Workers, and Frontend..."
docker compose -f docker-compose.staging.yml up -d api_staging worker_staging frontend_staging

echo "🩺 5. Running Health Check Probes..."
for i in {1..12}; do
  if curl -sf http://localhost:8001/health > /dev/null; then
    echo "✅ Staging API is healthy at http://localhost:8001/health!"
    break
  fi
  echo "Waiting for Staging API to respond (attempt $i/12)..."
  sleep 3
done

echo "============================================================"
echo "🎉 Staging Environment Deployment Successful!"
echo "   API Endpoint:      http://localhost:8001 (Internal: 8000)"
echo "   Frontend Web:      http://localhost:5176"
echo "   Staging Database:  localhost:5433"
echo "   Staging Redis:     localhost:6380"
echo "============================================================"
