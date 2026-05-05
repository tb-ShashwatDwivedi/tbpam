#!/bin/bash

# Exit on error
set -euo pipefail

# -------------------------------
# 1. Variables
# -------------------------------
APP_NAME="tb-pam-ui"
APP_PORT=8083
read -p "Enter the IP of the server: " APP_HOST

BUILD_DIR="$(pwd)/dist"
WEB_ROOT="/var/www/${APP_NAME}"

CERT_PATH="/opt/certificate.pem"
KEY_PATH="/opt/key.pem"

NGINX_SITE="/etc/nginx/sites-available/${APP_NAME}"
NGINX_LINK="/etc/nginx/sites-enabled/${APP_NAME}"

# -------------------------------
# 2. Validation
# -------------------------------
if [ ! -d "$BUILD_DIR" ]; then
  echo "❌ dist folder not found at $BUILD_DIR. Run build before deploying."
  exit 1
fi

if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
  echo "❌ TLS cert or key missing:"
  echo "   - cert: $CERT_PATH"
  echo "   - key : $KEY_PATH"
  exit 1
fi

# -------------------------------
# 3. Write Nginx config
# -------------------------------
echo "📝 Writing Nginx site config -> $NGINX_SITE"
sudo bash -c "cat > $NGINX_SITE" <<EOF
server {
    listen ${APP_PORT} ssl;
    server_name ${APP_HOST};

    ssl_certificate     ${CERT_PATH};
    ssl_certificate_key ${KEY_PATH};

    root ${WEB_ROOT};
    index index.html;

    # Allow large assets
    client_max_body_size 50m;

    # CORS
    add_header 'Access-Control-Allow-Origin' '*' always;
    add_header 'Access-Control-Allow-Methods' 'GET, POST, PUT, DELETE, PATCH, OPTIONS' always;
    add_header 'Access-Control-Allow-Headers' 'X-Requested-With, Content-Type, Authorization' always;

    # CSP (relax as needed)
    add_header Content-Security-Policy "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:;" always;

    # SPA fallback
    location / {
        try_files \$uri /index.html;
    }

    # Correct MIME type for ESM
    types {
        text/javascript mjs;
    }

    # Cache static assets (do not rewrite to index.html here!)
    location ~* \.(?:js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
        expires 7d;
        access_log off;
        try_files \$uri =404;
    }

    # Health check
    location = /healthz {
        add_header Content-Type text/plain;
        return 200 'ok';
    }
}
EOF

# -------------------------------
# 4. Enable site + sync files
# -------------------------------
echo "🔗 Enabling Nginx site ${APP_NAME}"
sudo ln -sf "$NGINX_SITE" "$NGINX_LINK"

echo "🧹 Disabling default site (if any)"
sudo rm -f /etc/nginx/sites-enabled/default || true

echo "📁 Preparing web root: $WEB_ROOT"
sudo mkdir -p "$WEB_ROOT"

echo "📦 Syncing build -> $WEB_ROOT"
sudo rsync -a --delete "$BUILD_DIR/" "$WEB_ROOT/"

echo "🔐 Fixing ownership/permissions"
sudo chown -R www-data:www-data "$WEB_ROOT"
sudo find "$WEB_ROOT" -type d -exec chmod 755 {} +
sudo find "$WEB_ROOT" -type f -exec chmod 644 {} +

# -------------------------------
# 5. Reload nginx
# -------------------------------
echo "🔎 Testing nginx config"
sudo nginx -t

echo "🚀 Reloading Nginx"
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "✅ Deployment complete: https://${AP
