# syntax=docker/dockerfile:1.7
# Multi-stage build for tb-pam-ui.
# Builder: Node 24.5.0 + webpack. Runtime: nginx (preserved from original).

FROM node:24.5.0-bookworm-slim AS builder
WORKDIR /app

COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    npm ci --legacy-peer-deps --no-audit --no-fund

COPY . .
RUN NODE_OPTIONS="--max-old-space-size=1536" npm run build:webpack

# --- Runtime image (nginx, unchanged from original) ---
FROM nginx:latest
LABEL maintainer="TechBridge"
LABEL application="tb-pam-ui"

ENV APP_NAME=tb-pam-ui \
    APP_PORT=4001 \
    WEB_ROOT=/var/www/tb-pam-ui

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        rsync \
        bash \
        curl && \
    rm -rf /var/lib/apt/lists/*

RUN mkdir -p \
        /etc/nginx/sites-available \
        /etc/nginx/sites-enabled \
        /var/www/tb-pam-ui \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

COPY --from=builder /app/dist ./dist/
COPY tb-pam-ui.sh /usr/local/bin/tb-pam-ui.sh
RUN chmod +x /usr/local/bin/tb-pam-ui.sh

EXPOSE 4001
ENTRYPOINT ["/usr/local/bin/tb-pam-ui.sh"]
