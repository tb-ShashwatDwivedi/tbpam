# CyberSIO API Gateway

Node.js / Express API gateway for the CyberSIO microservices platform. It terminates client traffic, handles authentication (local, LDAP/AD, TB IAM SSO, MFA), enforces licensing and JWT/RBAC checks, audits requests, and proxies product APIs to backend services.

## Features

- JWT authentication with session validation
- Local login, multi-AD/LDAP login & sync, TB IAM SSO, TOTP MFA
- Product and platform license enforcement
- Proxied routes to TBSIEM, TBIAM, TBPAM, TBSOAR, TBUEBA, TBVA, Syslog, NAC, Patch, Connector, Chatbot, Automation, Log Forwarding, RBAC, and AI-SOC
- Rate limiting, Helmet security headers, CORS
- Circuit breaker and service health monitoring
- Structured logging (Winston)
- Swagger docs at `/api/docs`
- Optional HTTPS
- Docker / docker-compose ready

## Requirements

- Node.js >= 18
- PostgreSQL (users, sessions, licenses, IAM realm settings, audit)
- Downstream CyberSIO product services reachable via configured `*_SERVICE_URL` values

## Quick Start

### Local development

```bash
cd Backend/dist-api-gateway
npm install
cp .env.example .env
# Fill PostgreSQL, JWT, service URLs, and optional LDAP/MFA settings

npm run dev    # nodemon
# or
npm start      # node src/index.js
```

Default listen port is `PORT` from env (docker-compose uses **9007**; code fallback is **8080**).

### Docker Compose

```bash
docker-compose up -d
curl http://localhost:9007/health
docker-compose logs -f dist-api-gateway
```

### Production webpack bundle

```bash
npm run build
```

## Architecture

```text
Clients (UI / API)
        │
        ▼
┌───────────────────────┐
│  CyberSIO API Gateway │  auth, LDAP, MFA, license, audit, proxy
└───────────┬───────────┘
            │
    ┌───────┼───────┬──────────┬─────────┐
    ▼       ▼       ▼          ▼         ▼
  TBSIEM  TBIAM   TBPAM     TBSOAR    AI-SOC
  Syslog  TBUEBA  TBVA      RBAC      …
```

Body parsers are applied only to local gateway routes. Proxied POSTs keep the raw stream so `http-proxy-middleware` can forward them correctly.

## Local (gateway-owned) routes

| Prefix | Purpose |
|--------|---------|
| `/api/auth` | Login, logout, refresh, users/roles, current user, LDAP provider list, TB IAM SSO, MFA |
| `/api/v1/ldap` | LDAP test connection, sync users/groups (JWT required) |
| `/api/v1/iam-realm-settings` | IAM realm settings |
| `/api/v1/sso/tbiam/realms` | SSO realm list (registered before TBVA proxy) |
| `/api/v1/sso/tbiam/logout-url` | SSO logout URL |
| `/api/auditlogs`, `/api/auditlog` | Audit log APIs |
| `/api/assets` | Asset APIs |
| `/api/v1/license` | Platform / product licensing |
| `/api/profile` | User profile |
| `/third-party` | Third-party integrations |
| `/health` | Lightweight health |
| `/api/docs` | Swagger UI / JSON |

### Auth highlights

```bash
# Local login
POST /api/auth/login
{ "email": "...", "password": "..." }

# LDAP / AD login (multi-provider)
GET  /api/auth/ldap-providers
POST /api/auth/login
{ "useLdap": true, "ldapProviderId": "india-ad", "username": "jdoe", "password": "..." }

# MFA under /api/auth/mfa/*
```

LDAP commissioning details: [docs/LDAP-INSTALLATION-COMMISSIONING.md](docs/LDAP-INSTALLATION-COMMISSIONING.md).  
LDAP env templates: `.env.example`.

## Proxied product routes

| Gateway path | Env var | Notes |
|--------------|---------|--------|
| `/tbsiem` | `TBSIEM_SERVICE_URL` | Auth + audit; product license |
| `/v1/tbiam` | `TBIAM_SERVICE_URL` | Auth; product license |
| `/v1/tbpam` | `TBPAM_SERVICE_URL` | Forwards `pam_token`; product license |
| `/tbsoar` | `TBSOAR_SERVICE_URL` | Product license |
| `/tbueba` | `TBUEBA_SERVICE_URL` | Product license |
| `/syslog` | `SYSLOG_SERVICE_URL` | Auth + audit; product license |
| `/api/v1` | `TBVA_SERVICE_URL` | TBVA (SSO realm routes registered first) |
| `/v1/tbnac` | `TBNAC_SERVICE_URL` | Product license |
| `/v1/tbpatch` | `TBPATCH_SERVICE_URL` | Product license |
| `/connect/api/v1` | `TBCONNECTOR_SERVICE_URL` | Audit |
| `/ai-soc` | `AISOC_SERVICE_URL` | Proxies to AI-SOC (`/ai-soc/*`); audit |
| `/api/logforwarder` | `LOG_FORWARDING_SERVICE_URL` | Audit |
| `/api/v1/rbac` | `RBAC_SERVICE_URL` | Auth + audit |
| `/auto` | `TBA_SERVICE_URL` | Automation (no product license check) |
| `/mcp` | `TBCHATBOT_SERVICE_URL` | Chatbot / Astra AI |

