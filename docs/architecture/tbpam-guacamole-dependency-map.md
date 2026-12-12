# tbPAM Guacamole Dependency Map

Classification legend:

- **E** Essential protocol execution  
- **A** Authentication-only  
- **M** Management-only  
- **L** Session lifecycle  
- **R** Recording  
- **N** Monitoring  
- **F** File transfer  
- **B** Business-specific (tbPAM)

---

## End-to-end dependency graph

```mermaid
flowchart LR
  subgraph Frontend
    UI[tb-pam-ui]
  end
  subgraph Backend
    BE[tbpam-backend]
  end
  subgraph IAM
    CY[auth-v2 CyberSIO]
  end
  subgraph Core
    GC[Guacamole WAR]
    EXT[Extensions]
    GUACD[guacd]
  end
  subgraph Data
    PG[(PostgreSQL)]
    VAULT[Vault / Broker]
  end

  UI -->|REST + tbpam_token| BE
  UI -->|?token= launch| GC
  BE -->|JWT / service key| CY
  BE -->|Guacamole-Token REST| GC
  BE -->|SQL guacamole_*| PG
  BE -->|SSH ACL file| GC
  GC --> EXT
  GC --> GUACD
  EXT -->|JDBC| PG
  EXT -->|broker HTTP| VAULT
  GUACD -->|libpq command_logs| PG
  BE -->|vault APIs| VAULT
```

---

## Frontend → tbPAM backend

| Dependency | Entry | Class | Notes |
|------------|-------|-------|-------|
| PAM APIs | `Frontend/tb-pam-ui/src/constants/pam_backend_api.js` | B | RBAC permissions via CyberSIO keys in UI |
| Session header | `utils/pamApiAuth.js` | A/L | Sends `tbpam_token` / cookies |
| Core launch | `WorkBenchAssetsHeaderCells.jsx` | A/L | Embeds **Guacamole auth token** in core URL |
| Recording playback | `HistoryConnectionHeaderCells.jsx` | R/M | Token in recording player URL |

---

## tbPAM backend → tbCyberSIO (Auth V2)

| Dependency | Contract (verified in repo) | Class |
|------------|----------------------------|-------|
| Effective permissions | `GET /v2/api/users/effective-permissions?username=` | A/B |
| Fallback identity | `GET /v2/api/auth/me` | A/B |
| Service auth | `x-auth-v2-service-key` + env peer config (`cybersioInternalClient.js`) | A |
| User bearer | HttpOnly cookies / `Authorization` on gateway | A |

OpenAPI source: `/root/tb-CyberSIO/Backend/auth-v2/src/docs/openapi.js` (`/auth/me`, effective permissions on `MeResponse`).

**Not used today as sole authority:** CyberSIO token does **not** replace Guacamole tunnel auth; backend still centers `authToken` from `POST /api/tokens`.

---

## tbPAM backend → Guacamole core

| API / mechanism | Constant / file | Class |
|-----------------|-----------------|-------|
| `POST /api/tokens` | `getAuthToken`, `BACKEND_API` | A |
| `HEAD /api/session/` | `validatePamSessionToken` | A/L |
| `GET /api/session/data/postgresql/self` | `getCurrentUser` | A/M |
| Connection CRUD / permissions | `service.js`, direct SQL + REST | M/B |
| `GET .../activeConnections` | `ACTIVE_CONNECTIONS` | L/N |
| `GET .../sharingProfiles`, sharing credentials | `service.js` live monitor | N |
| `GET/PUT` users, groups, permissions | `guacamoleRbacSync.js` | M/A |
| SSH file push `command-acl.conf` | `service.js` + `TBPAM_CORE_SSH_*` | B/N |
| Multi-core routing | `coreTokenService.js`, `TBPAM_CORE_URLS` | L |

---

## tbPAM backend → Vault

| Path | Class |
|------|-------|
| `TBPAM_VAULT_BASE_URL`, Hashicorp APIs | B |
| Linux creds broker (parallel to Guacamole vault extension) | B/E |

Guacamole **Vault Credential** extension (`guacamole-vault-extension-1.6.0.jar`) calls broker URL from `vault-broker-*` properties — overlaps backend broker.

---

## Session Gateway → guacd (current vs target)

| Today | Class |
|-------|-------|
| `TunnelRequestService.createTunnel` → `ConfiguredGuacamoleSocket` → `guacd:4822` | E |
| `RestrictedGuacamoleHTTPTunnelServlet.doConnect` | E |
| WebSocket tunnel servlets (parallel) | E |

| Target | Class |
|--------|-------|
| PAM-authorized `doConnect` without Guacamole identity as authority | E/L |

