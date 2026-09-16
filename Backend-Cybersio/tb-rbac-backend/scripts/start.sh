#!/bin/bash

# RBAC Authorization Service Startup Script (Native Node.js)

echo "🚀 Starting RBAC Authorization Service..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js 18+ first.${NC}"
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | sed 's/v//')
REQUIRED_VERSION="18.0.0"
if ! node -e "process.exit(process.version.slice(1).split('.').map(Number).reduce((a,v,i)=>a+v*Math.pow(1000,2-i),0) >= '${REQUIRED_VERSION}'.split('.').map(Number).reduce((a,v,i)=>a+v*Math.pow(1000,2-i),0) ? 0 : 1)"; then
    echo -e "${RED}❌ Node.js version ${NODE_VERSION} is too old. Please install Node.js 18+ first.${NC}"
    exit 1
fi

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm is not installed. Please install npm first.${NC}"
    exit 1
fi

# Check if PostgreSQL client is available
if ! command -v psql &> /dev/null; then
    echo -e "${YELLOW}⚠️  PostgreSQL client (psql) not found. Database connectivity check will be skipped.${NC}"
    SKIP_DB_CHECK=true
fi

echo -e "${GREEN}✅ Node.js ${NODE_VERSION} found${NC}"

# Navigate to project directory
cd "$(dirname "$0")/.." || exit 1

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo -e "${BLUE}📦 Installing dependencies...${NC}"
    npm install
    if [ $? -ne 0 ]; then
        echo -e "${RED}❌ Failed to install dependencies${NC}"
        exit 1
    fi
fi

# Create environment file if it doesn't exist
if [ ! -f config.env ]; then
    echo -e "${BLUE}📝 Creating environment configuration...${NC}"
    cat > config.env << EOL
# Server Configuration
PORT=3002
NODE_ENV=development

# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=rbac_service
DB_USER=postgres
DB_PASSWORD=password
DB_DIALECT=postgres

# JWT Configuration (for token verification)
JWT_SECRET=your-jwt-secret-key-change-this-in-production
JWT_ALGORITHM=HS256

# Main Backend Service
MAIN_BACKEND_URL=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=info
LOG_FILE=logs/auth-service.log

# Cache Configuration
CACHE_TTL=300
POLICY_CACHE_SIZE=1000

# CORS Origins
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002
EOL
    echo -e "${GREEN}✅ Environment file created at config.env${NC}"
    echo -e "${YELLOW}⚠️  Please review and update the configuration before production use${NC}"
fi

# Load environment variables
set -a
source config.env
set +a

# Create logs directory if it doesn't exist
mkdir -p logs

# Check PostgreSQL connection (if psql is available)
if [ "$SKIP_DB_CHECK" != "true" ]; then
    echo -e "${BLUE}🐘 Checking PostgreSQL connection...${NC}"
    if PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d postgres -c "SELECT 1;" > /dev/null 2>&1; then
        echo -e "${GREEN}✅ PostgreSQL connection successful${NC}"
        
        # Check if database exists
        if PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -lqt | cut -d \| -f 1 | grep -qw $DB_NAME; then
            echo -e "${GREEN}✅ Database '$DB_NAME' exists${NC}"
        else
            echo -e "${YELLOW}⚠️  Database '$DB_NAME' does not exist. Creating it...${NC}"
            if PGPASSWORD=$DB_PASSWORD createdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME; then
                echo -e "${GREEN}✅ Database '$DB_NAME' created successfully${NC}"
            else
                echo -e "${RED}❌ Failed to create database '$DB_NAME'${NC}"
                echo -e "${YELLOW}Please create the database manually:${NC}"
                echo -e "${YELLOW}createdb -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME${NC}"
                exit 1
            fi
        fi
    else
        echo -e "${RED}❌ Cannot connect to PostgreSQL${NC}"
        echo -e "${YELLOW}Please ensure PostgreSQL is running and credentials are correct:${NC}"
        echo -e "${YELLOW}Host: $DB_HOST:$DB_PORT${NC}"
        echo -e "${YELLOW}Database: $DB_NAME${NC}"
        echo -e "${YELLOW}User: $DB_USER${NC}"
        exit 1
    fi
fi

# Run database migration
echo -e "${BLUE}🔄 Running database migration...${NC}"
npm run migrate
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Database migration failed${NC}"
    exit 1
fi

# Add option for background or foreground mode
BACKGROUND_MODE=false
SHOW_LOGS=true

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -b|--background)
            BACKGROUND_MODE=true
            SHOW_LOGS=false
            shift
            ;;
        -f|--foreground)
            BACKGROUND_MODE=false
            SHOW_LOGS=true
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  -b, --background    Start service in background"
            echo "  -f, --foreground    Start service in foreground with real-time logs (default)"
            echo "  -h, --help         Show this help message"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            echo "Use -h or --help for usage information"
            exit 1
            ;;
    esac
