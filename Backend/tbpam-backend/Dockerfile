FROM tb-pam-base:latest

# Set working directory
WORKDIR /app

# Copy the dist directory containing bundle files
COPY dist/ ./dist/
COPY data/ ./data/
# COPY certificate.pem /opt/certificate.pem
# COPY key.pem /opt/key.pem
# Expose the port
EXPOSE 4002

# Run the application from dist directory
CMD ["bash", "-c", "pm2 start --name=tbpam-dist \"node dist/bundle.js\" && tail -f /dev/null"]
