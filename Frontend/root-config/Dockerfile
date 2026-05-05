FROM tb-pam-base:latest

WORKDIR /app


# Copy dist files to /app
COPY dist/ ./dist/
COPY root-config.sh ./root-config.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
RUN chmod +x ./root-config.sh
# Expose port
EXPOSE 9000

# Start nginx with dynamic configuration
CMD ["bash", "./root-config.sh"]
