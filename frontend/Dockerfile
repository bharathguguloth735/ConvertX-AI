# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first (leverage Docker layer cache)
COPY package.json package-lock.json ./
RUN npm ci --prefer-offline

# Copy source and build production bundle
COPY . .
RUN npm run build

# ── Stage 2: Production Nginx server ─────────────────────────────────────────
FROM nginx:1.27-alpine AS production

# Remove default Nginx site config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our SPA-routing Nginx config
COPY nginx.conf /etc/nginx/conf.d/app.conf

# Copy built static assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --retries=3 --start-period=15s \
    CMD wget -qO- http://localhost:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
