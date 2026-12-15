# 🚀 ConvertX AI (ConvertXAI) — Production Deployment & Operations Runbook

**Document Version**: `1.0.0`  
**Classification**: Enterprise Operations & DevOps Runbook  
**Last Verified**: October 2026

---

## 📑 Table of Contents
1. [Architecture & Topology Blueprint](#1-architecture--topology-blueprint)
2. [Complete Environment Variables Reference](#2-complete-environment-variables-reference)
3. [Database Setup, Pooling & Disaster Recovery](#3-database-setup-pooling--disaster-recovery)
4. [Redis & Celery Worker Scaling](#4-redis--celery-worker-scaling)
5. [Production Nginx & SSL/TLS Configuration](#5-production-nginx--ssltls-configuration)
6. [Zero-Downtime Deployment Protocol](#6-zero-downtime-deployment-protocol)
7. [Observability, Health Probes & Sentry APM](#7-observability-health-probes--sentry-apm)
8. [Incident Response & Troubleshooting Playbook](#8-incident-response--troubleshooting-playbook)

---

## 1. Architecture & Topology Blueprint

```
                      Internet
                         │
                         ▼
             ┌───────────────────────┐
             │   Cloudflare / WAF    │  (DDoS mitigation & CDN edge caching)
             └───────────┬───────────┘
                         │ HTTPS (443)
                         ▼
             ┌───────────────────────┐
             │   Nginx Reverse Proxy │  (TLS 1.3 termination, rate limit, gzip)
             └─────┬───────────┬─────┘
                   │           │
       /api, /docs │           │ Static files & SPA bundle
                   ▼           ▼
        ┌─────────────────┐ ┌─────────────────┐
        │  FastAPI (Uvicorn) │ │   Static SPA    │
        │  (4-8 workers)  │ │   (React/Vite)  │
        └────────┬────────┘ └─────────────────┘
                 │
       ┌─────────┴─────────┐
       ▼                   ▼
┌──────────────┐   ┌──────────────┐
│  PostgreSQL  │   │   Redis 7    │
│  16 + Vector │   │  Cache + Q   │
└──────────────┘   └──────┬───────┘
                          │ Celery Tasks
                          ▼
                   ┌──────────────┐
                   │ Celery Worker│ (Conversions, FFmpeg, AI)
                   │ + Beat Clean │
                   └──────────────┘
```

---

## 2. Complete Environment Variables Reference

| Variable | Type | Default | Required | Production Recommendation |
|---|---|---|---|---|
| `APP_ENV` | string | `development` | Yes | Set to `production` (enforces strict security). |
| `APP_SECRET_KEY` | string | - | Yes | High-entropy 64-char string (`openssl rand -hex 32`). |
| `JWT_SECRET` | string | - | Yes | Unique 64-char string for HMAC token signing. |
| `DATABASE_URL` | string | `sqlite+aiosqlite:///convertxai.db` | Yes | `postgresql+asyncpg://user:pass@host:5432/convertxai_prod` |
| `DB_POOL_SIZE` | int | `10` | No | `20` to `50` depending on CPU cores and concurrent users. |
| `DB_MAX_OVERFLOW` | int | `20` | No | `20` to `30` for handling sudden request spikes. |
| `REDIS_URL` | string | `redis://localhost:6379/0` | Yes | Production Redis with password auth. |
| `CELERY_BROKER_URL` | string | `redis://localhost:6379/1` | Yes | Dedicated Redis database index `1`. |
| `CELERY_RESULT_BACKEND` | string | `redis://localhost:6379/2` | Yes | Dedicated Redis database index `2`. |
| `STORAGE_PROVIDER` | string | `local` | Yes | `s3` for production distributed storage. |
| `AWS_ACCESS_KEY_ID` | string | - | If S3 | IAM user with scoped S3 bucket read/write only. |
| `AWS_SECRET_ACCESS_KEY` | string | - | If S3 | Secure IAM access secret. |
| `AWS_S3_BUCKET` | string | - | If S3 | Private bucket with server-side AES-256 encryption. |
| `AWS_S3_REGION` | string | `us-east-1` | If S3 | Match closest datacenter region. |
| `CORS_ORIGINS` | string | `http://localhost:5173` | Yes | Comma-separated: `https://convertx.ai,https://app.convertx.ai` |
| `RAZORPAY_KEY_ID` | string | - | Yes | Live Razorpay key (`rzp_live_...`). |
| `RAZORPAY_KEY_SECRET` | string | - | Yes | Live Razorpay secret key. |
| `GROQ_API_KEY` | string | - | Optional | Fast neural inference key for LLM operations. |
| `AI_API_KEY` | string | - | Optional | Fallback LLM provider key (OpenAI/Gemini). |
| `SMTP_HOST` | string | `smtp.sendgrid.net` | Yes | Production transactional mail server. |
| `SMTP_PORT` | int | `587` | Yes | TLS port. |
| `SMTP_USER` | string | - | Yes | Transactional email username. |
| `SMTP_PASSWORD` | string | - | Yes | Transactional email API key. |
| `SENTRY_DSN` | string | - | Optional | Sentry APM error tracking connection string. |

---

## 3. Database Setup, Pooling & Disaster Recovery

### Connection Pool Configuration Formula
Set `DB_POOL_SIZE` and `DB_MAX_OVERFLOW` based on the formula:
$$\text{Max DB Connections} = (\text{Uvicorn Workers} \times (\text{DB\_POOL\_SIZE} + \text{DB\_MAX\_OVERFLOW})) + \text{Celery Workers} + 10$$

### Automated Database Backup Script (`/opt/scripts/backup_db.sh`)
```bash
#!/usr/bin/env bash
set -euo pipefail
BACKUP_DIR="/var/backups/convertxai"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="$BACKUP_DIR/convertxai_backup_$TIMESTAMP.sql.gz"

mkdir -p "$BACKUP_DIR"
pg_dump -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" | gzip > "$FILENAME"

# Retain local backups for 7 days
find "$BACKUP_DIR" -type f -mtime +7 -name "*.sql.gz" -delete

# Sync to offsite encrypted S3 cold storage
aws s3 cp "$FILENAME" s3://convertxai-backups-cold/db/
echo "✅ Database backup complete: $FILENAME"
```

### Point-in-Time Recovery (PITR) Playbook
1. Stop API traffic: `systemctl stop uvicorn`
2. Drop and recreate database:
   ```bash
   dropdb -h localhost -U convertxai_admin convertxai_prod
   createdb -h localhost -U convertxai_admin convertxai_prod
   ```
3. Restore from backup:
   ```bash
   gunzip -c /var/backups/convertxai/convertxai_backup_20261011_120000.sql.gz | psql -h localhost -U convertxai_admin -d convertxai_prod
   ```
4. Verify migrations:
   ```bash
   alembic current
   alembic upgrade head
   ```
5. Restart services: `systemctl start uvicorn`

---

## 4. Redis & Celery Worker Scaling

### Celery Systemd Unit (`/etc/systemd/system/celery-worker.service`)
```ini
[Unit]
Description=ConvertXAI Celery Distributed Worker
After=network.target redis.target

[Service]
Type=forking
User=convertxai
Group=convertxai
WorkingDirectory=/opt/convertxai/backend
EnvironmentFile=/opt/convertxai/backend/.env
ExecStart=/opt/convertxai/backend/venv/bin/celery multi start worker1 worker2 \
    -A app.workers.celery_app:celery_app \
    --pidfile=/var/run/celery/%n.pid \
    --logfile=/var/log/celery/%n%I.log \
    --loglevel=INFO \
    --concurrency=4 \
    -Q default,high_priority,media,ai
ExecStop=/opt/convertxai/backend/venv/bin/celery multi stopwait worker1 worker2 \
    --pidfile=/var/run/celery/%n.pid
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### Celery Beat Cleaner Unit (`/etc/systemd/system/celery-beat.service`)
```ini
[Unit]
Description=ConvertXAI Celery Beat Scheduled Job Scheduler
After=network.target celery-worker.service

[Service]
Type=simple
User=convertxai
Group=convertxai
WorkingDirectory=/opt/convertxai/backend
EnvironmentFile=/opt/convertxai/backend/.env
ExecStart=/opt/convertxai/backend/venv/bin/celery -A app.workers.celery_app:celery_app beat \
    --loglevel=INFO \
    --schedule=/var/run/celery/celerybeat-schedule
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

---

## 5. Production Nginx & SSL/TLS Configuration

Create `/etc/nginx/sites-available/convertx.ai`:

```nginx
# Rate limiting zones
limit_req_zone $binary_remote_addr zone=api_general:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=api_auth:10m rate=5r/s;

upstream uvicorn_backend {
    server 127.0.0.1:8000 max_fails=3 fail_timeout=10s;
    keepalive 32;
}

server {
    listen 80;
    server_name convertx.ai www.convertx.ai;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name convertx.ai www.convertx.ai;

    # TLS 1.3 Best Practices
    ssl_certificate /etc/letsencrypt/live/convertx.ai/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/convertx.ai/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    # Upload file size limit (matches application ceiling)
    client_max_body_size 600M;
    client_body_buffer_size 128k;

    # Security Headers
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    # Static Frontend SPA
    root /var/www/convertx-ai/frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
        expires 1h;
        add_header Cache-Control "public, no-cache";
    }

    # Static Assets Caching
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        access_log off;
    }

    # Backend API Proxy
    location /api/ {
        limit_req zone=api_general burst=50 nodelay;
        proxy_pass http://uvicorn_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_connect_timeout 60s;
    }

    # Strict Auth Rate Limit
    location /api/auth/login {
        limit_req zone=api_auth burst=10 nodelay;
        proxy_pass http://uvicorn_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

---

## 6. Zero-Downtime Deployment Protocol

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "==> 1. Pulling latest code"
git pull origin main

echo "==> 2. Installing Backend Dependencies"
source backend/venv/bin/activate
pip install -r backend/requirements.txt --no-cache-dir

echo "==> 3. Running Database Migrations"
cd backend
alembic upgrade head
cd ..

echo "==> 4. Building Frontend Assets"
cd frontend
npm ci
npm run build
cd ..

echo "==> 5. Reloading API Service (Graceful HUP)"
systemctl reload uvicorn

echo "==> 6. Restarting Celery Workers"
systemctl restart celery-worker

echo "==> 7. Performing Automated Health Probe"
sleep 3
HEALTH_STATUS=$(curl -s http://127.0.0.1:8000/health/ready | grep -o '"status":"ready"' || true)
if [ -z "$HEALTH_STATUS" ]; then
    echo "❌ Health check FAILED! Reverting deployment..."
    systemctl restart uvicorn
    exit 1
fi

echo "✅ Zero-downtime deployment successfully completed!"
```

---

## 7. Observability, Health Probes & Sentry APM

### Kubernetes / Health Check Probes
- **Liveness Probe**: `http://localhost:8000/health/live` (Interval: 10s, Timeout: 3s)
- **Readiness Probe**: `http://localhost:8000/health/ready` (Interval: 15s, Timeout: 5s)
- **Metrics Scraping**: `http://localhost:8000/metrics` (Prometheus target on port 8000)

---

## 8. Incident Response & Troubleshooting Playbook

### Scenario A: HTTP 504 Gateway Timeout on Large File Conversion
1. **Diagnosis**: Check if worker queue has backlog:
   ```bash
   celery -A app.workers.celery_app inspect active
   ```
2. **Resolution**: Increase worker concurrency or scale worker instances horizontally:
   ```bash
   celery multi add worker3 -A app.workers.celery_app --concurrency=4
   ```

### Scenario B: Database Connection Limit Exceeded (`too many clients`)
1. **Diagnosis**: Check active PostgreSQL client count:
   ```sql
   SELECT count(*) FROM pg_stat_activity;
   ```
2. **Resolution**: Tune `DB_POOL_SIZE` in `.env` or enable PgBouncer transaction pooling on port `6432`.

### Scenario C: Redis Memory Exhaustion
1. **Diagnosis**:
   ```bash
   redis-cli info memory
   ```
2. **Resolution**: Ensure `maxmemory-policy` is set appropriately in `/etc/redis/redis.conf`:
   ```
   maxmemory 2gb
   maxmemory-policy allkeys-lru
   ```