Gateway management (via main router):

- `GET /health` — detailed health with downstream service stats  
- `POST /cache/clear` — clear service health cache  
- `GET /circuit-breakers` — circuit breaker status  

## Configuration

Set variables in `.env`. Important groups:

### Server & security

| Variable | Description |
|----------|-------------|
| `PORT` | Listen port |
| `NODE_ENV` | `development` / `production` |
| `GATEWAY_NAME` / `GATEWAY_VERSION` | Identity in health responses |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | Access token signing |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX_REQUESTS` | Rate limit |
| `HTTPS_CERT` / `HTTPS_KEY` | Optional TLS |
| `LOG_LEVEL` / `LOG_FILE` | Winston logging |

### PostgreSQL

`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`

### Downstream services

`RBAC_SERVICE_URL`, `TBSIEM_SERVICE_URL`, `TBIAM_SERVICE_URL`, `TBPAM_SERVICE_URL`, `TBSOAR_SERVICE_URL`, `TBUEBA_SERVICE_URL`, `SYSLOG_SERVICE_URL`, `TBVA_SERVICE_URL`, `TBNAC_SERVICE_URL`, `TBPATCH_SERVICE_URL`, `TBCONNECTOR_SERVICE_URL`, `AISOC_SERVICE_URL`, `LOG_FORWARDING_SERVICE_URL`, `TBA_SERVICE_URL`, `TBCHATBOT_SERVICE_URL`

### Licensing

`LICENSE_HMAC_SECRET`, product IDs such as `TBSIEM_PRODUCT_ID`, `TBIAM_PRODUCT_ID`, `TBPAM_PRODUCT_ID`, `ASTRA_AI_PRODUCT_ID`, etc.

### LDAP / MFA

See `.env.example` for `LDAP_CONFIGS` (multi-AD JSON), legacy `LDAP_*` vars, and MFA (`MFA_CHALLENGE_JWT_SECRET`, `MFA_TOTP_ISSUER`, …).

### Circuit breaker & discovery

`CIRCUIT_BREAKER_THRESHOLD`, `CIRCUIT_BREAKER_TIMEOUT`, `CIRCUIT_BREAKER_RESET_TIMEOUT`, `HEALTH_CHECK_INTERVAL`, `CACHE_TTL`

Service defaults and health endpoints live in `src/config/config.js`.

## Authentication flow

1. Client authenticates via `/api/auth/login` (local or LDAP) or TB IAM SSO.
2. Gateway returns JWT (and MFA challenge when required).
3. Subsequent requests send `Authorization: Bearer <token>`.
4. Protected proxies validate the token (and often license) before forwarding.

## Project layout

```text
dist-api-gateway/
├── src/
│   ├── index.js              # App bootstrap
│   ├── config/               # Env + service config
│   ├── routes/               # Auth, LDAP, license, proxies registry
│   ├── middleware/           # JWT, license, audit, proxy helpers
│   ├── services/             # Auth, LDAP, IAM, licensing integrations
│   ├── controllers/
│   ├── modules/              # MFA, IAM realm settings, …
│   ├── ldap/
│   ├── database/
│   └── utils/
├── docs/
│   └── LDAP-INSTALLATION-COMMISSIONING.md
├── migrations/
├── docker-compose.yaml
├── Dockerfile
└── webpack.config.js
```

## Scripts

| Script | Description |
|--------|-------------|
| `npm start` | Production entry (`src/index.js`) |
| `npm run dev` | Nodemon |
| `npm test` | Legacy test util |
| `npm run test:jest` | Jest |
| `npm run lint` | ESLint on `src/` |
| `npm run build` | Webpack bundle |
| `npm run ldap:diagnose` | LDAP connectivity diagnostic |

## Logging & troubleshooting

```bash
tail -f logs/combined.log
tail -f logs/error.log
docker-compose logs -f dist-api-gateway
```

Common issues:

1. **Upstream unavailable** — check `*_SERVICE_URL` and `/health` service stats  
2. **Auth failures** — verify `JWT_SECRET` and token expiry  
3. **LDAP login fails** — validate `LDAP_CONFIGS` / bind credentials; run `npm run ldap:diagnose`  
4. **Proxied POST hangs** — ensure the path is not accidentally covered by a global JSON parser (local routes only)  
5. **Rate limited** — adjust `RATE_LIMIT_*`  

## License

ISC
