# Multitenancy — step-by-step setup guide

Follow each step in order. Every step tells you exactly what to run and what to
check before moving on.

---

## Step 1 — Set the required env vars

**On the API Gateway** (`api-gateway/.env`):

```sh
# Generate a secret and use the SAME value in both services
openssl rand -hex 32   # copy output

INTERNAL_SERVICE_SECRET=<paste here>
TBPAM_PROVISION_URL=http://tbpam-backend:9003   # URL gateway uses to reach TBPAM
```

**On TBPAM** (`tbpam-backend/.env`):

```sh
INTERNAL_SERVICE_SECRET=<EXACTLY the same value>
MULTITENANCY_ENFORCE=false    # keep false until Step 7
```

Restart both services after saving.

---

## Step 2 — Verify both services created the new tables

```sh
# Gateway DB
psql "$GATEWAY_URL" -c "\dt tenants tenant_users tenant_products"

# TBPAM DB
psql "$TBPAM_URL" -c "\dt tbpam_tenant_connection_map tbpam_tenant_user_map tbpam_tenant_user_group_map tbpam_backfill_progress"
```

All tables must be listed. If any are missing — the service did not boot with
the new code. Check logs and restart.

---

## Step 3 — Run the gateway bootstrap migration

This creates the `default` tenant and attaches all existing users to it.

```sh
cd api-gateway
psql "$GATEWAY_URL" -f scripts/migrations/001_tenancy_bootstrap.sql
```

**Check:**

```sh
psql "$GATEWAY_URL" -c "SELECT id, code, status FROM tenants;"
# Must show: code='default', status='active'

DEFAULT_TENANT_UUID=$(psql "$GATEWAY_URL" -At -c "SELECT id FROM tenants WHERE code='default';")
echo "$DEFAULT_TENANT_UUID"   # must print a UUID
```

---

## Step 4 — Run the TBPAM bootstrap migration

This maps every existing Guacamole user/group/connection to the `default`
tenant and backfills `tenant_id` columns.

```sh
cd tbpam-backend
node scripts/migrate-tenancy-bootstrap.js --default-tenant-id "$DEFAULT_TENANT_UUID"
```

**Check:**

```sh
psql "$TBPAM_URL" -c "SELECT step_name, completed_at FROM tbpam_backfill_progress;"
# Must show 2 completed rows

psql "$TBPAM_URL" -c "SELECT count(*) FROM tbpam_tenant_user_map;"
# Must equal the count of rows in guacamole_user
```

At this point the platform works exactly as before — enforcement is off.

---

## Step 5 — Create a new tenant

Get a super-admin JWT first:

```sh
SUPERADMIN_TOKEN=$(curl -s -X POST http://<gateway-host>/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"<superadmin>","password":"<password>"}' \
  | jq -r '.token')
```

Create the tenant:

```sh
curl -s -X POST http://<gateway-host>/api/v1/tenants \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"code":"acme","name":"ACME Corp","domain":"acme.example.com"}' | jq
```

**Expected:**

```json
{
  "tenant":       { "id": "...", "code": "acme", "status": "active" },
  "provisioning": { "tbpam": "ok" }
}
```

If `"tbpam": "deferred"` → `INTERNAL_SERVICE_SECRET` mismatch or
`TBPAM_PROVISION_URL` is unreachable. Fix, then retry:

```sh
ACME_ID=$(psql "$GATEWAY_URL" -At -c "SELECT id FROM tenants WHERE code='acme';")
curl -s -X POST "http://<gateway-host>/api/v1/tenants/$ACME_ID/provision/retry" \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" | jq
```

**Check:**

```sh
ACME_ID=$(psql "$GATEWAY_URL" -At -c "SELECT id FROM tenants WHERE code='acme';")

# TBPAM must have created a root user-group for the new tenant
psql "$TBPAM_URL" -c "
  SELECT ge.name, m.is_tenant_root
    FROM tbpam_tenant_user_group_map m
    JOIN guacamole_user_group gug ON gug.user_group_id = m.user_group_id
    JOIN guacamole_entity ge      ON ge.entity_id      = gug.entity_id
   WHERE m.tenant_id = '$ACME_ID';"
# Must show: name='tenant::acme::root', is_tenant_root=t
```

---

## Step 6 — Add a user to the new tenant

**Option A — register a new user with tenant_hint:**

```sh
curl -s -X POST http://<gateway-host>/api/auth/register \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "email":       "alice@acme.example.com",
    "username":    "alice",
    "password":    "Strong!Passw0rd",
    "first_name":  "Alice",
    "last_name":   "Anderson",
    "roles":       [],
    "tenant_hint": "acme"
  }' | jq
```

**Option B — move an existing user:**

```sh
ALICE_ID=$(psql "$GATEWAY_URL" -At -c "SELECT user_id FROM users WHERE username='alice';")
curl -s -X POST "http://<gateway-host>/api/v1/tenants/$ACME_ID/users" \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"user_id\":\"$ALICE_ID\",\"role_in_tenant\":\"member\"}" | jq
```

**Check:**

```sh
psql "$GATEWAY_URL" -c "
  SELECT u.username, t.code, tu.role_in_tenant
    FROM tenant_users tu
    JOIN users   u ON u.user_id = tu.user_id
    JOIN tenants t ON t.id      = tu.tenant_id
   WHERE u.username = 'alice';"
# Must show: code=acme
```