Reference: [`GuacamoleHTTPTunnelServlet.doConnect`](https://guacamole.apache.org/doc/guacamole-common/org/apache/guacamole/servlet/GuacamoleHTTPTunnelServlet.html) — HTTP tunnel uses **`tunnelSessionToken`** distinct from tunnel UUID (1.6.0).

---

## Guacamole extensions → authentication context

| Extension | Needs `AuthenticatedUser` / JDBC `UserContext` | Class |
|-----------|-----------------------------------------------|-------|
| JDBC PostgreSQL | Yes — primary | A/M |
| HTTP Header | Yes | A |
| JSON | Yes — ephemeral connections | A/E |
| Vault Credential JAR | Yes — wraps connections | A/E/B |
| TOTP / tbpam-auth-totp | Yes | A |
| history-recording-storage | Yes — overrides history | R/M |
| sftp-log-capture | Auth provider | F/B |
| sftp-scan-gate | **Overrides REST** tunnel/stream; uses `UserTunnel`, `UserContext` | F/E |
| ban, restrict, ldap | Yes | A |

---

## Java extensions → JDBC

| Component | Tables / usage | Class |
|-----------|----------------|-------|
| JDBC auth provider | `guacamole_*` full schema | A/M |
| Live monitoring | `live_monitoring_keys` (+ sharing profiles) | N |
| SFTP log capture | JDBC URL in properties (`sftp-log-db-url`) | F |
| Vault extension | `notification_events` optional | B |
| history-recording-storage | Reads history + filesystem | R |

---

## Java extensions → Guacamole REST

| Resource | Consumer | Class |
|----------|----------|-------|
| `/api/session/tunnels/{uuid}/streams/{index}` | SFTP scan gate `StreamResource` | F |
| `/api/session/tunnels/...` | Standard client file downloads | F |
| `/api/session/data/postgresql/...` | tbPAM UI patches (`activeConnections`) | L/N |

sftp-scan-gate **replaces** classes in package `org.apache.guacamole.rest.tunnel` — must load **before** or **override** WAR classes (same classloader rules).

---

## Native plugins → libguac

| Plugin | libguac | Recording | Monitoring |
|--------|---------|-----------|------------|
| ssh | yes | typescript + guac_recording | ACL + `command_logs` |
| dbshell | yes | per settings | ACL + `command_logs` |
| rdp/vnc | yes | graphical | unverified command hooks |
| kubernetes | yes | per settings | — |

---

## Dependency elimination targets (control plane)

These are **candidates to remove or bypass** after gateway + PAM metadata exist — **not** safe today:

| Dependency | Why eliminate | Prerequisite |
|------------|---------------|--------------|
| `POST /api/tokens` as user login | IAM should own identity | PAM session + launch grant |
| `Guacamole-Token` on tbPAM backend middleware | Confused deputy | Validate CyberSIO + PAM grant |
| JDBC as asset SoT | Split control/data | PAM asset catalog + sync |
| `GET .../self` for username | IAM `auth/me` | Map user id → PAM user |
| Sharing-profile monitor flow | Custom observer tunnel | PAM monitor API |
| history-recording-storage auth | Player authz via PAM | Recording metadata service |

**Must retain (protocol plane):**

- Custom `guacd` + plugins  
- `guacamole-common` tunnel stack  
- sftp-scan-gate stream interception (or equivalent)  
- Vault credential injection path (broker)  
- dbshell UI extension + native plugin  

---

## tbCyberSIO → tbPAM (reverse)

| Integration | File | Class |
|-------------|------|-------|
| Login enrichment / PAM token | `tbpam-login.sync.js` | A/B |
| HMAC client | `tbpamHmacClient.js` (gateway dist) | A |

---

## HA / affinity notes

| State | Location | HA issue |
|-------|----------|----------|
| HTTP tunnel map | In-memory per Tomcat (`GuacamoleHTTPTunnelMap`) | Sticky sessions required |
| SFTP hold files | `/var/lib/guacamole/scan-hold` | Shared FS or node affinity |
| `coreTokenService` | Redis/DB? (backend) | Token→core mapping must survive failover |
| Native command_logs | PostgreSQL | OK if central DB |
| Recordings | `/var/lib/guacamole/recordings` | Shared storage for multi-core |

---

## External references

- [Guacamole 1.6.0 architecture](https://guacamole.apache.org/doc/1.6.0/gug/guacamole-architecture.html)
- [Administration REST](https://guacamole.apache.org/doc/gug/administration.html) — documents `/api/session/data/...` model
- [Recording playback](https://guacamole.apache.org/doc/gug/recording-playback.html)