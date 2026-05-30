# TB PAM Backend

## Requirements

- **Node.js**: 22.17.0 or higher
- npm or yarn package manager

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd tb-pam-backend-2
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your settings
```

## Usage

### Start the server
```bash
npm start
```

### Development mode
```bash
npm run dev
```

### Run tests
```bash
npm test
```

## Configuration

Set the following environment variables in your `.env` file:
- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment (development/production)
- `DATABASE_URL` - Database connection string
- Add other required variables as needed

## API Documentation

Refer to the API docs at `/v1/tbpam/docs` after starting the server.

## Troubleshooting

Ensure Node.js 22.17.0 is installed:
```bash
node --version
```

## License

See LICENSE file for details.

## Multitenancy (Plans 2 – 4)

TBPAM now ships with tenant-aware middleware, a transaction-safe helper for
Guacamole writes, an HMAC-signed internal endpoint
(`POST /internal/tenant/provision`) that the API Gateway calls when a super
admin creates a new tenant, **and** tenant-scoped read/write paths across
`login_logs`, `command_logs`, `command_groups`, `account_discovery`, and
`script_manager`. Admin create calls (user / user group / connection /
connection group) also attach newly-created Guac entities to the current
tenant via the sidecar maps.

Everything is **still dormant by default** — set `MULTITENANCY_ENFORCE=true`
only after running the flip checklist in
[`docs/multitenancy.md`](docs/multitenancy.md#flip-checklist-turning-multitenancy_enforce-true).

Plan 4 adds the operational safety net (no runtime code changes):

- `scripts/reconcile-guac-tenants.js` — pins orphaned Guac entities (no
  sidecar map row) to a chosen tenant. Safe to cron in `--dry-run`.
- Monorepo-root scripts — `multitenancy_rollback.sh`,
  `multitenancy_flip_preflight.sh` and the per-phase SQL/JS helpers under
  `scripts/multitenancy_rollback/`.

See [`docs/multitenancy.md`](docs/multitenancy.md) for the full runbook, and
`scripts/migrations/README.md` for the one-time `default`-tenant backfill.



# TB PAM Backend

## Requirements

- **Node.js**: 22.17.0 or higher
- npm or yarn package manager

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd tb-pam-backend-2
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your settings
```

## Usage

### Start the server
```bash
npm start
```

### Development mode
```bash
npm run dev
```

### Run tests
```bash
npm test
```

## Configuration

Set the following environment variables in your `.env` file:
- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment (development/production)
- `DATABASE_URL` - Database connection string
- Add other required variables as needed

## API Documentation

Refer to the API docs at `/v1/tbpam/docs` after starting the server.

## Troubleshooting

Ensure Node.js 22.17.0 is installed:
```bash
node --version
```

## License

See LICENSE file for details.

## Multitenancy (Plans 2 – 4)

TBPAM now ships with tenant-aware middleware, a transaction-safe helper for
Guacamole writes, an HMAC-signed internal endpoint
(`POST /internal/tenant/provision`) that the API Gateway calls when a super
admin creates a new tenant, **and** tenant-scoped read/write paths across
`login_logs`, `command_logs`, `command_groups`, `account_discovery`, and
`script_manager`. Admin create calls (user / user group / connection /
connection group) also attach newly-created Guac entities to the current
tenant via the sidecar maps.

Everything is **still dormant by default** — set `MULTITENANCY_ENFORCE=true`
only after running the flip checklist in
[`docs/multitenancy.md`](docs/multitenancy.md#flip-checklist-turning-multitenancy_enforce-true).

Plan 4 adds the operational safety net (no runtime code changes):

- `scripts/reconcile-guac-tenants.js` — pins orphaned Guac entities (no
  sidecar map row) to a chosen tenant. Safe to cron in `--dry-run`.
- Monorepo-root scripts — `multitenancy_rollback.sh`,
  `multitenancy_flip_preflight.sh` and the per-phase SQL/JS helpers under
  `scripts/multitenancy_rollback/`.

See [`docs/multitenancy.md`](docs/multitenancy.md) for the full runbook, and
`scripts/migrations/README.md` for the one-time `default`-tenant backfill.