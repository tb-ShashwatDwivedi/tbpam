# CyberSIO ↔ tbPAM User & Role Management

This document describes how user identity and roles are managed across **CyberSIO** (API Gateway / identity platform) and **tbPAM** (Privileged Access Management backend on Apache Guacamole).

---

## Overview

tbPAM and CyberSIO are separate systems that share a common user identity (username, password, email) but **do not share a single role model**. Sync is bidirectional for profile data (create, password, email, disable) and read-only for MFA; roles are owned by each platform independently.

```
┌─────────────────┐         HTTP (CYBERSIO_API_URL)          ┌─────────────────┐
│     tbPAM       │  ──────────────────────────────────────►  │   CyberSIO      │
│  (Guacamole)    │  POST/PUT/DELETE /api/internal/tbpam/... │  API Gateway    │
│                 │  ◄──────────────────────────────────────  │                 │
│                 │         GET user + token (login lookup)   │                 │
└────────┬────────┘                                           └────────┬────────┘
         │                                                             │
         │ PostgreSQL (Guacamole)                                      │ PostgreSQL (Gateway DB)
         │  guacamole_user, guacamole_system_permission                │  users (totp_enabled, email)
         └─────────────────────────────────────────────────────────────┘
```

| Concern | System of record | Notes |
|---------|------------------|-------|
| Username / password / email | Synced both ways | tbPAM pushes on create/update; CyberSIO pushes via internal endpoints |
| PAM session & asset access | tbPAM / Guacamole | Connections, groups, policies |
| Gateway login / SSO token | CyberSIO | Returned as `cybersioToken` on login when user exists |
| MFA (TOTP) | CyberSIO Gateway DB | tbPAM **reads** `users.totp_enabled`; does not write MFA state |
| PAM admin / audit role | Guacamole | `ADMINISTER` / `AUDIT` system permissions |
| Gateway app role | CyberSIO | e.g. `cyb.user` assigned at provision time |
| Clearance / analytics profile | tbPAM `user_profiles` | Enrichment for security analytics only |

---

## Configuration

| Variable | Purpose |
|----------|---------|
| `CYBERSIO_API_URL` | Base URL of the CyberSIO API Gateway (e.g. `https://192.168.0.20:5002`). **Unset = tbPAM-only mode** (no peer sync). |
| `CYBERSIO_API_GATEWAY_PGHOST` (+ `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGPORT`) | Read-only access to the CyberSIO Gateway PostgreSQL DB for MFA status and email lookup in user lists. |
| `TBPAM_CORE_API_ADMIN_USER` / `TBPAM_CORE_API_ADMIN_PASSWORD` | Service credentials tbPAM uses to call Guacamole on behalf of CyberSIO-initiated sync (`getAdminToken`). |
| `INTERNAL_SERVICE_SECRET` | HMAC secret for tenant provisioning (`/internal/tenant/provision`). Not used for the user-sync routes described below. |

When `CYBERSIO_API_URL` is not set, `isCybersioPeerConfigured()` is false and all CyberSIO sync steps are skipped.

---

## Role Models (Not Synced)

Roles are **not** replicated between systems. Understanding both models is required when administering users.

### tbPAM / Guacamole roles

PAM UI roles come from Guacamole **system permissions** (`guacamole_system_permission`):

| Guacamole permission | UI label | Effect |
|---------------------|----------|--------|
| `ADMINISTER` | Administrator | Full system bypass for asset access checks |
| `AUDIT` | Auditor | Audit-oriented access (no admin bypass) |
| *(none)* | User | Standard PAM user |

Resolved in `src/helpers/guacamoleSystemPermission.js` and surfaced on `GET /users` via a SQL join in `service.users()`.

The PAM UI applies role changes through Guacamole system-permission PATCH operations (`userSystemPermissions.js` on the frontend).

### CyberSIO roles

When tbPAM provisions a user in CyberSIO, it assigns a fixed gateway role:

```javascript
roles: ['cyb.user']
```

CyberSIO maintains its own RBAC for gateway features. Changing a user's CyberSIO roles is done in CyberSIO administration, not through tbPAM user APIs.

### Analytics enrichment (tbPAM-only)

`user_profiles` (clearance level, optional role override, status) is tbPAM-owned metadata used by the security analytics module (`analytics.service.js`). It does not sync to CyberSIO.

---

## Sync Mechanics

