#!/bin/bash

# Exit on error
set -e

APP_NAME="root-container"
APP_PORT=8081
read -p "Enter the IP of the server " APP_HOST
# Deploy to a web-accessible location for nginx (avoid /root permissions issues)
BUILD_DIR="$(pwd)/dist"
WEB_ROOT="/var/www/${APP_NAME}"

# TLS certificate locations
CERT_PATH="/opt/certificate.pem"
KEY_PATH="/opt/key.pem"

# Ensure build exists
if [ ! -d "$BUILD_DIR" ]; then
  echo "❌ dist folder not found at $BUILD_DIR. Build the project before running this script."
  exit 1
fi

# Ensure TLS certs exist and are readable
if [ ! -f "$CERT_PATH" ] || [ ! -f "$KEY_PATH" ]; then
  echo "❌ TLS certificate files not found. Expected:"
  echo "   - cert: $CERT_PATH"
  echo "   - key : $KEY_PATH"
  echo "   Ensure these files exist and are readable by Nginx, then retry."
  exit 1
fi

NGINX_SITE="/etc/nginx/sites-available/${APP_NAME}"
NGINX_LINK="/etc/nginx/sites-enabled/${APP_NAME}"

echo "📝 Writing Nginx site config to $NGINX_SITE"
sudo bash -c "cat > $NGINX_SITE" <<EOF
server {
    listen ${APP_PORT} ssl;
    server_name ${APP_HOST};

    ssl_certificate     ${CERT_PATH};
    ssl_certificate_key ${KEY_PATH};

    root ${WEB_ROOT};
    index index.html;

    # Load standard MIME types
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    # Fix/add MIME types
    types {
        text/javascript js mjs;
    }

    # Allow large assets
    client_max_body_size 50m;

    # CORS headers (adjust as needed)
    add_header 'Access-Control-Allow-Origin' '*' always;
    add_header 'Access-Control-Allow-Methods' 'GET, POST, PUT, DELETE, PATCH, OPTIONS' always;
    add_header 'Access-Control-Allow-Headers' 'X-Requested-With, Content-Type, Authorization' always;

    # Basic CSP (loosen per app needs)
    add_header Content-Security-Policy "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:" always;

    location / {
        try_files \$uri /index.html;
    }

    # Cache static assets (must exist, no SPA fallback!)
    location ~* \.(?:js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
        expires 7d;
        access_log off;
        try_files \$uri =404;
    }

    # Health check
    location = /healthz { return 200 'ok'; add_header Content-Type text/plain; }
}
EOF

echo "🔗 Enabling Nginx site ${APP_NAME}"
sudo ln -sf "$NGINX_SITE" "$NGINX_LINK"

echo "🧹 Disabling default Nginx site if present"
if [ -f /etc/nginx/sites-enabled/default ]; then
  sudo rm -f /etc/nginx/sites-enabled/default
fi

echo "📁 Preparing web root at ${WEB_ROOT}"
sudo mkdir -p "${WEB_ROOT}"
echo "📦 Syncing build artifacts from ${BUILD_DIR} -> ${WEB_ROOT}"
sudo rsync -a --delete "${BUILD_DIR}/" "${WEB_ROOT}/"
echo "🔐 Setting permissions for nginx"
sudo chown -R www-data:www-data "${WEB_ROOT}"
sudo find "${WEB_ROOT}" -type d -exec chmod 755 {} +
sudo find "${WEB_ROOT}" -type f -exec chmod 644 {} +

echo "🔎 Testing Nginx configuration"
sudo nginx -t

echo "🚀 Reloading Nginx to serve ${APP_NAME} at https://${APP_HOST}:${APP_PORT}"
sudo systemctl enable nginx
sudo systemctl restart nginx
