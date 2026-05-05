FROM tb-pam-base:latest

WORKDIR /app

# Install nginx and curl for health checks
# RUN apt-get update && apt-get install -y nginx curl sudo rsync && \
#     rm -rf /var/lib/apt/lists/*

# Copy dist files to /app
COPY dist/ ./dist/
COPY root-container.sh ./root-container.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
RUN chmod +x ./root-container.sh


# Expose port
EXPOSE 8081

# Start nginx with dynamic configuration
CMD ["bash", "./root-container.sh"]
