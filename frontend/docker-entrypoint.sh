#!/bin/sh
set -eu

PORT="${PORT:-80}"
CONF_SRC="/etc/nginx/conf.d/app.conf.template"
CONF_DST="/etc/nginx/conf.d/app.conf"

sed "s/listen 80;/listen ${PORT};/g" "$CONF_SRC" > "$CONF_DST"

if [ -n "${BACKEND_URL:-}" ]; then
    CLEAN_BACKEND="${BACKEND_URL%/}"
    PROXY_FILE="/tmp/nginx_backend_proxy.conf"
    cat > "$PROXY_FILE" <<EOF
    location /api/ {
        proxy_pass ${CLEAN_BACKEND};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$proxy_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_ssl_server_name on;
        proxy_buffering off;
        proxy_read_timeout 300s;
        proxy_connect_timeout 10s;
        proxy_send_timeout 300s;
    }

    location /health {
        proxy_pass ${CLEAN_BACKEND};
        proxy_http_version 1.1;
        proxy_set_header Host \$proxy_host;
        proxy_ssl_server_name on;
        access_log off;
    }
EOF
    awk '
        /# __BACKEND_PROXY__/ {
            while ((getline line < "/tmp/nginx_backend_proxy.conf") > 0) print line;
            close("/tmp/nginx_backend_proxy.conf");
            next;
        }
        { print }
    ' "$CONF_DST" > "${CONF_DST}.tmp" && mv "${CONF_DST}.tmp" "$CONF_DST"
    rm -f "$PROXY_FILE"
fi

exec nginx -g "daemon off;"
