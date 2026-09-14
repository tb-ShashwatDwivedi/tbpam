#!/bin/bash

echo "🔄 Restarting RBAC Authorization Service..."

# Stop the service
./scripts/stop.sh

# Wait a moment
sleep 2

# Start the service
./scripts/start.sh