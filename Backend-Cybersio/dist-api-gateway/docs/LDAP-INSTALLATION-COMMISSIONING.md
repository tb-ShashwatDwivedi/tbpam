# CyberSIO LDAP — Installation & Commissioning (I&C) Guide

| Field | Value |
|-------|-------|
| **Product** | CyberSIO API Gateway |
| **Component** | Active Directory / LDAP authentication & directory sync |
| **Document type** | Installation & Commissioning (I&C) |
| **Version** | 1.0 |
| **Last updated** | 2026-06-29 |

---

## 1. Purpose

This document describes how to install, configure, verify, and hand over LDAP/Active Directory integration for CyberSIO. It is intended for:

- **Deployment / DevOps engineers** — network, `.env`, service restart, smoke tests
- **AD / Identity administrators** — service account, permissions, group design
- **SOC / platform administrators** — role mapping, user sync, login validation

LDAP configuration is **environment-variable only** (never stored in PostgreSQL). All LDAP settings live in the API Gateway `.env` file on the gateway host.

---

## 2. Scope

| In scope | Out of scope |
|----------|--------------|
| LDAP/AD login via `POST /api/auth/login` | Keycloak / TB IAM SSO (`/api/auth/sso/tbiam/*`) |
| Multi-provider AD (forest / regional DCs) | OpenLDAP schema customization beyond filters |
| Scheduled & on-demand user/group sync | PAM / Guacamole TOTP (`guacTotp`) setup |
| Role assignment (default or AD group mapping) | RBAC role creation UI (uses existing platform roles) |

**Service:** `Backend/dist-api-gateway` (CyberSIO API Gateway)

---

## 3. Architecture overview

```mermaid
flowchart LR
  subgraph Client
    UI[CyberSIO UI]
  end
  subgraph Gateway["API Gateway"]
    Auth["/api/auth/login"]
    LdapAPI["/api/v1/ldap/*"]
    SyncJob[LDAP_SYNC_CRON job]
  end
  subgraph Directory
    AD[(Active Directory)]
  end
  subgraph Data
    PG[(PostgreSQL)]
  end
  UI --> Auth
  UI --> LdapAPI
  Auth --> AD
  LdapAPI --> AD
  SyncJob --> AD
  Auth --> PG
  LdapAPI --> PG
  SyncJob --> PG
```

### Authentication modes

| Mode | `LDAP_AUTH_MODE` | Behaviour |
|------|------------------|-----------|
| **Service** (default) | `service` | Gateway binds with a **read-only service account**, searches for the user, then validates the user password with a second bind on the user DN. Required for sync. |
| **Direct** | `direct` | Gateway binds directly as `username@domain` or `DOMAIN\username`. No service account needed for login only. Sync still requires service bind. |

If service bind fails with AD subcodes **52e** or **775**, the gateway may automatically fall back to direct bind when `LDAP_USER_DOMAIN` is set.

### Data flow at login

1. Client calls `GET /api/auth/ldap-providers` (optional — populates AD dropdown).
2. Client posts credentials to `POST /api/auth/login` with `useLdap: true`.
3. Gateway resolves provider (`ldapProviderId` or email domain → `loginDomains`).
4. Gateway queries AD, validates password, maps attributes, provisions/updates user in PostgreSQL.
5. Gateway returns JWT access token (same as local login).

---

## 4. Prerequisites

### 4.1 Platform prerequisites

| Item | Requirement |
|------|-------------|
| API Gateway | Deployed and reachable from client browsers |
| PostgreSQL | Gateway DB migrated; `users`, `roles`, `role_groups` tables available |
| JWT | `JWT_SECRET` (and refresh secrets if used) configured in `.env` |
| Node.js | Gateway runtime per `package.json` (for CLI diagnostics) |

### 4.2 Active Directory prerequisites

Request the following from the customer AD team **before** commissioning:

