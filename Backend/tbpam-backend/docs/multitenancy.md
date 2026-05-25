# TBPAM Multitenancy — Plan 2

Plan 2 adds the **tenant context + sidecar infrastructure** to TBPAM without
touching any `guacamole_*` DDL. Everything introduced here is **dormant by
default**: reads continue to behave exactly as before and nothing enforces
tenancy. Plan 3 flips `MULTITENANCY_ENFORCE=true` and switches `service.js`
queries over to the helpers defined here.

See the design spec: `docs/superpowers/specs/2026-04-20-cybersio-multitenancy-design.md`.
Previous phase: the gateway docs (`api-gateway/docs/multitenancy.md`).

> **Want to actually try it?** Follow
> [`multitenancy-walkthrough.md`](./multitenancy-walkthrough.md) — a
> step-by-step guide that takes you from zero to a visible tenant-isolated
> login, with copy-pasteable curl and psql commands.

## Data model

| Table | Purpose |
| --- | --- |
| `tbpam_tenant_connection_map` | Maps `guacamole_connection.connection_id` → tenant UUID (1:1). |
| `tbpam_tenant_connection_group_map` | Maps `guacamole_connection_group.connection_group_id` → tenant UUID (1:1). |
| `tbpam_tenant_user_map` | Maps `guacamole_entity.entity_id` (USER) → tenant UUID (1:1). |
| `tbpam_tenant_user_group_map` | Maps `guacamole_user_group.user_group_id` → tenant UUID. `is_tenant_root` marks the canonical `tenant::<code>::root` group. |
| `tbpam_backfill_progress` | Checkpoint rows written by the bootstrap migration. |

In addition, 16 TBPAM-owned tables get a nullable `tenant_id UUID` column
(`login_logs`, `command_groups`, `acl_policy`, `command_logs`,
`notification_*`, `itsm_*`, `report_*`, `script_*`, …). Three unique
constraints are swapped from global → partial/tenant-scoped
(`notification_settings.provider_type`, `account_discovery.(asset_ip, username)`,
`script_manager.script_name`).

`tenant_id` has **no FK** because the `tenants` table lives in the gateway DB,
not the TBPAM/Guacamole DB. Upstream validation (Gateway) guarantees that no
invalid tenant UUID ever reaches TBPAM.

## Request flow (dormant mode)

```
client ──▶ API Gateway ──(verifyToken + resolveTenantContext)──▶ proxy
                                                                   │
                                                                   ▼
                                                   injected headers:
                                                     X-Tenant-Id
                                                     X-Tenant-Code
                                                     X-Tenant-Domain
                                                     X-Is-Super-Admin
                                                     X-User-Id
                                                                   │
                                                                   ▼
                                                       TBPAM ──► authenticate
                                                              ──► tenantContext
                                                              ──► controller/service
```

`tenantContext` reads the headers, stores them in an `AsyncLocalStorage`
wrapped by `src/utils/requestContext.js`, and sets `req.tenantContext` for
direct access. Downstream code (`service.js`, helpers) can call:

```js
import { requestContext } from './src/utils/requestContext.js';
import { tenantScope, currentTenantId, guacJoin } from './src/utils/tenantFilter.js';

const tid = currentTenantId();            // null for super-admin / dormant
const { clause, params, nextIndex } = tenantScope(2); // parameterised WHERE

// Guac-join helper for mapping-aware queries:
const { join, params: jp } = guacJoin({
  entityCol: 'connection_id',
  mapTable: 'tbpam_tenant_connection_map',
  outerRef: 'gc.connection_id',
  paramIndex: 3,
});
```

## Internal provisioning API

`POST /internal/tenant/provision` — authenticated only via the HMAC-SHA256
scheme implemented in `src/middlewares/internalAuth.js`. This route is
**pre-auth and pre-tenant** by design — only the gateway's
`tbpamProvisionClient` should call it.

Headers:

| Header | Value |
| --- | --- |
| `X-Internal-Timestamp` | `Date.now()` ms |
| `X-Internal-Signature` | `HMAC_SHA256(INTERNAL_SERVICE_SECRET, "<ts>\nPOST\n/internal/tenant/provision\n<sha256(body)>")` |

