FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="tb-rbac"

# Set IST timezone
ENV TZ=Asia/Kolkata \
    APP_NAME=tb-rbac \
    APP_PORT=9003 \
    WEB_ROOT=/var/www/tb-rbac 

# Install required packages and configure timezone
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        rsync \
        bash \
        curl \
        tzdata && \
    ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && \
    echo $TZ > /etc/timezone && \
    rm -rf /var/lib/apt/lists/*

# Create required directories
RUN mkdir -p \
        /etc/nginx/sites-available \
        /etc/nginx/sites-enabled \
        /var/www/tb-rbac \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY tb-rbac.sh /usr/local/bin/tb-rbac.sh

RUN chmod +x /usr/local/bin/tb-rbac.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 9003

ENTRYPOINT ["/usr/local/bin/tb-rbac.sh"]