| # | AD deliverable | Notes |
|---|----------------|-------|
| 1 | **Domain Controller hostname/IP** | FQDN preferred (e.g. `dc01.corp.example.com`) |
| 2 | **LDAP port** | `389` (LDAP) or `636` (LDAPS) |
| 3 | **Base DN** | e.g. `DC=corp,DC=example,DC=com` |
| 4 | **User search base** | e.g. `CN=Users,DC=corp,DC=example,DC=com` or OU path |
| 5 | **Group search base** | e.g. `OU=Groups,DC=corp,DC=example,DC=com` (for sync) |
| 6 | **Service account** | Dedicated read-only account; UPN (`reader@corp.example.com`) or DN |
| 7 | **Service account password** | Stored only in `.env` or secret manager — never in DB |
| 8 | **UPN suffix / email domain** | For login identity and synthetic email when `mail` is empty |
| 9 | **SOC AD groups** (optional) | If using group→role mapping |
| 10 | **Firewall rule** | Gateway host → DC on TCP 389 or 636 |

### 4.3 Service account permissions (minimum)

The bind account needs **read** access to:

- User objects under `LDAP_USER_SEARCH_BASE`
- `memberOf`, `sAMAccountName`, `userPrincipalName`, `mail`, `proxyAddresses`, `cn`, `department`, `title`, `userAccountControl`
- Group objects under `LDAP_GROUP_SEARCH_BASE` (if group sync or role mapping is enabled)

The account does **not** need write access to AD.

### 4.4 Network requirements

| Source | Destination | Port | Protocol |
|--------|-------------|------|----------|
| API Gateway host | Domain Controller(s) | 389 | LDAP |
| API Gateway host | Domain Controller(s) | 636 | LDAPS (recommended for production) |

Verify from the **gateway host** (not your laptop):

```bash
# Replace with customer DC and port
nc -zv dc01.corp.example.com 389
# or for LDAPS:
nc -zv dc01.corp.example.com 636
```

---

## 5. Installation

### 5.1 Locate configuration file

On the gateway server:

```
Backend/dist-api-gateway/.env
```

Copy from template if needed:

```bash
cp .env.example .env
```

### 5.2 Choose configuration model

#### Option A — Single Active Directory (legacy flat variables)

Use when one AD forest/domain serves all users.

#### Option B — Multiple Active Directory providers (`LDAP_CONFIGS`)

Use when users log in against regional or subsidiary domains. Each entry gets an `id` (or auto-slug from `name`) and `loginDomains` for automatic provider resolution.

---

## 6. Configuration reference

### 6.1 Single AD — example `.env`

```env
# --- LDAP server ---
LDAP_URL=ldap://dc01.corp.example.com:389
# Production: LDAP_URL=ldaps://dc01.corp.example.com:636

# Service account (use UPN or DN, not both required)
LDAP_BIND_UPN=cybersio-ldap@corp.example.com
LDAP_BIND_PASSWORD=<secret>
# LDAP_BIND_DN=CN=cybersio-ldap,CN=Users,DC=corp,DC=example,DC=com

# Directory structure
LDAP_BASE_DN=DC=corp,DC=example,DC=com
LDAP_USER_SEARCH_BASE=CN=Users,DC=corp,DC=example,DC=com
LDAP_GROUP_SEARCH_BASE=OU=Security Groups,DC=corp,DC=example,DC=com

# Login / search
LDAP_USER_FILTER=(sAMAccountName={{username}})
LDAP_USER_DOMAIN=corp.example.com
LDAP_EMAIL_DOMAIN=corp.example.com

# Connection
LDAP_TIMEOUT=5000
LDAP_SSL_VALIDATE=true

# Roles
LDAP_DEFAULT_ROLE=user
LDAP_USE_GROUP_ROLE_MAPPING=false

# Optional scheduled sync (every 6 hours)
# LDAP_SYNC_CRON=0 */6 * * *

# Required for tokens
JWT_SECRET=<production-secret>
```

### 6.2 Multiple AD — `LDAP_CONFIGS` example

Single-line JSON array in `.env`:

