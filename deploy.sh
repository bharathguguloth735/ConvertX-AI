#!/usr/bin/env bash
# ==============================================================================
# DocuFlow AI / ConvertX AI — Production Zero-Downtime Deployment Script
# ==============================================================================
set -euo pipefail

IMAGE_TAG="${1:-latest}"
REGISTRY="${REGISTRY:-ghcr.io}"
IMAGE_PREFIX="${IMAGE_PREFIX:-${GITHUB_REPOSITORY_OWNER:-convertx-ai}}"

echo "🚀 Starting deployment of ConvertX AI (Tag: ${IMAGE_TAG})..."

# 1. Pull latest images from container registry
echo "📦 Pulling images from ${REGISTRY}..."
docker pull "${REGISTRY}/${IMAGE_PREFIX}/api:${IMAGE_TAG}" || true
docker pull "${REGISTRY}/${IMAGE_PREFIX}/frontend:${IMAGE_TAG}" || true

# 2. Run Database Migrations before rolling updates
echo "🗄️ Running Alembic database migrations..."
docker compose run --rm -e APP_ENV=production api alembic upgrade head

# 3. Gracefully reload services with zero-downtime rolling restart
echo "🔄 Updating service containers..."
docker compose up -d --remove-orphans api worker beat frontend nginx

# 4. Health Check Probe
echo "🩺 Verifying API readiness..."
MAX_RETRIES=12
COUNTER=0
READY=0

while [ $COUNTER -lt $MAX_RETRIES ]; do
  if curl -sf http://localhost:8000/health > /dev/null; then
    READY=1
    break
  fi
  COUNTER=$((COUNTER + 1))
  echo "Waiting for API to be ready... (${COUNTER}/${MAX_RETRIES})"
  sleep 5
done

if [ $READY -eq 1 ]; then
  echo "✅ Deployment successful! API is healthy and serving requests."
  exit 0
else
  echo "❌ Health check failed after deployment. Check logs with 'docker compose logs api'."
  exit 1
fi