Body:

```json
{ "tenantId": "uuid", "tenantCode": "acme", "tenantName": "Acme Corp" }
```

Response 200 on success:

```json
{
  "tenantId": "uuid",
  "tenantCode": "acme",
  "tenantRootGroup": { "userGroupId": 42, "name": "tenant::acme::root" },
  "alreadyProvisioned": false
}
```

The endpoint is **idempotent** — re-calling it with the same tenant returns
200 with `alreadyProvisioned: true`.

## Transactional Guac writes

`src/services/guacTenantOps.js` exposes:

- `ensureTenantRootGroup(tenantId, tenantCode)` — creates the
  `tenant::<code>::root` user-group and its `is_tenant_root` map row
  (idempotent).
- `createTenantScopedGuacResource({ type, tenantId, tenantCode, createGuac })`
  — runs `createGuac(client)` inside a single `BEGIN/COMMIT`, inserts the
  matching sidecar-map row, grants `READ/UPDATE/DELETE/ADMINISTER` to the
  tenant root group, and automatically rolls every step back on any error.
  Supported types: `connection`, `connection_group`, `user`, `user_group`.

## Bootstrap migration

Covered by `scripts/migrations/README.md`. TL;DR:

```sh
node scripts/migrate-tenancy-bootstrap.js
```

The script looks up the `default` tenant UUID in the gateway DB, backfills
`tenant_id` on the 16 owned tables, creates the `tenant::default::root`
Guac group, and pins every existing Guac entity to the default tenant via
the sidecar maps. All work is checkpointed in `tbpam_backfill_progress`.

## Environment variables added in Plan 2

| Var | Default | Purpose |
| --- | --- | --- |
| `MULTITENANCY_ENFORCE` | `false` | Global kill-switch. `true` makes `tenantContext` reject requests without tenant headers (super-admin excepted) and makes `tenantFilter` throw on missing context. Plan 3 turns this on. |
| `INTERNAL_SERVICE_SECRET` | _unset_ | HMAC shared secret between gateway and TBPAM. Must match the value on the gateway. |
| `GATEWAY_PG*` | _unset_ | Only used by `scripts/migrate-tenancy-bootstrap.js` to fetch the default-tenant UUID from the gateway DB. |

## Running the tests

The TBPAM test harness now runs against the **real** DB configured in `.env`
(PGHOST/PGUSER/PGPASSWORD/PGDATABASE). Tests only ever insert rows stamped
with a per-run marker (`TEST_RUN_MARKER`) and clean those specific rows up in
`afterAll`; no test truncates production data.

```sh
cd tbpam-backend
npm test                 # same as test:db — runs every Jest suite
npm run test:coverage    # with coverage reporters
```

If your parent shell has `PGHOST`/`PGDATABASE` set for another project, you
may need to `unset PGHOST PGUSER PGPASSWORD PGDATABASE PGPORT` first — the
test harness loads `.env` with `override: true` so this is rarely required,
but certain shells strip the override in subprocess envs.

## What Plan 2 deliberately does NOT do

- No `service.js` code is changed. Query scoping arrives in Plan 3.
- No login-sync / `tenant_hint` wiring yet — Plan 3 adds that.
- No `MULTITENANCY_ENFORCE=true` by default. Plan 3 flips it on.
- No rollback orchestrator — that's Plan 4.

---

# TBPAM Multitenancy — Plan 3

Plan 3 wires the live paths for tenancy so that when `MULTITENANCY_ENFORCE=true`
the system actually filters reads, stamps writes, and carries `tenant_hint`
through the login-sync call-chain. Under the default `MULTITENANCY_ENFORCE=false`
everything remains a no-op — Plan 3 can land in production and observe one
login cycle before anyone flips the flag.

## What Plan 3 introduces

### 1. `tenant_hint` in `/api/auth/register`

The gateway's `authIntegration.registerUser` now accepts an optional
`tenant_hint` body field (UUID or tenant code). When present, the user row
is immediately linked via `tenant_users` to the resolved tenant. Unknown or
suspended hints fall back to the `default` tenant — we never 400 a register
path on a bad hint.

