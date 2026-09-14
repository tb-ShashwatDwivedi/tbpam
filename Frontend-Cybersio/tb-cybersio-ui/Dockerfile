FROM nginx:latest

LABEL maintainer="TechBridge"
LABEL application="tb-cybersio-ui"

# Set IST timezone
ENV TZ=Asia/Kolkata \
    APP_NAME=tb-cybersio-ui \
    APP_PORT=9004 \
    WEB_ROOT=/var/www/tb-cybersio-ui 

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
        /var/www/tb-cybersio-ui \
        /run/nginx \
        /var/log/nginx

WORKDIR /app

# Copy frontend build
COPY dist/ ./dist/

# Copy startup script
COPY tb-cybersio-ui.sh /usr/local/bin/tb-cybersio-ui.sh

RUN chmod +x /usr/local/bin/tb-cybersio-ui.sh

# If certificates are part of the image (optional)
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem

EXPOSE 9004

ENTRYPOINT ["/usr/local/bin/tb-cybersio-ui.sh"]
