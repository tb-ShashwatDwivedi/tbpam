# TBPAM Migrations

## `001_tbpam_tenancy_bootstrap.sql`

**Plan 2, Task 10** — one-time backfill that assigns every existing TBPAM row
to the `default` tenant and populates the Plan 2 sidecar maps for every
pre-existing Guacamole entity (users, user groups, connections, connection
groups).

### Preconditions

1. The gateway's `001_tenancy_bootstrap.sql` has already run (so the `default`
   tenant UUID exists in the gateway DB).
2. The TBPAM service has booted at least once after the Plan 2 code lands —
   `db.js → createTable()` creates the sidecar tables and adds the nullable
   `tenant_id` columns on boot.

### What it does

- Backfills `tenant_id` with the `default` tenant UUID on 16 TBPAM-owned
  tables (`login_logs`, `command_groups`, …, `script_execution`) wherever
  `tenant_id IS NULL`. Additive; never deletes rows.
- Creates the `tenant::default::root` user-group in Guacamole if missing and
  maps it as `is_tenant_root=true` in `tbpam_tenant_user_group_map`.
- Inserts a sidecar map row for every unmapped Guacamole user /
  user_group / connection / connection_group, pinning it to the default
  tenant.
- Each step records a checkpoint in `tbpam_backfill_progress`, so a partial
  run can be resumed safely.

### Run it (recommended)

```sh
# From tbpam-backend/
node scripts/migrate-tenancy-bootstrap.js
```

The Node wrapper will:

1. Read `GATEWAY_PGHOST/PGUSER/PGPASSWORD/PGDATABASE/PGPORT` to look up the
   `default` tenant UUID from the gateway DB.
2. Read `TBPAM_PGHOST/…` (or fall back to `PGHOST/…` from `.env`) to connect
   to the TBPAM DB and apply `001_tbpam_tenancy_bootstrap.sql` with the
   resolved UUID.

### Skip the gateway lookup

```sh
node scripts/migrate-tenancy-bootstrap.js \
  --default-tenant-id=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa
```

### Preview without executing

```sh
node scripts/migrate-tenancy-bootstrap.js --dry-run
```

### Run via `psql` directly

```sh
psql -h $PGHOST -U $PGUSER -d $PGDATABASE \
  -v default_tenant_id="'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'" \
  -f scripts/migrations/001_tbpam_tenancy_bootstrap.sql
```