### 2. Lazy `tenant_hint` derivation in TBPAM

`src/services/cybersioSyncService.js#deriveTenantHint(username)` is called
just before TBPAM auto-registers a Guacamole-authenticated user in Cybersio.
Lookup order:

1. `requestContext.get()?.tenantId` (set by gateway headers).
2. `tbpam_tenant_user_map` by username.
3. fallback → the literal string `"default"` (the gateway resolves this).

The lookup failing is non-fatal: the register still proceeds with `"default"`.

### 3. Sidecar mapping on TBPAM admin writes

`service.createUser`, `service.createGroup`, `service.createConnection`, and
`service.createConnectionGroup` all call `bestEffortTenantPin(type, name, opts)`
after a successful Guacamole REST response. The helper:

- Reads `requestContext.get()` for `tenantId` + `tenantCode`.
- Looks the freshly-created entity up by name via `attachExistingGuacResourceToTenant`.
- Inserts the sidecar map row and grants `READ/UPDATE/DELETE/ADMINISTER` on
  the tenant root group.

Sidecar failure is logged and swallowed — the Guacamole REST response is still
returned to the caller unchanged. Plan 4 adds a reconciler that pins any
orphaned entities to `default`.

### 4. `login_logs.tenant_id` stamping

All four `INSERT INTO login_logs` sites
(`service.createLoginLog`, the threat-blocked path in `service.login`, and the
success/failure sites in `helpers/apiHelperFunction.js`) now set `tenant_id`
via `resolveTenantIdForUsername(username)`. The helper is forgiving: if no
tenant can be resolved it stamps `NULL` (the column is nullable).

### 5. Tenant-scoped reads & writes

`src/services/service.js` applies `tenantScope()` and `tenantIdForWrite()` to:

- `login_logs` — `getLoginLogs`, `getLoginLogsByInterval`, `getLoginLogsStats`,
  `getThreatLogs`, `exportThreatLogs`.
- `command_logs` — dashboard aggregates, `getCommandLogs`, `getCommandMonitoringByInterval`,
  `getCommandAclDashboardData`.
- `command_groups` — `getCommandGroups`, `getCommandGroup`, `createCommandGroup`,
  `updateCommandGroup`, `deleteCommandGroup` (reads + writes, all scoped).
- `account_discovery` — `storeDiscoveredAccounts` INSERT stamps `tenant_id`
  with a partial-index-aware `ON CONFLICT`; `getDiscoveredAccounts` filters.
- `script_manager` — CRUD + dashboard aggregates, `scriptExecution` read.

Under `MULTITENANCY_ENFORCE=false` each helper returns a no-op (`clause: 'TRUE',
params: []`), so these edits are structural only — no behaviour change until
the flag flips.

## Schema touch-ups shipped with Plan 3

Plan 3 reshapes the partial unique indexes introduced in Plan 2 so that
`ON CONFLICT` fires correctly for both tenant-scoped and legacy (no-tenant)
rows. Specifically:

| Table | Partial tenant index | Partial legacy index |
| --- | --- | --- |
| `account_discovery` | `UNIQUE (tenant_id, asset_ip, username) WHERE tenant_id IS NOT NULL` | `UNIQUE (asset_ip, username) WHERE tenant_id IS NULL` |
| `script_manager` | `UNIQUE (tenant_id, script_name) WHERE tenant_id IS NOT NULL` | `UNIQUE (script_name) WHERE tenant_id IS NULL` |

These indexes are created via `db.js` migrations — no new migration file is
needed.

## Flip checklist — turning `MULTITENANCY_ENFORCE=true`

Only flip the flag once **all** of the following are true:

- [ ] Gateway is already running Plan 1 and `tenants`/`tenant_users` are
      populated for every active user.
- [ ] TBPAM bootstrap (`node scripts/migrate-tenancy-bootstrap.js`) has been
      run at least once against this DB and completed without errors.
