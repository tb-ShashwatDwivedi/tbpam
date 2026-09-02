FROM ubuntu:22.04

# Install SoftHSM and dependencies
RUN apt-get update && apt-get install -y \
    softhsm2 \
    opensc \
    gnutls-bin \
    jq \
    curl \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Create SoftHSM directories
RUN mkdir -p /var/lib/softhsm/tokens \
    && mkdir -p /etc/softhsm \
    && chmod 755 /var/lib/softhsm/tokens

# Create default config
RUN echo "directories.tokendir = /var/lib/softhsm/tokens/" > /etc/softhsm/softhsm2.conf && \
    echo "objectstore.backend = file" >> /etc/softhsm/softhsm2.conf && \
    echo "log.level = INFO" >> /etc/softhsm/softhsm2.conf

# Expose port (for future use if needed)
EXPOSE 2345

# Keep container running
CMD ["tail", "-f", "/dev/null"]
