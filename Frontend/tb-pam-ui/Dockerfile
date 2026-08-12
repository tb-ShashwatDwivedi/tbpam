FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="tb-pam-ui"

ENV APP_NAME=tb-pam-ui \
    APP_PORT=4001 \
    WEB_ROOT=/var/www/tb-pam-ui 

# Install required packages
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        rsync \
        bash \
        curl && \
    rm -rf /var/lib/apt/lists/*

# Create required directories
RUN mkdir -p \
        /etc/nginx/sites-available \
        /etc/nginx/sites-enabled \
        /var/www/tb-pam-ui \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY tb-pam-ui.sh /usr/local/bin/tb-pam-ui.sh

RUN chmod +x /usr/local/bin/tb-pam-ui.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 4001

ENTRYPOINT ["/usr/local/bin/tb-pam-ui.sh"]