```env
LDAP_CONFIGS=[{"id":"india-ad","name":"India AD","url":"ldap://192.168.1.10:389","bindDN":"ldap-reader@india.company.com","bindPasswordEnv":"LDAP_BIND_PASSWORD_INDIA_AD","searchBase":"DC=india,DC=company,DC=com","userFilter":"(sAMAccountName={{username}})","loginDomains":["india.company.com"],"userDomain":"india.company.com"},{"id":"us-ad","name":"US AD","url":"ldap://192.168.2.10:389","bindDN":"ldap-reader@us.company.com","bindPasswordEnv":"LDAP_BIND_PASSWORD_US_AD","searchBase":"DC=us,DC=company,DC=com","userFilter":"(sAMAccountName={{username}})","loginDomains":["us.company.com"],"userDomain":"us.company.com"}]

LDAP_BIND_PASSWORD_INDIA_AD=<secret>
LDAP_BIND_PASSWORD_US_AD=<secret>
```

> **Tip:** Prefer `bindPasswordEnv` over inline `bindPassword` so passwords are not embedded in JSON.

Alias variable: `LDAP_PROVIDERS` (same format).

### 6.3 Environment variable reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LDAP_URL` | Yes* | — | `ldap://host:389` or `ldaps://host:636` |
| `LDAP_BIND_UPN` | Yes* | — | Service account UPN (`user@domain.com`) |
| `LDAP_BIND_DN` | Alt* | — | Service account DN (if not using UPN) |
| `LDAP_BIND_PASSWORD` | Yes* | — | Service account password |
| `LDAP_PASSWORD` | No | — | Legacy alias for bind password |
| `LDAP_BASE_DN` | Yes | — | Root search base |
| `LDAP_USER_SEARCH_BASE` | Yes | — | OU/CN where users are searched |
| `LDAP_GROUP_SEARCH_BASE` | Sync | `baseDn` | Where groups are synced from |
| `LDAP_USER_FILTER` | No | `(sAMAccountName={{username}})` | Login search filter; `{{username}}` is escaped |
| `LDAP_GROUP_FILTER` | No | `(objectClass=group)` | Group filter |
| `LDAP_USER_SYNC_FILTER` | No | `(&(objectClass=user)(objectCategory=person))` | Bulk user sync filter |
| `LDAP_GROUP_SYNC_FILTER` | No | `(objectClass=group)` | Bulk group sync filter |
| `LDAP_AUTH_MODE` | No | `service` | `service` or `direct` |
| `LDAP_USER_DOMAIN` | Direct / fallback | — | Appends `@domain` to short usernames |
| `LDAP_NETBIOS_DOMAIN` | Alt | — | `DOMAIN\username` format |
| `LDAP_EMAIL_DOMAIN` | Recommended | — | Synthetic email if AD has no `mail` |
| `LDAP_LOGIN_DOMAINS` | Multi | — | Comma-separated domains (single-AD mode) |
| `LDAP_TIMEOUT` | No | `5000` | Connect/search timeout (ms) |
| `LDAP_SSL_VALIDATE` | No | `true` | `false` only for lab/self-signed certs |
| `LDAP_DEFAULT_ROLE` | No | `user` | Platform role when group mapping off |
| `LDAP_USE_GROUP_ROLE_MAPPING` | No | `false` | Enable AD group → role mapping |
| `LDAP_ROLE_MAPPING` | If mapping | `{}` | JSON: `{"AD_Group_CN":"Platform Role"}` |
| `LDAP_ROLE_PRIORITY` | No | see below | Comma list; highest priority wins |
| `LDAP_SYNC_CRON` | No | — | Cron expression for scheduled sync |
| `LDAP_SEARCH_SIZE_LIMIT` | No | `5000` | Max LDAP entries per search |
| `LDAP_CONFIGS` | Multi | — | JSON array of provider definitions |
| `LDAP_BIND_PASSWORD_<ID>` | Multi | — | Per-provider password (`india-ad` → `LDAP_BIND_PASSWORD_INDIA_AD`) |

\* Required for single-AD mode when `LDAP_CONFIGS` is not set.

**Default role priority** (when multiple AD groups map to roles):

`super_admin` → `admin` → `Admin` → `SOC Manager` → `L2 Analyst` → `L1 Analyst` → `user`

### 6.4 TLS / LDAPS

| Environment | `LDAP_URL` | `LDAP_SSL_VALIDATE` |
|-------------|------------|---------------------|
| Lab (self-signed) | `ldaps://dc:636` | `false` |
| Production | `ldaps://dc:636` | `true` (CA-trusted cert on DC) |

