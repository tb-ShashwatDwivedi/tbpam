FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="root-config"

# Set IST timezone
ENV TZ=Asia/Kolkata \
    APP_NAME=root-config \
    APP_PORT=9000 \
    WEB_ROOT=/var/www/root-config 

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
        /var/www/root-config \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY root-config.sh /usr/local/bin/root-config.sh

RUN chmod +x /usr/local/bin/root-config.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 9000

ENTRYPOINT ["/usr/local/bin/root-config.sh"]
