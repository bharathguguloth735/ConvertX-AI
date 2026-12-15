# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:26-alpine AS builder

WORKDIR /app

# Install dependencies first (leverage Docker layer cache)
COPY package.json package-lock.json ./
RUN npm ci --prefer-offline

# Copy source and build production bundle
COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# ── Stage 2: Production Nginx server ─────────────────────────────────────────
FROM nginx:1.27-alpine AS production

# Remove default Nginx site config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our SPA-routing Nginx config template and startup entrypoint
COPY nginx.conf /etc/nginx/conf.d/app.conf.template
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN sed -i 's/\r$//' /docker-entrypoint.sh && chmod +x /docker-entrypoint.sh

# Copy built static assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --retries=3 --start-period=15s \
    CMD sh -c 'wget -qO- http://127.0.0.1:${PORT:-80}/ || exit 1'

CMD ["/docker-entrypoint.sh"]
