# TB PAM Backend

Backend microservice for **TechBridge Privileged Access Management (TBPAM)**. It sits between the Cybersio API Gateway / PAM UI and the underlying platform — Apache Guacamole, HashiCorp Vault, PostgreSQL, and remote PAM core hosts — and exposes REST APIs for session management, audit logging, vault operations, command monitoring, access workflows, and security analytics.

**Base path:** `/v1/tbpam`  
**Default port:** `9000` (see `PORT` in `.env`)

---

## Table of Contents

- [Architecture](#architecture)
- [Requirements](#requirements)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Project Structure](#project-structure)
- [API Overview](#api-overview)
- [Authentication](#authentication)
- [Scripts](#scripts)
- [Testing](#testing)
- [Docker](#docker)
- [Multitenancy](#multitenancy)
- [Troubleshooting](#troubleshooting)

---

## Architecture

```
PAM UI / API Gateway
        │
        ▼
  TB PAM Backend  ──►  Guacamole Core (sessions, assets, users)
        │              HashiCorp Vault (secrets, rotation, HSM)
        │              PostgreSQL (audit + TBPAM-owned tables)
        ▼
  Remote PAM Core (SSH) — guacamole.properties, syslog, AD/LDAP, command logs
```

On startup the service:

- Boots schedulers for ITSM ticket permissions, scheduled reports, and privileged-session anomaly detection.
- Ensures TBPAM-owned tables exist in the Guacamole PostgreSQL database (`src/config/db.js`).
- Serves OpenAPI docs at `/v1/tbpam/docs`.

---

## Requirements

| Dependency | Version / notes |
|------------|-----------------|
| Node.js | 22.17.0 or higher |
| PostgreSQL | Shared with Guacamole; `PG*` env vars required |
| Guacamole Core | Reachable via `TBPAM_BASE_URL` / `TBPAM_CORE_URLS` |
| Vault (optional) | `TBPAM_VAULT_BASE_URL` when credential vault features are enabled |

---

## Getting Started

From the monorepo:

```bash
cd Backend/tbpam-backend
npm install
cp .env.example .env
# Edit .env with your host, DB, Guacamole, and Vault settings
npm start
```

Verify the service:

```bash
curl http://localhost:9000/health
curl http://localhost:9000/v1/tbpam/health
```

Open Swagger UI:

```
http://localhost:9000/v1/tbpam/docs
```

---

## Environment Variables

Copy `.env.example` and configure at minimum:

| Variable | Purpose |
|----------|---------|
| `PORT` | HTTP/HTTPS listen port (default in example: `9000`) |
| `SERVER_TYPE` | `http` or `https` |
| `KEY_PATH` / `CERT_PATH` | TLS cert paths when `SERVER_TYPE=https` |
| `ALLOWED_END_POINTS` | JSON array of allowed CORS origins |
| `ALLOWED_METHODS` | JSON array of allowed HTTP methods |
| `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGPORT` | PostgreSQL connection (comma-separated `PGHOST` supported) |
| `TBPAM_BASE_URL` | Primary Guacamole core base URL |
| `TBPAM_TOKEN_BASE_URL` | Token validation / session API base URL |
| `TBPAM_CORE_URLS` | Optional multi-core deployment URLs (JSON) |
| `TBPAM_VAULT_BASE_URL` | Vault API base URL |
| `VAULT_ENABLED` | Enable vault integration (`true` / `false`) |
| `X_API_KEY` | API key for `/api-logs/*` SIEM export endpoints |
| `INTERNAL_SERVICE_SECRET` | HMAC secret for `/internal/*` gateway calls |
| `MULTITENANCY_ENFORCE` | Tenant isolation flag — keep `false` until migration complete |

Remote core host settings (used for SSH automation — syslog, AD config, command log sync):

| Variable | Purpose |
|----------|---------|
| `TBPAM_CORE_HOST` | PAM core server IP/hostname |
| `TBPAM_CORE_USERNAME` / `TBPAM_CORE_PASSWORD` | SSH credentials |
| `TBPAM_CORE_SSH_PORT` | SSH port (default `22`) |
| `TBPAM_CORE_PROPERTIES_PATH` | Path to `guacamole.properties` on core host |

See `.env.example` for the full list including multitenancy and gateway DB overrides.

---

## Project Structure

```
tbpam-backend/
├── index.js                 # Application entry (Express, CORS, HTTPS, route mount)
├── src/
│   ├── routes/
│   │   ├── index.route.js   # Main /v1/tbpam API routes
│   │   └── internal.route.js # HMAC-protected gateway → TBPAM routes
│   ├── controllers/         # HTTP handlers (controller, analytics, notifications, …)
│   ├── services/            # Business logic (service.js, analytics, ITSM, vault, …)
│   ├── middlewares/         # authenticate, apiKeyAuth, internalAuth
│   ├── helpers/             # Guacamole API helpers, SSH, Ansible playbooks
│   ├── config/              # DB pool, core URL resolution
│   ├── swagger/             # OpenAPI spec and route registration
│   └── constants/           # Backend API paths, scripts, tokens
├── __tests__/               # Jest unit / integration tests
├── scripts/                 # Migrations, multitenancy tooling
└── docs/                    # Multitenancy runbooks, test case exports
```

---

## API Overview

All routes are mounted under `/v1/tbpam`. Grouped by domain:

| Domain | Examples |
|--------|----------|
| **Sessions & dashboard** | `activeConnections`, `historyConnections`, `dashboard-cards`, `pam-kpis` |
| **Users & groups** | `users`, `groups`, permissions, effective permissions |
| **Assets & connections** | `connections`, `connection/vault/:id`, workbench `tree` |
| **Vault** | Secret engines, ACL policies, auth methods, HSM metrics |
| **Audit & monitoring** | `login-logs`, `command-logs`, `sftp-file-logs`, `threat/logs` |
| **Command ACL** | `command-groups`, `acl-policies`, command monitoring export |
| **Access requests** | `asset-requests`, `command-requests` (approval workflows) |
| **Security analytics** | `security/dashboard`, `security/anomalies`, `security/sessions` |
| **Integrations** | `syslog/configure`, `ad-configuration`, `itsm/tickets`, `jira/verify` |
| **Notifications** | Email/SMS setup, rules, event streams |
| **Reports** | Generate, schedule, and export audit reports |
| **Account discovery** | Ansible-based account discovery on target assets |
| **SIEM export (API key)** | `api-logs/login`, `api-logs/admin-events`, `api-logs/session-history`, `api-logs/hsm-events` |

Full request/response schemas: **Swagger UI** at `/v1/tbpam/docs`.

---

## Authentication

| Route type | Auth mechanism |
|------------|----------------|
| Protected routes | `tbpam_token`, `pam_token`, or `Guacamole-Token` header — validated against the Guacamole session API |
| SIEM `/api-logs/*` | `x-api-key` header |
| `/internal/*` | HMAC-signed requests from the API Gateway (`INTERNAL_SERVICE_SECRET`) |
| Public routes | `getAuthToken`, `health`, Swagger docs, account-discovery stream |

Protected routes are registered **after** `authenticate` middleware in `src/routes/index.route.js`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start server with file watch (`node --watch index.js`) |
| `npm run dev` | Start with nodemon (ensure entry point matches your setup) |
| `npm test` | Run Jest test suite |
| `npm run test:watch` | Jest in watch mode |
| `npm run test:coverage` | Jest with coverage report |
| `npm run build` | Webpack production bundle → `dist/` (used by Docker image) |

---

## Testing

Tests use Jest with a global setup/teardown that manages the test database:

```bash
npm test
npm run test:coverage
```

Test files live under `__tests__/`. Coverage excludes `src/config/` and `src/constants/`.

---

## Docker

Production images are built from a pre-bundled `dist/` output:

```dockerfile
# Uses tb-pam-base image, exposes port 4002, runs dist/bundle.js via PM2
```

Build the webpack bundle first, then build the image:

```bash
npm run build
# docker build -t tbpam-backend .
```

---

## Multitenancy

TBPAM includes tenant-aware middleware, Guacamole entity sidecar maps, and an HMAC-signed internal provisioning endpoint (`POST /internal/tenant/provision`) for the API Gateway.

**Default:** multitenancy is **dormant** (`MULTITENANCY_ENFORCE=false`). Reads and writes behave as before until you complete the migration checklist.

| Resource | Location |
|----------|----------|
| Full runbook | [`docs/multitenancy.md`](docs/multitenancy.md) |
| Step-by-step walkthrough | [`docs/multitenancy-walkthrough.md`](docs/multitenancy-walkthrough.md) |
| DB bootstrap migration | [`scripts/migrations/README.md`](scripts/migrations/README.md) |
| Orphan reconciliation | `scripts/reconcile-guac-tenants.js` |

Only set `MULTITENANCY_ENFORCE=true` after completing the flip checklist in the multitenancy docs.

---

## Troubleshooting

**Server won't start**

```bash
node --version   # Must be >= 22.17.0
```

Check that `PGHOST`, `PGUSER`, `PGPASSWORD`, and `PGDATABASE` are set and PostgreSQL is reachable.

**403 / 401 on API calls**

- Ensure a valid `tbpam_token` (or `Guacamole-Token`) header is sent on protected routes.
- Token expiry returns `401` with code `TOKEN_EXPIRED`.

**CORS errors from the UI**

- Add the frontend origin to `ALLOWED_END_POINTS` in `.env`.

**SSH automation failures (syslog, AD, command sync)**

- Verify `TBPAM_CORE_HOST` and SSH credentials can reach the PAM core host.
- Check `TBPAM_CORE_PROPERTIES_PATH` points to the correct `guacamole.properties`.

**Swagger not loading**

- Confirm the server is running and browse to `/v1/tbpam/docs` (not `/docs` at root).

---

## Related Projects

| Project | Path |
|---------|------|
| PAM UI | `Frontend/tb-pam-ui` |
| Monorepo root | `tb-PAM` |

---

## License

ISC — see package metadata in `package.json`.
# TB PAM Backend

Backend microservice for **TechBridge Privileged Access Management (TBPAM)**. It sits between the Cybersio API Gateway / PAM UI and the underlying platform — Apache Guacamole, HashiCorp Vault, PostgreSQL, and remote PAM core hosts — and exposes REST APIs for session management, audit logging, vault operations, command monitoring, access workflows, and security analytics.

**Base path:** `/v1/tbpam`  
**Default port:** `9000` (see `PORT` in `.env`)

---

## Table of Contents

- [Architecture](#architecture)
- [Requirements](#requirements)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Project Structure](#project-structure)
- [API Overview](#api-overview)
- [Authentication](#authentication)
- [Scripts](#scripts)
- [Testing](#testing)
- [Docker](#docker)
- [Multitenancy](#multitenancy)
- [Troubleshooting](#troubleshooting)

---

## Architecture

```
PAM UI / API Gateway
        │
        ▼
  TB PAM Backend  ──►  Guacamole Core (sessions, assets, users)
        │              HashiCorp Vault (secrets, rotation, HSM)
        │              PostgreSQL (audit + TBPAM-owned tables)
        ▼
  Remote PAM Core (SSH) — guacamole.properties, syslog, AD/LDAP, command logs
```

On startup the service:

- Boots schedulers for ITSM ticket permissions, scheduled reports, and privileged-session anomaly detection.
- Ensures TBPAM-owned tables exist in the Guacamole PostgreSQL database (`src/config/db.js`).
- Serves OpenAPI docs at `/v1/tbpam/docs`.

---

## Requirements

| Dependency | Version / notes |
|------------|-----------------|
| Node.js | 22.17.0 or higher |
| PostgreSQL | Shared with Guacamole; `PG*` env vars required |
| Guacamole Core | Reachable via `TBPAM_BASE_URL` / `TBPAM_CORE_URLS` |
| Vault (optional) | `TBPAM_VAULT_BASE_URL` when credential vault features are enabled |

---

## Getting Started

From the monorepo:

```bash
cd Backend/tbpam-backend
npm install
cp .env.example .env
# Edit .env with your host, DB, Guacamole, and Vault settings
npm start
```

Verify the service:

```bash
curl http://localhost:9000/health
curl http://localhost:9000/v1/tbpam/health
```

Open Swagger UI:

```
http://localhost:9000/v1/tbpam/docs
```

---

## Environment Variables

Copy `.env.example` and configure at minimum:

| Variable | Purpose |
|----------|---------|
| `PORT` | HTTP/HTTPS listen port (default in example: `9000`) |
| `SERVER_TYPE` | `http` or `https` |
| `KEY_PATH` / `CERT_PATH` | TLS cert paths when `SERVER_TYPE=https` |
| `ALLOWED_END_POINTS` | JSON array of allowed CORS origins |
| `ALLOWED_METHODS` | JSON array of allowed HTTP methods |
| `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGPORT` | PostgreSQL connection (comma-separated `PGHOST` supported) |
| `TBPAM_BASE_URL` | Primary Guacamole core base URL |
| `TBPAM_TOKEN_BASE_URL` | Token validation / session API base URL |
| `TBPAM_CORE_URLS` | Optional multi-core deployment URLs (JSON) |
| `TBPAM_VAULT_BASE_URL` | Vault API base URL |
| `VAULT_ENABLED` | Enable vault integration (`true` / `false`) |
| `X_API_KEY` | API key for `/api-logs/*` SIEM export endpoints |
| `INTERNAL_SERVICE_SECRET` | HMAC secret for `/internal/*` gateway calls |
| `MULTITENANCY_ENFORCE` | Tenant isolation flag — keep `false` until migration complete |

Remote core host settings (used for SSH automation — syslog, AD config, command log sync):

| Variable | Purpose |
|----------|---------|
| `TBPAM_CORE_HOST` | PAM core server IP/hostname |
| `TBPAM_CORE_USERNAME` / `TBPAM_CORE_PASSWORD` | SSH credentials |
| `TBPAM_CORE_SSH_PORT` | SSH port (default `22`) |
| `TBPAM_CORE_PROPERTIES_PATH` | Path to `guacamole.properties` on core host |

See `.env.example` for the full list including multitenancy and gateway DB overrides.

---

## Project Structure

```
tbpam-backend/
├── index.js                 # Application entry (Express, CORS, HTTPS, route mount)
├── src/
│   ├── routes/
│   │   ├── index.route.js   # Main /v1/tbpam API routes
│   │   └── internal.route.js # HMAC-protected gateway → TBPAM routes
│   ├── controllers/         # HTTP handlers (controller, analytics, notifications, …)
│   ├── services/            # Business logic (service.js, analytics, ITSM, vault, …)
│   ├── middlewares/         # authenticate, apiKeyAuth, internalAuth
│   ├── helpers/             # Guacamole API helpers, SSH, Ansible playbooks
│   ├── config/              # DB pool, core URL resolution
│   ├── swagger/             # OpenAPI spec and route registration
│   └── constants/           # Backend API paths, scripts, tokens
├── __tests__/               # Jest unit / integration tests
├── scripts/                 # Migrations, multitenancy tooling
└── docs/                    # Multitenancy runbooks, test case exports
```

---

## API Overview

All routes are mounted under `/v1/tbpam`. Grouped by domain:

| Domain | Examples |
|--------|----------|
| **Sessions & dashboard** | `activeConnections`, `historyConnections`, `dashboard-cards`, `pam-kpis` |
| **Users & groups** | `users`, `groups`, permissions, effective permissions |
| **Assets & connections** | `connections`, `connection/vault/:id`, workbench `tree` |
| **Vault** | Secret engines, ACL policies, auth methods, HSM metrics |
| **Audit & monitoring** | `login-logs`, `command-logs`, `sftp-file-logs`, `threat/logs` |
| **Command ACL** | `command-groups`, `acl-policies`, command monitoring export |
| **Access requests** | `asset-requests`, `command-requests` (approval workflows) |
| **Security analytics** | `security/dashboard`, `security/anomalies`, `security/sessions` |
| **Integrations** | `syslog/configure`, `ad-configuration`, `itsm/tickets`, `jira/verify` |
| **Notifications** | Email/SMS setup, rules, event streams |
| **Reports** | Generate, schedule, and export audit reports |
| **Account discovery** | Ansible-based account discovery on target assets |
| **SIEM export (API key)** | `api-logs/login`, `api-logs/admin-events`, `api-logs/session-history`, `api-logs/hsm-events` |

Full request/response schemas: **Swagger UI** at `/v1/tbpam/docs`.

---

## Authentication

| Route type | Auth mechanism |
|------------|----------------|
| Protected routes | `tbpam_token`, `pam_token`, or `Guacamole-Token` header — validated against the Guacamole session API |
| SIEM `/api-logs/*` | `x-api-key` header |
| `/internal/*` | HMAC-signed requests from the API Gateway (`INTERNAL_SERVICE_SECRET`) |
| Public routes | `getAuthToken`, `health`, Swagger docs, account-discovery stream |

Protected routes are registered **after** `authenticate` middleware in `src/routes/index.route.js`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start server with file watch (`node --watch index.js`) |
| `npm run dev` | Start with nodemon (ensure entry point matches your setup) |
| `npm test` | Run Jest test suite |
| `npm run test:watch` | Jest in watch mode |
| `npm run test:coverage` | Jest with coverage report |
| `npm run build` | Webpack production bundle → `dist/` (used by Docker image) |

---

## Testing

Tests use Jest with a global setup/teardown that manages the test database:

```bash
npm test
npm run test:coverage
```

Test files live under `__tests__/`. Coverage excludes `src/config/` and `src/constants/`.

---

## Docker

Production images are built from a pre-bundled `dist/` output:

```dockerfile
# Uses tb-pam-base image, exposes port 4002, runs dist/bundle.js via PM2
```

Build the webpack bundle first, then build the image:

```bash
npm run build
# docker build -t tbpam-backend .
```

---

## Multitenancy

TBPAM includes tenant-aware middleware, Guacamole entity sidecar maps, and an HMAC-signed internal provisioning endpoint (`POST /internal/tenant/provision`) for the API Gateway.

**Default:** multitenancy is **dormant** (`MULTITENANCY_ENFORCE=false`). Reads and writes behave as before until you complete the migration checklist.

| Resource | Location |
|----------|----------|
| Full runbook | [`docs/multitenancy.md`](docs/multitenancy.md) |
| Step-by-step walkthrough | [`docs/multitenancy-walkthrough.md`](docs/multitenancy-walkthrough.md) |
| DB bootstrap migration | [`scripts/migrations/README.md`](scripts/migrations/README.md) |
| Orphan reconciliation | `scripts/reconcile-guac-tenants.js` |

Only set `MULTITENANCY_ENFORCE=true` after completing the flip checklist in the multitenancy docs.

---

## Troubleshooting

**Server won't start**

```bash
node --version   # Must be >= 22.17.0
```

Check that `PGHOST`, `PGUSER`, `PGPASSWORD`, and `PGDATABASE` are set and PostgreSQL is reachable.

**403 / 401 on API calls**

- Ensure a valid `tbpam_token` (or `Guacamole-Token`) header is sent on protected routes.
- Token expiry returns `401` with code `TOKEN_EXPIRED`.

**CORS errors from the UI**

- Add the frontend origin to `ALLOWED_END_POINTS` in `.env`.

**SSH automation failures (syslog, AD, command sync)**

- Verify `TBPAM_CORE_HOST` and SSH credentials can reach the PAM core host.
- Check `TBPAM_CORE_PROPERTIES_PATH` points to the correct `guacamole.properties`.

**Swagger not loading**

- Confirm the server is running and browse to `/v1/tbpam/docs` (not `/docs` at root).

---

## Related Projects

| Project | Path |
|---------|------|
| PAM UI | `Frontend/tb-pam-ui` |
| Monorepo root | `tb-PAM` |

---

## License

ISC — see package metadata in `package.json`.
```
tbpam-backend/
├── index.js                 # Application entry (Express, CORS, HTTPS, route mount)
├── src/
│   ├── routes/
│   │   ├── index.route.js   # Main /v1/tbpam API routes
│   │   └── internal.route.js # HMAC-protected gateway → TBPAM routes
│   ├── controllers/         # HTTP handlers (controller, analytics, notifications, …)
│   ├── services/            # Business logic (service.js, analytics, ITSM, vault, …)
│   ├── middlewares/         # authenticate, apiKeyAuth, internalAuth
│   ├── helpers/             # Guacamole API helpers, SSH, Ansible playbooks
│   ├── config/              # DB pool, core URL resolution
│   ├── swagger/             # OpenAPI spec and route registration
│   └── constants/           # Backend API paths, scripts, tokens
├── __tests__/               # Jest unit / integration tests
├── scripts/                 # Migrations, multitenancy tooling
└── docs/                    # Multitenancy runbooks, test case exports
```

---

## API Overview

All routes are mounted under `/v1/tbpam`. Grouped by domain:

| Domain | Examples |
|--------|----------|
| **Sessions & dashboard** | `activeConnections`, `historyConnections`, `dashboard-cards`, `pam-kpis` |
| **Users & groups** | `users`, `groups`, permissions, effective permissions |
| **Assets & connections** | `connections`, `connection/vault/:id`, workbench `tree` |
| **Vault** | Secret engines, ACL policies, auth methods, HSM metrics |
| **Audit & monitoring** | `login-logs`, `command-logs`, `sftp-file-logs`, `threat/logs` |
| **Command ACL** | `command-groups`, `acl-policies`, command monitoring export |
| **Access requests** | `asset-requests`, `command-requests` (approval workflows) |
| **Security analytics** | `security/dashboard`, `security/anomalies`, `security/sessions` |
| **Integrations** | `syslog/configure`, `ad-configuration`, `itsm/tickets`, `jira/verify` |
| **Notifications** | Email/SMS setup, rules, event streams |
| **Reports** | Generate, schedule, and export audit reports |
| **Account discovery** | Ansible-based account discovery on target assets |
| **SIEM export (API key)** | `api-logs/login`, `api-logs/admin-events`, `api-logs/session-history`, `api-logs/hsm-events` |

Full request/response schemas: **Swagger UI** at `/v1/tbpam/docs`.

---

## Authentication

| Route type | Auth mechanism |
|------------|----------------|
| Protected routes | `tbpam_token`, `pam_token`, or `Guacamole-Token` header — validated against the Guacamole session API |
| SIEM `/api-logs/*` | `x-api-key` header |
| `/internal/*` | HMAC-signed requests from the API Gateway (`INTERNAL_SERVICE_SECRET`) |
| Public routes | `getAuthToken`, `health`, Swagger docs, account-discovery stream |

Protected routes are registered **after** `authenticate` middleware in `src/routes/index.route.js`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start server with file watch (`node --watch index.js`) |
| `npm run dev` | Start with nodemon (ensure entry point matches your setup) |
| `npm test` | Run Jest test suite |
| `npm run test:watch` | Jest in watch mode |
| `npm run test:coverage` | Jest with coverage report |
| `npm run build` | Webpack production bundle → `dist/` (used by Docker image) |

---

## Testing

Tests use Jest with a global setup/teardown that manages the test database:

```bash
npm test
npm run test:coverage
```

Test files live under `__tests__/`. Coverage excludes `src/config/` and `src/constants/`.

---

## Docker

Production images are built from a pre-bundled `dist/` output:

```dockerfile
# Uses tb-pam-base image, exposes port 4002, runs dist/bundle.js via PM2
```

Build the webpack bundle first, then build the image:

```bash
npm run build
# docker build -t tbpam-backend .
```

---

## Multitenancy

TBPAM includes tenant-aware middleware, Guacamole entity sidecar maps, and an HMAC-signed internal provisioning endpoint (`POST /internal/tenant/provision`) for the API Gateway.

**Default:** multitenancy is **dormant** (`MULTITENANCY_ENFORCE=false`). Reads and writes behave as before until you complete the migration checklist.

| Resource | Location |
|----------|----------|
| Full runbook | [`docs/multitenancy.md`](docs/multitenancy.md) |
| Step-by-step walkthrough | [`docs/multitenancy-walkthrough.md`](docs/multitenancy-walkthrough.md) |
| DB bootstrap migration | [`scripts/migrations/README.md`](scripts/migrations/README.md) |
| Orphan reconciliation | `scripts/reconcile-guac-tenants.js` |

Only set `MULTITENANCY_ENFORCE=true` after completing the flip checklist in the multitenancy docs.

---

## Troubleshooting

**Server won't start**

```bash
node --version   # Must be >= 22.17.0
```

Check that `PGHOST`, `PGUSER`, `PGPASSWORD`, and `PGDATABASE` are set and PostgreSQL is reachable.

**403 / 401 on API calls**

- Ensure a valid `tbpam_token` (or `Guacamole-Token`) header is sent on protected routes.
- Token expiry returns `401` with code `TOKEN_EXPIRED`.

**CORS errors from the UI**

- Add the frontend origin to `ALLOWED_END_POINTS` in `.env`.

**SSH automation failures (syslog, AD, command sync)**

- Verify `TBPAM_CORE_HOST` and SSH credentials can reach the PAM core host.
- Check `TBPAM_CORE_PROPERTIES_PATH` points to the correct `guacamole.properties`.

**Swagger not loading**

- Confirm the server is running and browse to `/v1/tbpam/docs` (not `/docs` at root).

---

## Related Projects

| Project | Path |
|---------|------|
| PAM UI | `Frontend/tb-pam-ui` |
| Monorepo root | `tb-PAM` |

---

## License

ISC — see package metadata in `package.json`.
