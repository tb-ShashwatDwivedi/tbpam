FROM tb-pam-base:latest

WORKDIR /app

# Copy dist files to /app
COPY dist/ ./dist/
COPY shared-lib.sh ./shared-lib.sh
RUN chmod +x ./shared-lib.sh
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem



# Expose port
EXPOSE 8075

# Run bundle.js with PM2
CMD ["bash", "./shared-lib.sh"]