Plain `ldap://` on port 389 is acceptable only on trusted internal networks; prefer LDAPS for production.

### 6.5 Role mapping (optional)

**Simple setup (recommended initially):**

```env
LDAP_DEFAULT_ROLE=user
LDAP_USE_GROUP_ROLE_MAPPING=false
```

All AD users receive the `user` role (or whatever `LDAP_DEFAULT_ROLE` is set to).

**Group-based roles:**

```env
LDAP_USE_GROUP_ROLE_MAPPING=true
LDAP_ROLE_MAPPING={"SOC_Admins":"Admin","SOC_L1":"L1 Analyst","SOC_L2":"L2 Analyst"}
LDAP_ROLE_PRIORITY=super_admin,admin,Admin,SOC Manager,L2 Analyst,L1 Analyst,user
```

Platform role names must already exist in CyberSIO RBAC. Run **group sync** before user sync when using mapping:

1. `POST /api/v1/ldap/sync-groups`
2. `POST /api/v1/ldap/sync-users`

---

## 7. Deployment steps

| Step | Action | Owner |
|------|--------|-------|
| 1 | Confirm network connectivity gateway → DC | DevOps |
| 2 | Obtain AD service account and DNs from customer | AD Admin |
| 3 | Edit `.env` with LDAP variables | DevOps |
| 4 | Set `JWT_SECRET` and related auth secrets | DevOps |
| 5 | Restart API Gateway | DevOps |
| 6 | Run commissioning tests (Section 8) | DevOps + SOC Admin |
| 7 | Complete sign-off checklist (Section 11) | All |

**Restart gateway** after any `.env` change:

```bash
# Docker example
docker compose restart api-gateway

# PM2 / systemd — use your process manager
```

LDAP config is cached at process start. A restart is required after editing LDAP variables.

---

## 8. Commissioning & verification

### 8.1 Phase 1 — Service account bind (CLI)

On the gateway host:

```bash
cd Backend/dist-api-gateway
npm run ldap:diagnose
```

**Expected output:**

```
LDAP_URL: ldap://dc01.corp.example.com:389
Testing service-account bind (password from LDAP_BIND_PASSWORD)...

[OK]   LDAP_BIND_UPN: cybersio-ldap@corp.example.com
```

| Result | Action |
|--------|--------|
| `[OK]` | Proceed to Phase 2 |
| `52e` | Invalid bind identity or password — verify with AD admin |
| Connection timeout | Check firewall, DNS, `LDAP_URL`, `LDAP_TIMEOUT` |
| Certificate error | Set `LDAP_SSL_VALIDATE=false` (lab) or install CA trust (prod) |

### 8.2 Phase 2 — LDAP status (no auth)

```bash
curl -s http://<gateway-host>/api/auth/ldap-status | jq
```

**Expected:**

```json
{
  "success": true,
  "ldap": {
    "enabled": true,
    "multiProvider": false,
    "providers": [
      {
        "id": "default",
        "name": "Default LDAP",
        "authMode": "service",
        "defaultRole": "user",
        "useGroupRoleMapping": false,
        "hasRoleMapping": false,
        "loginDomains": ["corp.example.com"],
        "url": "ldap://dc01.corp.example.com:389"
      }
    ]
  }
}
```

### 8.3 Phase 3 — Provider list (login UI)

```bash
curl -s http://<gateway-host>/api/auth/ldap-providers | jq
```

Use returned `id` as `ldapProviderId` when `multiProvider` is `true`.

### 8.4 Phase 4 — Connection test (authenticated admin)

Obtain an admin JWT (local admin account), then:

```bash
curl -s -X POST http://<gateway-host>/api/v1/ldap/test-connection \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"ldapProviderId":"default"}' | jq
```

For single provider, `ldapProviderId` may be omitted.

**Expected:**

```json
{
  "success": true,
  "message": "LDAP connection successful",
  "details": {
    "ldapProviderId": "default",
    "url": "ldap://...",
    "baseDn": "DC=...",
    "userSearchBase": "CN=Users,...",
    "latencyMs": 42
  }
}
```

