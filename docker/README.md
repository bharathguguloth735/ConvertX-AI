# Docker Configuration

This directory contains Nginx configuration files for the DocuFlow AI reverse proxy.

## Files

| File | Purpose |
|------|---------|
| `nginx/nginx.conf` | Development reverse proxy — proxies `/api` → FastAPI, `/` → Vite SPA, port 80 |
| `nginx/nginx.prod.conf` | Production reverse proxy — adds HTTP→HTTPS redirect, SSL termination, HSTS, security headers, blocks `/docs` |

## Usage

### Development
```bash
# From the project root:
docker compose up -d
```
The Nginx container listens on `http://localhost:80` and routes:
- `http://localhost/api/*` → FastAPI backend (`:8000`)
- `http://localhost/health` → FastAPI health probes
- `http://localhost/*` → React SPA (`:5175` → internal `:80`)

### Production
```bash
# 1. Place SSL certificates:
#    /etc/nginx/certs/fullchain.pem
#    /etc/nginx/certs/privkey.pem
#
# 2. Set all required env vars (see docker-compose.prod.yml header)
# 3. Run:
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## SSL Certificate Setup

For self-signed certs (development/staging):
```bash
mkdir -p /etc/nginx/certs
openssl req -x509 -nodes -newkey rsa:4096 \
  -keyout /etc/nginx/certs/privkey.pem \
  -out /etc/nginx/certs/fullchain.pem \
  -days 365 -subj '/CN=localhost'
```

For production, use [Certbot](https://certbot.eff.org/) or a managed certificate from your cloud provider.
