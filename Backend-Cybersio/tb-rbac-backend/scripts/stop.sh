#!/bin/bash

echo "🛑 Stopping RBAC Authorization Service..."

if [ -f .service.pid ]; then
    PID=$(cat .service.pid)
    if ps -p $PID > /dev/null; then
        kill $PID
        echo "✅ Service stopped (PID: $PID)"
        rm -f .service.pid
    else
        echo "⚠️  Service was not running"
        rm -f .service.pid
    fi
else
    echo "⚠️  No PID file found. Trying to find process..."
    PIDS=$(lsof -Pi :3002 -sTCP:LISTEN -t)
    if [ -n "$PIDS" ]; then
        kill $PIDS
        echo "✅ Service stopped"
    else
        echo "ℹ️  No service running on port 3002"
    fi
fi