---

## Step 7 — Have Alice log in once (lazy TBPAM provisioning)

Alice is not in Guacamole yet. Log in via the normal TBPAM UI.
After a successful login, check:

```sh
# Guac user was created
psql "$TBPAM_URL" -c "
  SELECT ge.name FROM guacamole_entity ge WHERE ge.name='alice' AND ge.type='USER';"

# Sidecar map row points to acme
psql "$TBPAM_URL" -c "
  SELECT m.tenant_id FROM tbpam_tenant_user_map m
    JOIN guacamole_entity ge ON ge.entity_id = m.entity_id
   WHERE ge.name='alice';"
# Must equal $ACME_ID

# Login log stamped with acme tenant
psql "$TBPAM_URL" -c "
  SELECT username, status, tenant_id
    FROM login_logs WHERE username='alice' ORDER BY login_time DESC LIMIT 1;"
# tenant_id must equal $ACME_ID
```

---

## Step 8 — Run the flip pre-flight check

```sh
./scripts/multitenancy_flip_preflight.sh \
  --gateway-db "$GATEWAY_URL" \
  --tbpam-db   "$TBPAM_URL"
```

| Result | Meaning |
|---|---|
| **GREEN** (exit 0) | Safe to flip now |
| **YELLOW** (exit 1) | Review warnings — legacy NULL `tenant_id` rows on log tables are normal. You can still flip. |
| **RED** (exit 2) | Do **not** flip. Fix the listed issue first. |

**If RED — orphaned Guac entities (run the reconciler):**

```sh
cd tbpam-backend
node scripts/reconcile-guac-tenants.js \
  --tenant-id   "$DEFAULT_TENANT_UUID" \
  --tenant-code default
# Re-run pre-flight after
```

---

## Step 9 — Flip `MULTITENANCY_ENFORCE=true`

```sh
# On every TBPAM instance:
sed -i 's/^MULTITENANCY_ENFORCE=.*/MULTITENANCY_ENFORCE=true/' tbpam-backend/.env

pm2 reload tbpam-backend
# or: systemctl restart tbpam-backend
# or: docker compose up -d tbpam-backend
```

Watch the startup log for:

```
[tenantContext] MULTITENANCY_ENFORCE=true — tenant scoping is ACTIVE
```

---

## Step 10 — Verify tenant isolation is visible

Log in as **Alice** (tenant `acme`):

- Dashboard totals reflect only `acme` data
- Login History shows only Alice's sessions
- Command Groups shows only `acme`-tagged groups

Log in as a **default-tenant user**:

- Same pages show only default-tenant data — no `acme` data visible

Log in as **super-admin**:

- Everything from both tenants is visible (read-all bypass)

**Quick evidence queries:**

```sh
# Per-tenant login counts
psql "$TBPAM_URL" -c "
  SELECT tenant_id, count(*) FROM login_logs GROUP BY tenant_id;"

# Per-tenant command groups
psql "$TBPAM_URL" -c "
  SELECT tenant_id, count(*) FROM command_groups GROUP BY tenant_id;"

# Guac entities per tenant
psql "$TBPAM_URL" -c " 
  SELECT tenant_id, count(*) FROM tbpam_tenant_user_map GROUP BY tenant_id;"
```

---

## Rollback options

### Option A — turn off enforcement, keep all data

```sh
sed -i 's/^MULTITENANCY_ENFORCE=.*/MULTITENANCY_ENFORCE=false/' tbpam-backend/.env
pm2 reload tbpam-backend
```

Nothing is deleted. Re-enable later with no extra steps.

### Option B — delete one tenant

```sh
curl -s -X DELETE "http://<gateway-host>/api/v1/tenants/$ACME_ID" \
  -H "Authorization: Bearer $SUPERADMIN_TOKEN" | jq
# Sets status='deleted'; no hard DELETE
```

### Option C — full platform rollback (remove all tenancy DDL)

```sh
# Dry run first (always):
./scripts/multitenancy_rollback.sh \
  --gateway-db "$GATEWAY_URL" \
  --tbpam-db   "$TBPAM_URL" \
  --guac-api-url https://<tbpam-core> \
  --guac-admin-user guacadmin --guac-admin-password '****' \
  --backup-dir /var/backups/cybersio \
  --dry-run

# Real run (add --force if non-default tenants exist):
./scripts/multitenancy_rollback.sh \
  --gateway-db "$GATEWAY_URL" --tbpam-db "$TBPAM_URL" \
  --guac-api-url https://<tbpam-core> \
  --guac-admin-user guacadmin --guac-admin-password '****' \
  --backup-dir /var/backups/cybersio \
  --force
```

Backup JSON is always written before any destructive phase.

---

## Done checklist

- [ ] `SELECT count(*) FROM tenants;` returns ≥ 2
- [ ] `SELECT count(*) FROM tbpam_tenant_user_group_map WHERE is_tenant_root;` = number of tenants
- [ ] Alice sees only `acme` data; default-tenant user sees only default data; super-admin sees both
- [ ] Every new `login_logs` row has a non-null `tenant_id`
- [ ] `multitenancy_flip_preflight.sh` reported GREEN or understood YELLOW
- [ ] Flipping the flag back to `false` restores full visibility immediately (no data loss)
