# PAM Session Gateway — Target Design

## Goals

1. **tbCyberSIO** owns identity, authentication, RBAC, effective permissions, tenant context.  
2. **tbPAM backend** owns assets, policies, vault brokering, session lifecycle, audit metadata, command-event correlation, recording metadata, monitoring.  
3. **Session Gateway** validates authorization, builds Guacamole protocol configuration, opens tunnels to **existing customized guacd**, exposes HTTP/WebSocket transport, binds **PAM session ID**.  
4. **Do not** expose Guacamole `authToken` as the long-lived portal identity or pass target credentials to the browser.

---

## Feasibility

**Yes.** The repository already contains:

- Full **Guacamole 1.6.0** Java tunnel stack (`guacamole-common`, `TunnelRequestService`, `RestrictedGuacamoleHTTPTunnelServlet`).
- **Extension override pattern** (sftp-scan-gate, pam session patches).
- **auth-json** source for encrypted ephemeral grants.
- **Prebuilt guacd** with DB Shell and command monitoring independent of Guacamole REST.

TinyFish MCP was **unavailable**; API shapes verified against [GuacamoleHTTPTunnelServlet 1.6.0](https://guacamole.apache.org/doc/guacamole-common/org/apache/guacamole/servlet/GuacamoleHTTPTunnelServlet.html) and in-tree sources.

---

## Recommended placement: **Option A — In-process gateway** (primary)

Integrate the gateway into the **existing Tomcat / tbPAM WAR** as a new bounded module that:

- Adds **PAM-only servlets/filters** (or REST resources) that accept **CyberSIO-backed session grants**.
- Reuses `TunnelRequestService` / `ConfiguredGuacamoleSocket` / existing WebSocket endpoints.
- Keeps **sftp-scan-gate**, **vault JAR**, and **stream overrides** in the **same classloader**.

### Why Option A (evidence)

| Factor | In-process | Separate service |
|--------|------------|------------------|
| sftp-scan-gate class overrides | Works today | Must reimplement or shade entire Guacamole REST |
| Vault `VaultCredentialAuthenticationProvider` | Loaded as extension | Duplicate broker integration |
| Custom JDBC live monitoring hooks | Same JVM as tunnels | Hard to share |
| Deployment | Single `tbpam-core` image | +1 service, +1 TLS surface |
| Risk | Lower incremental change | Higher parity risk |

### Option B — Separate gateway service (secondary)

A standalone Java (or Node) service using **only** `guacamole-common`:

- Implements `GuacamoleHTTPTunnelServlet` subclass + WS endpoint.
- Talks to **same guacd** (network).
- Proxies **stream APIs** for SFTP or duplicates scan logic.

**Use when:** Team needs hard network isolation between management UI and transport, or independent horizontal scaling of tunnels **and** accepts replicating sftp-scan-gate + vault injection.

**HA cost:** Tunnel session map + hold store + recording paths still need shared state.

---

## Proposed architecture (Option A)

```mermaid
flowchart TB
  subgraph Browser
    PUI[tbPAM UI]
    GJS[Guacamole JS client in core WAR]
  end
  subgraph IAM
    CY[CyberSIO Auth V2]
  end
  subgraph PAM_BE[tbPAM Backend]
    SESS[PAM Session API]
    VAULT[Vault broker]
    META[Session metadata DB]
  end
  subgraph CORE[tbpam-core Tomcat]
    GW[PAM Session Gateway module]
    TUN[Tunnel servlets / WS]
    EXT[Extensions: vault, sftp-scan, dbshell]
  end
  subgraph GUACD[Custom guacd]
    PLUG[ssh / dbshell / rdp / vnc]
  end

  PUI -->|Bearer JWT| CY
  PUI -->|Bearer JWT| SESS
  SESS --> CY
  SESS --> VAULT
  SESS --> META
  SESS -->|short-lived launch grant| PUI
  PUI --> GJS
  GJS -->|tunnel + grant| GW
  GW --> TUN --> GUACD
  EXT --> TUN
  PLUG --> META
```

---

## Identifier model (strict separation)

| Identifier | Owner | Lifetime | Purpose |
|------------|-------|----------|---------|
| CyberSIO access token | IAM | JWT TTL | PAM API auth |
| **PAM session ID** | tbPAM backend | Session duration | Audit, policy, correlation |
| **Launch grant** | Gateway | Single use, minutes | Authorize one tunnel connect |
| **tunnelSessionToken** | HTTP servlet | HTTP tunnel tab | Transport routing ([Guacamole 1.6.0](https://guacamole.apache.org/doc/guacamole-common/org/apache/guacamole/servlet/GuacamoleHTTPTunnelServlet.html)) |
| Tunnel UUID | Guacamole protocol | While tunnel open | Stream API, client internal |
| Guacamole `authToken` | *Legacy* | **Retire** for portal | Today used everywhere |

**Rule:** `tunnelSessionToken` / tunnel UUID ≠ identity. Browser may hold transport handles only behind gateway checks.

---

## Authorization model

### Server-side flow

1. User calls tbPAM `POST /sessions` (name aligns with existing conventions) with CyberSIO JWT.
2. Backend validates JWT (or introspection), loads **effective permissions** (`/v2/api/auth/me` or effective-permissions endpoint).
3. Backend checks asset policy, approvals, threat intel (existing logic).
4. Backend creates **pam_sessions** row: `{ id, tenant_id, user_id, asset_id, protocol, status, core_id, guacd_node, ... }`.
5. Backend returns **`launch_grant`** (signed, encrypted) + **core URL** + **client path** — not target password.
6. Browser opens Guacamole client with `grant` query param (not raw JDBC token).
7. Gateway verifies grant signature, tenant, asset, expiry, one-time use → builds `Credentials` + connection parameters → `createTunnel`.
8. Gateway records tunnel UUID on `pam_sessions` row.

### Launch grant (design)

- HMAC or AES-GCM payload (reuse **auth-json crypto patterns** — source in `guacamole-auth-json`).
- Claims: `pam_session_id`, `tenant_id`, `user_sub`, `asset_id`, `connection_id` (transitional), `exp`, `jti`, `purpose: tunnel`.
- Validated in gateway filter **before** `AuthenticationService` runs.

### CyberSIO contract usage (verified)

- Permission checks: strings like `tbpam.command_monitoring.read` (see `navPermissions.js` + auth-v2 catalog).
- Backend: `pamPermission.js` → `/v2/api/users/effective-permissions?username=`.

---

## Tunnel transport

- Keep **HTTP** and **WebSocket** tunnels (`RestrictedGuacamoleHTTPTunnelServlet`, WebSocket module).
- Replace token query param on connect with **grant** mapped to internal `AuthenticatedUser` **synthetic principal** (`pam-gateway@tenant`) that:
  - Does **not** expose JDBC admin APIs.
  - Delegates connection config load to **PAM connection resolver** (initially still `guacamole_connection` row; later PAM catalog).

**Key class:** `TunnelRequestService.createTunnel` — today calls `authenticationService.getAuthenticatedUser(token)`; gateway should inject user from grant instead.

---

## Session lifecycle

```mermaid
stateDiagram-v2
  [*] --> Requested: POST /sessions
  Requested --> Authorized: policy OK
  Authorized --> Active: tunnel OPEN
  Active --> Active: heartbeat
  Active --> Disconnected: client close
  Active --> Terminated: admin kill
  Disconnected --> Closed: recording flush
  Terminated --> Closed: cleanup
  Closed --> [*]
```

- **Terminate:** tbPAM backend publishes terminate to owning core (existing patterns in pam-session-terminate + activeConnections poll).
- **Ownership:** Store `core_id` + `tunnel_uuid` on `pam_sessions` (partially present via frontend `GUAC_PAM_TUNNEL_UUID`).
- **Cross-node terminate:** Requires registry (Redis or DB pubsub) — today relies on Guacamole REST `activeConnections` on same core.

---

## API surface (consolidate with existing)

Prefer extending tbPAM backend rather than duplicating Guacamole paths.

| Operation | Suggested | Existing overlap |
|-----------|-----------|------------------|
| Create session | `POST /v1/tbpam/sessions` | Asset connect flows |
| Tunnel bootstrap | `POST .../sessions/{id}/tunnel` | Replaces token handoff |
| Terminate | `POST .../sessions/{id}/terminate` | Partial UX in pam-session-terminate |
| Monitor | `GET .../sessions/{id}/monitor` | `service.js` sharing profile flow |
| Recording | `GET .../sessions/{id}/recording` | History + player URLs |
| Files | `.../files/*` | Scanner APIs exist |

Gateway-internal endpoints (Tomcat) may mirror Guacamole `/tunnel` with different auth parameter.

---

## Data model (PAM-owned additions)

**pam_sessions** (new or evolve from connection history):

- `id` (UUID)  
- `tenant_id`, `user_id`, `cybersio_sub`  
- `asset_id`, `protocol`, `target_host` (non-secret)  
- `status`, `started_at`, `ended_at`  
- `core_id`, `tunnel_uuid`, `tunnel_session_token_hash` (optional)  
- `recording_id`, `recording_paths[]`  
- `launch_grant_jti` (replay prevention)  

**command_logs** (existing): add nullable `pam_session_id`, `tenant_id` via connection parameters consumed by native logger when provable.

**recording_metadata** (new): maps `recording_id` → storage path, checksum, tenant, retention.

---

## Feature integration points

| Feature | Gateway role |
|---------|----------------|
| DB Shell | Pass dbshell params from PAM resolver; vault extension injects secrets |
| Command monitoring | Set `asset_id` / `connection_session_id` params to **pam_session_id** before guacd connect |
| Recording | Set `recording-path`, `typescript-path` server-side per policy |
| SFTP scan | No change to stream override if tunnel is `UserTunnel` |
| Live monitor | Second tunnel with read-only grant; avoid sharing-profile JDBC long-term |

---

## Security boundaries

- Browser never receives vault JSON or `password` parameters.  
- Grants bound to tenant + asset + user.  
- Gateway rejects grant presented from wrong core (audience/host binding).  
- Separate **admin** JDBC auth from **transport** auth (disable REST data APIs for synthetic user).  
- Enable TLS verification on all outbound broker/IAM calls (fix `rejectUnauthorized: false`).

---

## HA

- Sticky load balancer for Tomcat **or** shared tunnel registry.  
- Shared NFS/object store for recordings + scan-hold.  
- `TBPAM_CORE_URLS` + `coreTokenService` already point to multi-core — extend with **session→core** on create.

---

## Alternatives considered

| Approach | Verdict |
|----------|---------|
| Stock upstream guacd | **Rejected** — loses dbshell + command logger |
| Full Guacamole removal | **Rejected** — lose stream protocol client |
| Frontend-only RBAC | **Rejected** — violates server-side enforcement |
| Keep Guacamole token forever | **Rejected** — conflicts with IAM SoT |

---

## References

- In-tree: `TunnelRequestService.java`, `RestrictedGuacamoleHTTPTunnelServlet.java`, `guacamole-auth-json`  
- [Custom authentication](https://guacamole.apache.org/doc/gug/custom-auth.html)  
- [libguac recording](https://guacamole.apache.org/doc/1.6.0/libguac/recording_8h.html)  
- [Apache guacamole-client 1.6.0 tree](https://github.com/apache/guacamole-client/tree/1.6.0)  
- [Apache guacamole-server 1.6.0 tree](https://github.com/apache/guacamole-server/tree/1.6.0)