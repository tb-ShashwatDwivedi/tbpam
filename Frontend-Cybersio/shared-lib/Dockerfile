FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="shared-lib"

# Set IST timezone
ENV TZ=Asia/Kolkata \
    APP_NAME=shared-lib \
    APP_PORT=9002 \
    WEB_ROOT=/var/www/shared-lib 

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
        /var/www/shared-lib \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY shared-lib.sh /usr/local/bin/shared-lib.sh

RUN chmod +x /usr/local/bin/shared-lib.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 9002

ENTRYPOINT ["/usr/local/bin/shared-lib.sh"]
