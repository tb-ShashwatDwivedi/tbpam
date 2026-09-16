#!/bin/bash

echo "📊 RBAC Authorization Service Status"
echo "=================================="

# Check if service is running
if [ -f .service.pid ]; then
    PID=$(cat .service.pid)
    if ps -p $PID > /dev/null; then
        echo "✅ Service is running (PID: $PID)"
        
        # Check health
        if curl -f http://localhost:3002/health > /dev/null 2>&1; then
            echo "✅ Service is healthy"
        else
            echo "❌ Service is not responding to health checks"
        fi
    else
        echo "❌ Service is not running (stale PID file)"
        rm -f .service.pid
    fi
else
    echo "❌ Service is not running"
fi

# Show process info
echo ""
echo "Node.js processes:"
ps aux | grep node | grep -v grep | head -5