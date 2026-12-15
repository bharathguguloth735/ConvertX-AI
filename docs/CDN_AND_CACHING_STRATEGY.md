# ConvertXAI — Enterprise CDN & Edge Caching Architecture

## 1. Architecture Overview
ConvertXAI leverages a multi-tier caching architecture combining **Edge CDNs** (Cloudflare or AWS CloudFront), **Reverse Proxy Caching** (Nginx), and **Browser HTTP Caching** to achieve global sub-50ms response times for static assets and sub-200ms latency for dynamic endpoints.

```mermaid
flowchart LR
    Client["Client Browser"] --> Edge["Edge CDN (Cloudflare / CloudFront)"]
    Edge --> Nginx["Nginx Ingress / HTTP/2 SSL"]
    Nginx --> FastAPI["FastAPI Application"]
    FastAPI --> Redis["Redis L1 Cache / Sentinel"]
    FastAPI --> DB[(PostgreSQL / MongoDB)]
```

---

## 2. HTTP Cache-Control Matrix

| Route / Asset Pattern | Cache-Control Header | Edge TTL | Browser TTL | Revalidation Policy |
|:---|:---|:---:|:---:|:---|
| `/assets/*.js`, `/assets/*.css` | `public, max-age=31536000, immutable` | 1 Year | 1 Year | Hashed filenames; never revalidate |
| `/favicon.*`, `/logo.png`, `/manifest.json` | `public, max-age=86400, stale-while-revalidate=604800` | 24 Hours | 24 Hours | Stale-while-revalidate background refresh |
| `/tools`, `/tools/*` (Public HTML/JSON) | `public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600` | 24 Hours | 1 Hour | Edge shields origin from high traffic |
| `/api/system/maintenance-status` | `public, max-age=15, s-maxage=30` | 30 Sec | 15 Sec | Real-time platform status |
| `/api/auth/*`, `/api/users/*` | `no-store, no-cache, must-revalidate, private` | 0 | 0 | Strictly never cached |
| `/api/files/*` (User Files & Results) | `private, no-cache, no-store, must-revalidate` | 0 | 0 | Zero persistence at edge (Security Essential #12) |

---

## 3. Cloudflare Configuration

### Page Rules / Configuration Rules:
1. **Static Assets Rule:**
   - **Match:** `convertxai.com/assets/*`
   - **Cache Level:** Cache Everything
   - **Edge Cache TTL:** 1 month
   - **Browser Cache TTL:** 1 year

2. **API & Dynamic Routes:**
   - **Match:** `convertxai.com/api/*`
   - **Cache Level:** Bypass Cache
   - **Security:** Strict WAF with Rate Limiting (120 req/min)

3. **Origin Shielding & Compression:**
   - Enable **Brotli** compression (level 5).
   - Enable **HTTP/3 (QUIC)** and **0-RTT connection resumption**.
   - Enable **Early Hints (103)** for font and CSS preloading.

---

## 4. AWS CloudFront Configuration

### Cache Behaviors:
- **Default Cache Behavior (`/*`):**
  - Origin: Nginx ingress
  - Viewer Protocol Policy: Redirect HTTP to HTTPS
  - Allowed HTTP Methods: `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
  - Cache Policy: `Managed-CachingDisabled` (forward all headers & query strings)

- **Static Asset Behavior (`/assets/*`):**
  - Cache Policy: `Managed-CachingOptimized`
  - Compression: Gzip & Brotli enabled
  - Origin Shield: Enabled (us-east-1 or primary region)

---

## 5. Deployment Cache Purge Trigger
During CI/CD deployment, GitHub Actions executes automated cache invalidation:
```bash
# Cloudflare Invalidation
curl -X POST "https://api.cloudflare.com/client/v4/zones/${CF_ZONE_ID}/purge_cache" \
  -H "Authorization: Bearer ${CF_API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"prefixes": ["assets/", "index.html"]}'
```