### 8.5 Phase 5 — AD user login

```bash
curl -s -X POST http://<gateway-host>/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "useLdap": true,
    "username": "jdoe",
    "password": "<ad-password>",
    "ldapProviderId": "default"
  }' | jq
```

| Field | Notes |
|-------|-------|
| `useLdap` | Must be `true` |
| `username` | `sAMAccountName` or `user@domain.com` |
| `ldapProviderId` | Required when multiple providers configured |
| `email` | Optional; helps resolve provider by domain |

**Success:** HTTP 200 with `accessToken` / user object.

**Common errors:**

| HTTP | Code / message | Cause |
|------|----------------|-------|
| 401 | Invalid username or password | Wrong password or user not in search base |
| 403 | Account disabled / locked | AD `userAccountControl` or lockout (775) |
| 400 | `LDAP_PROVIDER_REQUIRED` | Multiple ADs; missing `ldapProviderId` |
| 503 | `LDAP_NOT_CONFIGURED` | Missing or incomplete `.env` |
| 409 | Multiple directory accounts | Broaden `LDAP_USER_FILTER` |

### 8.6 Phase 6 — Directory sync (optional)

```bash
# Sync groups first (if role mapping enabled)
curl -s -X POST http://<gateway-host>/api/v1/ldap/sync-groups \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"triggeredBy":"ic-commissioning"}' | jq

# Sync users
curl -s -X POST http://<gateway-host>/api/v1/ldap/sync-users \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{"triggeredBy":"ic-commissioning"}' | jq
```

Verify users appear in CyberSIO admin UI with correct roles and `ldap_provider_id` / `ldap_dn` populated.

### 8.7 Phase 7 — Scheduled sync (optional)

Enable in `.env`:

```env
LDAP_SYNC_CRON=0 */6 * * *
```

Restart gateway. Confirm in logs:

```
LDAP sync cron job registered
```

---

## 9. API reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/auth/ldap-providers` | None | Login dropdown provider list |
| `GET` | `/api/auth/ldap-status` | None | Configuration summary (no secrets) |
| `POST` | `/api/auth/login` | None | Login; set `useLdap: true` |
| `POST` | `/api/v1/ldap/test-connection` | Bearer JWT | Test service bind + base DN reachability |
| `POST` | `/api/v1/ldap/sync-users` | Bearer JWT | Import/update users from AD |
| `POST` | `/api/v1/ldap/sync-groups` | Bearer JWT | Import AD groups + role mappings |

**Sync request body (optional):**

```json
{
  "ldapProviderId": "india-ad",
  "triggeredBy": "admin-username"
}
```

---

## 10. Attribute mapping

| Active Directory attribute | CyberSIO field |
|---------------------------|----------------|
| `sAMAccountName` | `user_name` |
| `mail` / `userPrincipalName` / `proxyAddresses` | `user_email` |
| `cn` | `first_name`, `last_name` |
| `department` | `department` |
| `title` | `designation` |
| `memberOf` | Groups / role resolution |
| `dn` | `ldap_dn` |
| `userAccountControl` | Account enabled/disabled |

If `mail` is empty, email is synthesized as `username@LDAP_EMAIL_DOMAIN`.

---

## 11. Commissioning sign-off checklist

| # | Test | Pass | Fail | Remarks |
|---|------|------|------|---------|
| 1 | Network: gateway → DC port open | ☐ | ☐ | |
| 2 | `npm run ldap:diagnose` succeeds | ☐ | ☐ | |
| 3 | `GET /api/auth/ldap-status` → `enabled: true` | ☐ | ☐ | |
| 4 | `POST /api/v1/ldap/test-connection` succeeds | ☐ | ☐ | |
| 5 | Test AD user login returns JWT | ☐ | ☐ | User: ________ |
| 6 | Disabled AD user cannot login | ☐ | ☐ | |
| 7 | User provisioned in PostgreSQL with `ldap_dn` | ☐ | ☐ | |
| 8 | Role assignment correct (default or group map) | ☐ | ☐ | |
| 9 | User sync completed (if used) | ☐ | ☐ | |
| 10 | Group sync completed (if role mapping) | ☐ | ☐ | |
| 11 | `LDAP_SSL_VALIDATE=true` in production | ☐ | ☐ | N/A for lab |
| 12 | Bind password not in source control | ☐ | ☐ | |

