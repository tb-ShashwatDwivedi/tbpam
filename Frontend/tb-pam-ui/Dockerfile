FROM tb-pam-base:latest

WORKDIR /app

# Install nginx and curl for health checks
# RUN apt-get update && apt-get install -y nginx curl sudo rsync && \
#     rm -rf /var/lib/apt/lists/*

# Copy dist files to /app
COPY dist/ ./dist/
COPY tb-pam-ui.sh ./tb-pam-ui.sh
RUN chmod +x ./tb-pam-ui.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
# Expose port
EXPOSE 8084



# Start nginx with dynamic configuration
CMD ["./tb-pam-ui.sh"]