### Loop prevention

Every cross-system call sets a skip flag so the peer does not echo the change back:

| Direction | Flag on outbound request | Effect on receiver |
|-----------|-------------------------|-------------------|
| tbPAM → CyberSIO | `skipTbpamSync: true` | CyberSIO applies change locally only |
| CyberSIO → tbPAM | `skipCybersioSync: true` (service option) | tbPAM updates Guacamole only |

### Email canonicalization

Placeholder emails use the pattern `username@tbpam.local`. Resolution rules (`src/services/emailSync.js`):

1. A **real** email always wins over a placeholder.
2. If both sides have a real but different email, **tbPAM (Guacamole) wins** — that is what administrators edit in User Management.
3. On login, if Guacamole has a placeholder and CyberSIO has a real email, tbPAM may persist the canonical email back to Guacamole.

---

## Flows

### 1. Create user from tbPAM UI

**Entry:** `POST /v1/tbpam/users` → `service.createUser()`

```
Admin submits form
       │
       ▼
Validate email uniqueness (merged postgres + LDAP users)
       │
       ▼
CYBERSIO_API_URL set? ──no──► Create user in Guacamole only
       │
      yes
       ▼
provisionCybersioUserStrict()
  POST /api/internal/tbpam/users
  { username, password, email, first_name, last_name,
    roles: ['cyb.user'], user_active_status: true, skipTbpamSync: true }
       │
       ├── Peer error (4xx/5xx) ──► Block request, return error to UI
       ├── 409 (username exists) ──► Treat as OK, continue
       └── 2xx created ──► createdOnCybersio = true
       │
       ▼
Create user in Guacamole (POST to core API)
       │
       ├── Success ──► Audit log CREATE_USER
       └── Failure + createdOnCybersio ──► deleteCybersioUserStrict() (compensating delete)
```

Requirements for CyberSIO provision:

- Username, password, and a **real** email (not `username@tbpam.local`).
- CyberSIO license and password policy are enforced on the gateway side; failures block tbPAM user creation.

**Source:** `src/services/service.js` (`createUser`), `src/services/cybersioSyncService.js` (`provisionCybersioUserStrict`).

---

### 2. Update password or email from tbPAM UI

**Entry:** `PUT /v1/tbpam/users/:id` → `service.updateUser()`

```
Validate email uniqueness (excluding current user)
       │
       ▼
CYBERSIO_API_URL set and (password or real email changed)?
       │
      yes
       ▼
pushCybersioProfileStrict()
  PUT /api/internal/tbpam/users/:username
  { password?, email?, skipTbpamSync: true }
       │
       ├── 404 + password present ──► Fall back to provisionCybersioUserStrict (upsert)
       ├── Peer error ──► Block request
       └── Success
       │
       ▼
Update user in Guacamole
```

**Source:** `src/services/service.js` (`updateUser`), `src/services/cybersioSyncService.js` (`pushCybersioProfileStrict`).

---

### 3. Login (lookup only — no registration)

**Entry:** `GET /v1/tbpam/getAuthToken` → `service.getAuthToken()`

After Guacamole authentication succeeds:

1. Load Guacamole user detail for email.
2. `syncUserWithCybersio(username, password, guacamoleEmail)` — **GET only**, never creates a CyberSIO user.
3. Reconcile canonical email; optionally write real email back to Guacamole if it was a placeholder.
4. Attach `cybersioToken` to the login response when CyberSIO returns one.

Login-time sync is **non-fatal**: CyberSIO lookup failure does not block PAM login.

**Source:** `src/services/service.js` (auth block), `src/services/cybersioSyncService.js` (`syncUserWithCybersio`).

---

### 4. Create / update user from CyberSIO

CyberSIO pushes changes into tbPAM after committing locally. tbPAM uses its admin service account to write Guacamole.

| Route | Method | Handler |
|-------|--------|---------|
| `/v1/tbpam/users/cyb-update` | POST | `controller.updateCybersioUserByUsername` |
| `/v1/tbpam/users/create` | POST | `controller.createUserWithAdminToken` |
| `/v1/tbpam/users/by-username` | DELETE | `controller.deleteUserByUsername` |
| `/internal/users/upsert` | POST | `controller.upsertUserFromInternal` |
| `/internal/users/:username` | PUT | `controller.upsertUserFromInternal` |
| `/internal/users/by-username` | DELETE | `controller.deleteUserByUsername` |