- [ ] `tbpam_backfill_progress` shows all steps completed.
- [ ] Smoke query: every active TBPAM user has a row in `tbpam_tenant_user_map`:
      ```sql
      SELECT ge.name
      FROM guacamole_entity ge
      LEFT JOIN tbpam_tenant_user_map m ON m.entity_id = ge.entity_id
      WHERE ge.type = 'USER' AND m.tenant_id IS NULL;
      ```
      This should return zero rows before you flip the flag. Any stragglers
      should be pinned to the `default` tenant.
- [ ] At least one test login cycle completed after deploying Plan 3 with the
      flag still `false`, and `login_logs.tenant_id` grew with the correct
      non-null values.
- [ ] `INTERNAL_SERVICE_SECRET` matches between gateway and TBPAM
      (`/internal/tenant/provision` works on demand).

### Flip

```sh
# on every TBPAM instance:
echo 'MULTITENANCY_ENFORCE=true' >> .env
pm2 reload tbpam-backend    # or your platform's restart
```

### Rollback

Pure code-path rollback: flip the flag back to `false` and restart. No data
deletion is needed — sidecar rows and `tenant_id` columns remain populated and
simply stop being enforced.

If a bug pins new Guac entities to the wrong tenant:

```sql
-- purge mappings created after a bad release:
DELETE FROM tbpam_tenant_connection_map        WHERE created_at > '2026-MM-DD';
DELETE FROM tbpam_tenant_user_map              WHERE created_at > '2026-MM-DD';
DELETE FROM tbpam_tenant_user_group_map        WHERE created_at > '2026-MM-DD';
DELETE FROM tbpam_tenant_connection_group_map  WHERE created_at > '2026-MM-DD';
```

Guacamole-side data is untouched — only the sidecar maps change.

## What Plan 3 deliberately does NOT do

- No DDL schema changes (only partial-index reshapes via idempotent migrations).
- No Gateway schema changes.
- No automatic flipping of `MULTITENANCY_ENFORCE`. Plan 4 ships the rollout
  orchestrator (shadow mode, canary, flip).
- No reconciler for orphaned Guac entities — Plan 4.

---

## Plan 4 — Operational runbook

Plan 4 is the operational safety net. It ships four CLI tools under
`scripts/` (monorepo root) plus one under `tbpam-backend/scripts/`. None of
them run automatically — ops/SREs invoke them manually.

### Files

| Path | Purpose |
|---|---|
| `scripts/multitenancy_rollback.sh` | Orchestrator: `backup → guac → tbpam → gateway` |
| `scripts/multitenancy_rollback/00_export_backup_gateway.sql` | JSON snapshot of gateway tenant tables |
| `scripts/multitenancy_rollback/00_export_backup_tbpam.sql`   | JSON snapshot of TBPAM sidecar tables |
| `scripts/multitenancy_rollback/10_guac_cleanup.js` | Deletes tenant-root user groups via Guac REST |
| `scripts/multitenancy_rollback/20_tbpam_rollback.sql` | Drops sidecars, `tenant_id` columns, partial indexes |
| `scripts/multitenancy_rollback/30_gateway_rollback.sql` | Drops `tenant_id` columns, `tenant_products`, `tenant_users`, `tenants` |
| `scripts/multitenancy_flip_preflight.sh` | Read-only readiness check for `MULTITENANCY_ENFORCE=true` |
| `tbpam-backend/scripts/reconcile-guac-tenants.js` | Pins orphaned Guac entities to a tenant |

### When to use what

1. **Nightly (optional, while `MULTITENANCY_ENFORCE=false`).** Run the
   reconciler in `--dry-run` to catch Guac entities that slipped out of the
   best-effort Plan 3 pin:

    ```sh
    cd tbpam-backend
    node scripts/reconcile-guac-tenants.js \
        --tenant-id  "$DEFAULT_TENANT_UUID" \
        --tenant-code default \
        --dry-run
    ```

    Alert if the summary reports `totals.found > 0`. Re-run without
    `--dry-run` to pin the orphans.

