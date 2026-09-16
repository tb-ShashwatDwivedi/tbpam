# RBAC/ABAC Authorization Microservice

A dedicated microservice for Role-Based Access Control (RBAC) and Attribute-Based Access Control (ABAC) using Casbin with PostgreSQL.

## Features

- 🔐 **RBAC & ABAC Support**: Complete implementation using Casbin
- 🐘 **Native PostgreSQL**: Direct connection using `pg` library (no ORM)
- ⚡ **High Performance**: Built-in caching and optimized queries
- 📊 **Audit Logging**: Complete audit trail stored in PostgreSQL
- 🏥 **Health Monitoring**: Comprehensive health checks and metrics
- 🔄 **Graceful Fallback**: Continues operation even when main backend is unavailable
- 📋 **Custom Adapter**: Custom Casbin adapter built for PostgreSQL
- 🐳 **Docker Ready**: Complete containerization with docker-compose

## Quick Start

### 1. Using Docker Compose (Recommended)

```bash
# Clone and navigate to the project
cd rbac_common

# Start all services
docker-compose up -d

# Check service health
curl http://localhost:3002/health

# View logs
docker-compose logs -f rbac-service
```

### 2. Local Development

```bash
# Install dependencies
npm install

# Set up environment variables
cp config.env.example config.env
# Edit config.env with your settings

# Start PostgreSQL (if not using Docker)
# Make sure PostgreSQL is running on localhost:5432

# Run database migrations (if needed)
npm run migrate

# Start the service
npm run dev
```

## API Endpoints

### Authorization Checks

- `POST /api/v1/auth/check` - Single authorization check
- `POST /api/v1/auth/check-bulk` - Bulk authorization checks
- `GET /api/v1/auth/permissions/:userId` - Get user permissions

### Role Management

- `GET /api/v1/rbac/roles` - List all roles
- `POST /api/v1/rbac/roles` - Create new role
- `PUT /api/v1/rbac/roles/:role` - Edit role (product, status, description, inheritance)
- `PATCH /api/v1/rbac/roles/:role/activate` - Activate role
- `PATCH /api/v1/rbac/roles/:role/deactivate` - Deactivate role
- `DELETE /api/v1/rbac/roles/:role` - Delete role

### User Role Assignment

- `GET /api/v1/rbac/users/:userId/roles` - Get user roles
- `POST /api/v1/rbac/users/:userId/roles` - Assign role to user
- `DELETE /api/v1/rbac/users/:userId/roles/:role` - Remove role from user

### Permission Management

- `POST /api/v1/rbac/permissions` - Add permission
- `DELETE /api/v1/rbac/permissions` - Remove permission
- `GET /api/v1/rbac/roles/:role/permissions` - Get role permissions

### System

- `GET /health` - Health check
- `GET /api/v1/auth/stats` - System statistics
- `POST /api/v1/auth/cache/clear` - Clear cache
- `GET /api/v1/auth/audit-logs` - Get audit logs

## Usage Examples

### Authorization Check

```bash
curl -X POST http://localhost:3002/api/v1/auth/check \
  -H "Content-Type: application/json" \
  -d '{
    "subject": "user123",
    "object": "/api/v1/users",
    "action": "GET",
    "type": "rbac"
  }'
```

### Assign Role to User

```bash
curl -X POST http://localhost:3002/api/v1/rbac/users/123/roles \
  -H "Content-Type: application/json" \
  -d '{"role": "admin"}'
```

### Get User Permissions

```bash
curl http://localhost:3002/api/v1/auth/permissions/123
```

### Get Audit Logs

```bash
curl "http://localhost:3002/api/v1/auth/audit-logs?limit=10&subject=admin"
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Service port | 3002 |
| `DB_HOST` | PostgreSQL host | localhost |
| `DB_PORT` | PostgreSQL port | 5432 |
| `DB_NAME` | Database name | rbac_service |
| `DB_USER` | Database user | postgres |
| `DB_PASSWORD` | Database password | password |
| `JWT_SECRET` | JWT secret for token verification | - |
| `CACHE_TTL` | Cache TTL in seconds | 300 |
| `LOG_LEVEL` | Logging level | info |

### Default Roles and Permissions

The service comes with predefined roles:

- `super_admin` - Full system access
- `admin` - User and system management
- `patch_deployer` - Patch deployment capabilities
- `approver` - Patch approval workflows
- `download_manager` - Patch download management
- `read_only` - Read access to all resources
- `soc_analyst` - Security analysis and reporting
- `user` - Basic user access

## Integration with Main Backend

### 1. Install Authorization Client

```javascript
// In your main backend
const authorizationService = require('./services/authorization.service');

// Check permission
const authorized = await authorizationService.checkPermission(
  userId, 
  '/api/v1/users', 
  'GET'
);

// Assign role
await authorizationService.assignUserRole(userId, 'admin');
```

### 2. Update Middleware

```javascript
// Enhanced auth middleware
const auth = (...permissions) => {
  // Automatically checks permissions via RBAC service
  // Falls back to legacy role checking if service unavailable
};
```

## Monitoring and Operations

### Health Check

```bash
curl http://localhost:3002/health
```

### System Statistics

```bash
curl http://localhost:3002/api/v1/auth/stats
```

### Clear Cache

```bash
curl -X POST http://localhost:3002/api/v1/auth/cache/clear
```

## Development

### Running Tests

```bash
npm test
```

### Database Migration

```bash
npm run migrate
```

### Native PostgreSQL Implementation

This service uses native PostgreSQL with the `pg` library instead of an ORM:

- **Direct SQL Queries**: Optimized for performance
- **Custom Casbin Adapter**: Built specifically for PostgreSQL
- **Connection Pooling**: Efficient database connection management
- **Audit Logging**: All actions logged directly to PostgreSQL
- **No ORM Overhead**: Faster queries and better control

### Linting

```bash
npm run lint
```

## Production Deployment

### 1. Environment Setup

- Set strong JWT secrets
- Configure PostgreSQL with proper credentials
- Set appropriate log levels
- Configure CORS origins

### 2. Security Considerations

- Use HTTPS in production
- Implement rate limiting
- Monitor for suspicious activity
- Regular security updates

### 3. Scaling

- Use Redis for distributed caching
- Implement database read replicas
- Use load balancers for high availability

## Troubleshooting

### Common Issues

1. **Service Unavailable**: Check PostgreSQL connection
2. **Permission Denied**: Verify JWT token and user roles
3. **Slow Response**: Check cache configuration and database indexes

### Logs

```bash
# Docker logs
docker-compose logs -f rbac-service

# Local logs
tail -f logs/auth-service.log
```

## Contributing

1. Fork the repository
2. Create feature branch
3. Add tests for new functionality
4. Submit pull request

## License

This project is licensed under the ISC License.