These routes are registered **before** the `authenticate` middleware (service-to-service, no end-user session token).

**Upsert logic** (`service.updateCybersioUserByUsername`):

1. Resolve existing Guacamole user by username.
2. If missing and password provided → `createUser(..., { skipCybersioSync: true })`.
3. Merge payload (password, email, `disabled`, attributes) into Guacamole update.
4. Call `updateUser(..., { skipCybersioSync: true })` to avoid echoing back to CyberSIO.

**Source:** `src/services/service.js` (`updateCybersioUserByUsername`, `createUserWithAdminToken`, `deleteUserByUsername`), `src/routes/index.route.js`, `src/routes/internal.route.js`.

> **Note:** If CyberSIO is down when a user is created in the CyberSIO UI, the gateway may queue the sync (`tbpam_sync_queue`) and retry — that queue lives on the CyberSIO side, not in tbPAM.

---

### 5. List users (merged view)

**Entry:** `GET /v1/tbpam/users` → `service.users()`

1. Merge postgres and LDAP Guacamole users.
2. Attach PAM role from `guacamole_system_permission` (`Administrator` / `Auditor` / `User`).
3. Load CyberSIO emails from Gateway DB (`queryCybersio` on `users` table).
4. Apply canonical email resolution for display.

MFA for analytics dashboards is loaded separately via `fetchCybersioMfaByUsername()` in `analytics.service.js`.

---

## CyberSIO API Contract (tbPAM as client)

tbPAM calls these CyberSIO internal endpoints (`src/services/cybersioInternalClient.js`):

| Method | Path | Used for |
|--------|------|----------|
| `POST` | `/api/internal/tbpam/users` | Provision new user |
| `PUT` | `/api/internal/tbpam/users/:username` | Update password / email |
| `GET` | `/api/internal/tbpam/users/:username` | Login lookup, email reconcile |
| `DELETE` | `/api/internal/tbpam/users/:username` | Compensating delete after failed Guacamole create |

All mutating requests include `skipTbpamSync: true`.

---

## Key Source Files

| File | Responsibility |
|------|----------------|
| `src/services/cybersioSyncService.js` | CyberSIO peer API: provision, push, delete, login lookup |
| `src/services/cybersioInternalClient.js` | HTTP client to `CYBERSIO_API_URL` |
| `src/services/emailSync.js` | Placeholder detection and canonical email resolution |
| `src/services/service.js` | User CRUD orchestration, login sync, merged user list |
| `src/helpers/guacamoleSystemPermission.js` | PAM ADMINISTER / AUDIT resolution |
| `src/services/analytics.service.js` | MFA overlay from Gateway DB, `user_profiles` enrichment |
| `src/config/db.js` | `queryCybersio()` — Gateway DB connection pool |
| `src/routes/index.route.js` | Public + service-to-service user routes |
| `src/routes/internal.route.js` | `/internal/users/*` upsert/delete for gateway |

---

## Operational Notes

- **tbPAM-only mode:** Leave `CYBERSIO_API_URL` unset. User management works entirely through Guacamole with no gateway sync.
- **Partial config:** `CYBERSIO_API_URL` enables write sync; `CYBERSIO_API_GATEWAY_PGHOST` enables read-only MFA/email enrichment. Both can be configured independently.
- **Delete user:** `service.deleteUser()` removes the user from Guacamole only. There is no automatic CyberSIO delete on tbPAM-initiated user deletion in the current implementation.
- **Design reference:** High-level sync contract is also summarized in `docs/superpowers/specs/2026-09-05-cybersio-tbpam-user-sync-design.md`.

---

## Quick Reference Diagram

```
                    CREATE / UPDATE / DELETE
CyberSIO UI ──────────────────────────────────────► tbPAM (/users/cyb-update, /internal/users/*)
         skipCybersioSync on tbPAM side

tbPAM UI ─────────────────────────────────────────► CyberSIO (/api/internal/tbpam/users)
         skipTbpamSync on CyberSIO side

LOGIN:  tbPAM auth (Guacamole) ──► GET CyberSIO user (lookup + token only, no create)

ROLES:  CyberSIO roles (cyb.*)     ≠     Guacamole roles (ADMINISTER / AUDIT)
        Managed in CyberSIO               Managed in tbPAM User Management UI
```
