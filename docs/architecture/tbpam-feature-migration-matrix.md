# Feature Preservation & Migration Matrix

| Feature | Current implementation | Key files / artifacts | Dependencies to eliminate | Migration actions | Risks | Tests required | Done when |
|---------|------------------------|------------------------|----------------------------|-------------------|-------|------------------|-----------|
| **IAM login** | Guacamole `POST /api/tokens` + CyberSIO sync | `apiHelperFunction.js`, `service.getAuthToken` | Guac token as SoT | CyberSIO JWT for PAM API only; optional core header auth for break-glass | Dual login drift | Valid/expired JWT | PAM APIs work without Guac password |
| **Backend auth middleware** | `validatePamSessionToken` → Guacamole HEAD | `authenticate.js` | Guacamole session | Validate PAM session row + optional grant | Outage if core down | Invalid token, revoked session | No `Guacamole-Token` required for API |
| **RBAC** | CyberSIO effective permissions | `pamPermission.js`, OpenAPI `/auth/me` | — | Keep; enforce on session create | Cache staleness | Allow/deny asset | Denied users never get grant |
| **Tenant isolation** | Partial (DB + IAM) | IAM tenant id; guacamole tables weak | JDBC global users | Add `tenant_id` on pam_sessions, assets | Cross-tenant connect | Cross-tenant denied | Tenant mismatch blocks grant |
| **Asset inventory** | `guacamole_connection*` | `service.js`, `connectionAssetsService.js` | JDBC as SoT (long-term) | Phase 1: keep JDBC; Phase 3: PAM catalog + sync | `usePamAssetCatalog()` **undefined** — bug | CRUD parity | Assets visible only via PAM rules |
| **Vault credentials** | `guacamole-vault-extension-1.6.0.jar` | properties `vault-broker-*` | Auth provider coupling | Invoke broker from gateway before connect | Binary-only JAR | Vault down fail-closed | No password in browser network tab |
| **SSH sessions** | guacd `libguac-client-ssh.so` | prebuilt native | — | Keep guacd; gateway supplies params | Replace binary | Connect/terminate | Session works |
| **RDP/VNC/K8s** | Standard plugins | prebuilt | — | Same as SSH | — | Smoke per protocol | Connect OK |
| **DB Shell** | Native `libguac-client-dbshell.so` + UI JAR | `dbshell.json`, `AssetsForm.jsx` | — | Never replace with SSH; keep protocol name `dbshell` | Stock guacd | Each db-type | Queries run + ACL works |
| **Command monitoring** | Native → `command_logs` | strings in `.so`, `command-acl.conf` | — | Map `pam_session_id` into params native reads (`asset_id` pattern exists) | Logger fail-open paths in binary | Command captured + correlated | Events carry PAM session id |
| **Command ACL policies** | Backend → SSH sync ACL file | `service.js` ACL sections | SSH to core | Push via config management or sidecar; keep file path | Sync failure | Policy update < N sec | Blocked cmd still blocked |
| **Typescript monitoring** | guacd + path env | `TBPAM_CORE_COMMAND_MONITORING_PATH` | SSH read | Centralize log shipping | Path traversal | Sync job | Typescripts linked to session |
| **Graphical recording** | guacd + `recording-*` params | properties, RDP settings fork doc | JDBC history extension | PAM `recording_metadata` + secure player | Disk full | Create + playback | Playback without Guac token |
| **Text recording** | `typescript-path` | guacamole.properties | history extension | Same metadata service | — | Timing file paired | Player works |
| **SFTP scan gate** | `guacamole-sftp-scan-gate.jar` | `StreamResource.java`, hold store | Guacamole REST tunnel UUID | Keep in-process; grant authz on stream REST | HA hold dir | Upload hold/release | Malware blocked |
| **SFTP log capture** | `guacamole-sftp-log-capture.jar` | extension manifest | JDBC SFTP log DB | Retain or merge into PAM file_events | — | Download audited | Audit row written |
| **Live monitoring** | Sharing profiles REST + `live_monitoring_keys` | `service.js`, JDBC extension | Sharing credential keys in URL | PAM monitor grant + read-only tunnel | Observer write path | Observer read-only server-side | Observer cannot inject input |
| **Session terminate** | REST kill + frontend poll | `pam-session-terminate.js` | `activeConnections` REST | PAM terminate → gateway deregister tunnel | Poll race | Admin kill | User sees ended UX |
| **Active connections list** | Guacamole REST + SQL | `service.js` | REST | Aggregate pam_sessions | Multi-core | List accuracy | Matches guacd reality |
| **Recording player URL** | Token in query | `WorkBenchAssetsHeaderCells.jsx` | Token exposure | One-time player grant | Referer leak | Playback auth | No long-lived secret in URL |
| **Multi-core** | `TBPAM_CORE_URLS`, `coreTokenService` | `coreUrls.js` | Token mapping only | Session affinity registry | Wrong core | Terminate routes correctly | Kill hits right node |
| **Threat intel (Guac)** | properties only | `guacamole.properties` | Unverified extension | Implement at PAM session create | Fail-open flag | Service down | Document fail mode |
| **TOTP** | tbpam-auth-totp / guac totp | extensions | Duplicate | IAM MFA only | Dockerfile removes tbpam jar | MFA enforced | Single MFA path |
| **LDAP/Header auth** | Extensions | properties | Extra auth paths | Disable for portal; break-glass only | Lockout | — | IAM primary |