2. **Before flipping `MULTITENANCY_ENFORCE=true`.** Run the pre-flight:

    ```sh
    ./scripts/multitenancy_flip_preflight.sh \
        --gateway-db "postgres://user:pw@host:5432/cybersio_gateway" \
        --tbpam-db   "postgres://user:pw@host:5432/tbpam"
    ```

    Exit codes:
      - `0` GREEN — safe to flip
      - `1` YELLOW — warnings (legacy rows without `tenant_id` on log streams
        are expected, but business tables like `command_groups` should be
        clean)
      - `2` RED — DO NOT flip; the report tells you which invariant is
        broken (most commonly unmapped `guacamole_entity` rows → run the
        reconciler)

3. **The flip itself.** Restart each TBPAM instance with the new env var;
   monitor `login_logs.tenant_id` growth and per-tenant view counts. If
   anything regresses, flip the flag back to `false` — no data is deleted.

4. **Worst case — full rollback.** Run the orchestrator. It always writes a
   JSON backup first and refuses to run destructive phases on a DB that has
   any non-default tenant unless you pass `--force`.

    Staging rehearsal first:

    ```sh
    ./scripts/multitenancy_rollback.sh \
        --gateway-db "$GW_DB"  --tbpam-db "$TBPAM_DB" \
        --guac-api-url https://tbpam-core.example.com \
        --guac-admin-user guacadmin --guac-admin-password '****' \
        --backup-dir /var/lib/cybersio/rollback_backups \
        --dry-run
    ```

    Real rollback (all four phases):

    ```sh
    ./scripts/multitenancy_rollback.sh \
        --gateway-db "$GW_DB"  --tbpam-db "$TBPAM_DB" \
        --guac-api-url https://tbpam-core.example.com \
        --guac-admin-user guacadmin --guac-admin-password '****' \
        --backup-dir /var/lib/cybersio/rollback_backups \
        --force    # only needed if non-default tenants exist
    ```

    Selected phases (e.g., retry after a phase-30 transient failure):

    ```sh
    ./scripts/multitenancy_rollback.sh … --phase gateway
    ```

### Backup artefacts

After a successful (or `--dry-run`) orchestrator run, `--backup-dir`
contains:

- `rollback_backup_gateway_<UTC>.json` — tenants + tenant_users + tenant_products
- `rollback_backup_tbpam_<UTC>.json`   — all four sidecar maps + backfill progress
- `rollback_backup_<UTC>.json`         — merged bundle (gateway + tbpam)
- `rollback_manifest_<UTC>.log`        — per-phase begin/end + timing + psql stderr

Retain these for at least the release's support window — `multitenancy_restore.sh`
(future work) will replay the JSON bundle.

### Safety invariants (enforced by tests)

- `20_tbpam_rollback.sql` and `30_gateway_rollback.sql` contain zero
  `DELETE FROM` statements and zero DDL on any `guacamole_*` table.
- Every `DROP TABLE` / `DROP COLUMN` uses `IF EXISTS`.
- Each rollback phase SQL file is wrapped in a single `BEGIN`/`COMMIT` —
  partial DDL is impossible.
- The shell orchestrator dispatches `run_phase_backup` before any
  destructive phase and refuses to proceed past pre-flight when non-default
  tenants exist without `--force`.
- The Guac cleanup script only targets rows where `is_tenant_root=TRUE`.

See `tbpam-backend/__tests__/scripts/rollback-dry-run.test.js` for the
enforced static assertions and the live `--dry-run` smoke test.

### Reconciler details

The reconciler delegates to the same `attachExistingGuacResourceToTenant`
helper used by Plan 3, so pinning is transactional and grants the
tenant-root group READ/UPDATE/DELETE/ADMINISTER permission on the resource
(plus `guacamole_user_group_member` for users). Running it twice on the
same orphan reports `alreadyMapped=true` and skips the pin — safe to cron.

Types processed (in this order, so parents pin before children):

1. `connection_group`
2. `connection`
3. `user_group`
4. `user`

Limit orphans per type with `--limit <n>` (default 5000). Restrict types
with `--types connection,user`. Failures are per-entity — the loop always
runs to completion and reports `totals.failed` at the end; exit code `2`
if any per-entity failure occurred.
