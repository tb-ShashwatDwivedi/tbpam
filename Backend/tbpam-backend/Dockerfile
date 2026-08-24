# Use official Node.js image with Debian slim variant
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Copy system packages list and install dependencies
COPY system-packages.txt /tmp/
RUN apt-get update && \
    xargs -a /tmp/system-packages.txt apt-get install -y --no-install-recommends && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* /tmp/*

# Copy package files first for better layer caching
COPY package*.json ./

# Install all dependencies (including dev dependencies for build)
RUN npm ci --legacy-peer-deps

# Copy source code
COPY . .

# Production stage
FROM node:20-bookworm-slim AS production

WORKDIR /app

# Copy system packages (optional - if needed at runtime)
COPY system-packages.txt /tmp/
RUN apt-get update && \
    xargs -a /tmp/system-packages.txt apt-get install -y --no-install-recommends && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* /tmp/*

# Copy package files and install only production dependencies
COPY package*.json ./
RUN npm ci --only=production --legacy-peer-deps

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist/
COPY data/ ./data

# Optional: Copy other necessary files (if any)
# COPY --from=builder /app/.env ./.env

RUN mkdir -p /var/log && touch /var/log/tbpam.log && chmod 666 /var/log/tbpam.log

EXPOSE 4002 8000

# Simple CMD with node directly (no PM2 needed in container)
CMD ["node", "dist/bundle.js"]
