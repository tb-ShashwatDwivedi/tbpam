FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="root-container"

# Set IST timezone
ENV TZ=Asia/Kolkata \
    APP_NAME=root-container \
    APP_PORT=9001 \
    WEB_ROOT=/var/www/root-container 
    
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
        /var/www/root-container \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY root-container.sh /usr/local/bin/root-container.sh

RUN chmod +x /usr/local/bin/root-container.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 9001

ENTRYPOINT ["/usr/local/bin/root-container.sh"]