---

## Command monitoring flow (target)

```mermaid
sequenceDiagram
  participant BE as tbPAM Backend
  participant GW as Session Gateway
  participant GD as guacd ssh/dbshell
  participant DB as PostgreSQL

  BE->>BE: Create pam_session_id
  BE->>GW: Launch grant + connection params
  Note over GW: connection_session_id = pam_session_id
  GW->>GD: Guacamole protocol connect
  GD->>GD: ACL check / command capture
  GD->>DB: INSERT command_logs
  BE->>DB: SELECT by pam_session_id
```

Compare with existing INSERT shape (verified in native strings):

`INSERT INTO command_logs (timestamp, asset_ip, connection_session_id, session_id, username, execution_path, asset_username, command, type, command_status) VALUES (...)`

---

## Recording flow (target)

```mermaid
flowchart LR
  GW[Gateway sets recording-path] --> GD[guacd]
  GD --> FS[(Shared recordings FS)]
  GD --> TS[(Typescripts)]
  GW --> META[PAM recording_metadata]
  BE[tbPAM API] --> META
  UI[Player] --> GW
  GW --> FS
```

---

## SFTP scanning flow

```mermaid
sequenceDiagram
  participant C as Guacamole Client
  participant SR as StreamResource override
  participant S as tbPAM Scanner API
  participant H as Hold store FS

  C->>SR: PUT stream chunk
  SR->>S: POST /v1/tbpam/scanners/scan
  alt held
    S-->>SR: hold
    SR->>H: writeHold(sessionId, eventId)
  else clean
    SR->>C: complete stream
  end
```

**Scope:** SSH protocol only (`SftpScanGate.shouldScan`).

---

## Security test matrix (minimum)

| Area | Cases |
|------|--------|
| Authentication | Valid JWT, expired, revoked, wrong tenant |
| RBAC | Allowed/denied asset, administer override |
| Tunnel | Grant replay, grant for other asset, expired grant |
| Credentials | Never in browser storage/logs |
| Command monitoring | ACL block, logger DB down (document fail mode) |
| SFTP | Oversized file, scanner down, held file approval |
| Monitor | Observer input rejected server-side |
| HA | Terminate on non-owning core (expect explicit behavior) |

---

## Completion criteria (global)

- No production flow requires Guacamole `authToken` for **identity**.  
- All protocols in matrix pass automated + manual tests.  
- Custom native binaries unchanged unless parity tests pass.  
- Security audit items tracked with rotation dates.  