**Sign-off**

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Deployment Engineer | | | |
| AD Administrator | | | |
| Customer SOC Lead | | | |

---

## 12. Troubleshooting

### 12.1 Active Directory bind subcodes

| AD code | Meaning | Resolution |
|---------|---------|------------|
| `525` | User not found | Check bind UPN/DN |
| `52e` | Invalid credentials | Reset service account password |
| `530` | Logon time restriction | AD account policy |
| `531` | Workstation restriction | Allow gateway host or remove restriction |
| `532` | Password expired | Reset service account password |
| `533` | Account disabled | Enable account in AD |
| `701` | Account expired | Extend account in AD |
| `773` | Must change password | Reset password |
| `775` | Account locked | Unlock in AD; gateway may fallback to direct bind |

### 12.2 Common issues

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `LDAP is not configured` | No `LDAP_URL` or empty `LDAP_CONFIGS` | Add config; restart gateway |
| `LDAP provider "x" not found` | Wrong `ldapProviderId` | Match id from `/api/auth/ldap-providers` |
| Login works; sync fails | Service bind missing | Ensure `LDAP_BIND_PASSWORD` set |
| Users sync but no email | No `mail` in AD | Set `LDAP_EMAIL_DOMAIN` |
| Wrong role after login | Group mapping off | Set `LDAP_USE_GROUP_ROLE_MAPPING=true` and mapping JSON |
| Timeout errors | Network or slow DC | Increase `LDAP_TIMEOUT`; check firewall |
| TLS handshake failed | Untrusted cert | `LDAP_SSL_VALIDATE=false` (lab) or trust CA |

### 12.3 Logs

Gateway logs LDAP events via Winston. Search for:

- `LDAP login successful`
- `LDAP login failed`
- `LDAP service account bind failed`
- `LDAP user sync finished`
- `Scheduled LDAP sync`

### 12.4 Manual LDAP test (reference)

Compare with `ldapsearch` from the gateway host:

```bash
ldapsearch -x -H ldap://dc01.corp.example.com:389 \
  -D "cybersio-ldap@corp.example.com" -W \
  -b "CN=Users,DC=corp,DC=example,DC=com" \
  "(sAMAccountName=jdoe)" sAMAccountName mail memberOf
```

---

## 13. Security notes

1. **Never commit** `.env` or bind passwords to git.
2. Use **dedicated read-only** service accounts per environment.
3. Prefer **LDAPS** (`ldaps://`) and `LDAP_SSL_VALIDATE=true` in production.
4. Store secrets in a vault or orchestrator secrets (Kubernetes secrets, etc.) and inject at runtime.
5. For multi-provider setups, use `bindPasswordEnv` instead of inline passwords in `LDAP_CONFIGS`.
6. LDAP admin/sync APIs require a valid **Bearer JWT** — restrict admin accounts accordingly.
7. User passwords are validated against AD and are **not stored** by the gateway.

---

## 14. Rollback

To disable LDAP without removing configuration:

1. Comment out `LDAP_URL` or `LDAP_CONFIGS` in `.env`.
2. Restart API Gateway.
3. `GET /api/auth/ldap-status` should return `enabled: false`.
4. Users with existing local passwords can still use local login (`useLdap` omitted or `false`).

Existing LDAP-provisioned users remain in PostgreSQL but cannot authenticate via AD until LDAP is re-enabled.

---

## 15. Related files

| Path | Purpose |
|------|---------|
| `src/ldap/config.js` | Provider loading, env parsing |
| `src/ldap/connectionManager.js` | Bind, search, connection test |
| `src/services/ldap/ldapAuthService.js` | Login flow |
| `src/services/ldap/ldapSyncService.js` | User/group sync |
| `src/jobs/ldapSyncJob.js` | Cron scheduler |
| `scripts/ldap-diagnose.js` | CLI bind test |
| `.env.example` | Template variables |

---

## 16. Document revision history

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-29 | CyberSIO | Initial I&C guide |