done

# Start the service
echo -e "${BLUE}🚀 Starting RBAC Authorization Service...${NC}"

if [ "$BACKGROUND_MODE" = true ]; then
    # Background mode - original behavior
    echo -e "${BLUE}Starting in background mode...${NC}"
    
    # Start in background and capture PID
    npm start &
    SERVICE_PID=$!
    
    # Store PID for later use
    echo $SERVICE_PID > .service.pid
    
    # Wait for service to be ready
    echo -e "${BLUE}⏳ Waiting for service to be ready...${NC}"
    sleep 5
    
    # Check health
    echo -e "${BLUE}🏥 Checking service health...${NC}"
    for i in {1..30}; do
        if curl -f http://localhost:$PORT/health > /dev/null 2>&1; then
            echo -e "${GREEN}✅ RBAC Authorization Service is healthy!${NC}"
            HEALTH_CHECK_PASSED=true
            break
        fi
        echo -e "${YELLOW}⏳ Waiting for service to be ready... ($i/30)${NC}"
        sleep 2
    done
    
    if [ "$HEALTH_CHECK_PASSED" != "true" ]; then
        echo -e "${RED}❌ Service health check failed. Checking logs...${NC}"
        if [ -f logs/auth-service.log ]; then
            echo -e "${YELLOW}Recent log entries:${NC}"
            tail -10 logs/auth-service.log
        fi
        echo -e "${RED}Stopping failed service...${NC}"
        kill $SERVICE_PID 2>/dev/null
        rm -f .service.pid
        exit 1
    fi
    
    echo ""
    echo -e "${GREEN}🎉 RBAC Authorization Service started successfully!${NC}"
    echo ""
    echo -e "${BLUE}📋 Service Information:${NC}"
    echo -e "   • Service URL: ${GREEN}http://localhost:$PORT${NC}"
    echo -e "   • Health Check: ${GREEN}http://localhost:$PORT/health${NC}"
    echo -e "   • API Documentation: ${GREEN}http://localhost:$PORT/api/docs${NC}"
    echo -e "   • Database: ${GREEN}PostgreSQL on $DB_HOST:$DB_PORT${NC}"
    echo -e "   • Process ID: ${GREEN}$SERVICE_PID${NC}"
    echo ""
    echo -e "${BLUE}📊 Quick Commands:${NC}"
    echo -e "   • Check status: ${YELLOW}ps aux | grep $SERVICE_PID${NC}"
    echo -e "   • View logs: ${YELLOW}tail -f logs/auth-service.log${NC}"
    echo -e "   • Stop service: ${YELLOW}./scripts/stop.sh${NC}"
    echo -e "   • Restart service: ${YELLOW}./scripts/restart.sh${NC}"
    echo ""
    echo -e "${BLUE}🧪 Test the service:${NC}"
    echo -e "   ${YELLOW}curl http://localhost:$PORT/health${NC}"
    echo -e "   ${YELLOW}curl http://localhost:$PORT/api/v1/rbac/roles${NC}"
    echo ""
    echo -e "${GREEN}Service is running in background. Use 'ps aux | grep node' to see the process.${NC}"

else
    # Foreground mode with real-time logs
    echo ""
    echo -e "${GREEN}🎉 Starting RBAC Authorization Service with real-time logs...${NC}"
    echo ""
    echo -e "${BLUE}📋 Service Information:${NC}"
    echo -e "   • Service URL: ${GREEN}http://localhost:$PORT${NC}"
    echo -e "   • Health Check: ${GREEN}http://localhost:$PORT/health${NC}"
    echo -e "   • API Documentation: ${GREEN}http://localhost:$PORT/api/docs${NC}"
    echo -e "   • Database: ${GREEN}PostgreSQL on $DB_HOST:$DB_PORT${NC}"
    echo ""
    echo -e "${BLUE}🧪 Test the service (in another terminal):${NC}"
    echo -e "   ${YELLOW}curl http://localhost:$PORT/health${NC}"
    echo -e "   ${YELLOW}curl http://localhost:$PORT/api/v1/rbac/roles${NC}"
    echo ""
    echo -e "${YELLOW}💡 Press Ctrl+C to stop the service${NC}"
    echo ""
    echo -e "${BLUE}📊 Real-time logs:${NC}"
    echo -e "${BLUE}==================${NC}"
    echo ""
    
    # Setup signal handlers for graceful shutdown
    trap 'echo -e "\n${YELLOW}🛑 Received interrupt signal. Shutting down gracefully...${NC}"; exit 0' INT TERM
    
    # Start the service in foreground with real-time logs
    npm start
fi
