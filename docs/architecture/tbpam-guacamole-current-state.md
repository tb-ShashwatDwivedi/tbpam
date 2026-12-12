# tbPAM + Guacamole — Current State (Evidence-Based)

**Audit date:** 2026-12-11  
**Workspace branch:** `feat/decouple-guacamole` (local changes present; branches not switched)  
**Repositories:** `/root/tbpam`, `/root/tb-CyberSIO` (`feat/rbac`)

## Executive summary

tbPAM is a **forked Apache Guacamole 1.6.0 client** (Java/Tomcat WAR `tbPAM.war`) plus **prebuilt customized `guacd`** and protocol plugins, orchestrated by a **Node.js tbPAM backend** and **tbPAM UI**. Identity for the PAM portal is moving toward **tbCyberSIO Auth V2**, but **session transport and most asset inventory still depend on Guacamole’s JDBC data model, REST APIs, and `Guacamole-Token`**.

Decoupling the **control plane** while preserving **custom `guacd`** is **feasible** and aligns with existing code (`TunnelRequestService`, `GuacamoleHTTPTunnelServlet`, extension JARs, native plugins). Native **SSH/DB Shell command monitoring** is implemented inside prebuilt `.so` plugins and writes to PAM PostgreSQL (`command_logs`); this does **not** require Guacamole auth tokens today, but **correlation fields** (`connection_session_id`, `session_id`) must be mapped to a PAM-owned session ID in the gateway design.

**TinyFish MCP:** Not configured in this Cursor environment. External verification used **official Apache Guacamole 1.6.0 JavaDoc** via HTTP fetch ([`GuacamoleHTTPTunnelServlet`](https://guacamole.apache.org/doc/guacamole-common/org/apache/guacamole/servlet/GuacamoleHTTPTunnelServlet.html)).

---

## System context

```mermaid
flowchart TB
  subgraph UI["tbPAM UI (React)"]
    PAM[Portal / Workbench / Audits]
  end
  subgraph IAM["tbCyberSIO Auth V2"]
    ME["GET /v2/api/auth/me"]
    EFF["GET /v2/api/users/effective-permissions"]
  end
  subgraph BE["tbPAM Backend (Node)"]
    API[PAM REST APIs]
    SYNC[guacamoleRbacSync / asset CRUD via JDBC]
    ACL[command-acl.conf sync via SSH]
  end
  subgraph CORE["tbpam-core (Tomcat + Guacamole 1.6.0)"]
    WAR[tbPAM.war]
    EXT[Extension JARs]
    TUN["/tunnel + REST /api/session/tunnels/*"]
  end
  subgraph NATIVE["Custom guacd (prebuilt)"]
    GUACD[guacd :4822]
    SSH[libguac-client-ssh.so]
    DB[libguac-client-dbshell.so]
    RDP[libguac-client-rdp.so]
  end
  subgraph DATA["PostgreSQL (tbpam)"]
    GUAC_TBL[guacamole_* tables]
    PAM_TBL[command_logs, live_monitoring_keys, ...]
  end
  PAM --> API
  API --> IAM
  API --> GUAC_TBL
  API -->|"Guacamole-Token, REST"| WAR
  PAM -->|"token in URL → core client"| WAR
  WAR --> TUN --> GUACD
  GUACD --> SSH & DB & RDP
  SSH -->|"libpq INSERT"| PAM_TBL
  DB -->|"libpq INSERT"| PAM_TBL
  EXT --> WAR
  WAR --> GUAC_TBL
```

---

## Component inventory

### tbPAM backend (`Backend/tbpam-backend/`)

| Area | Role |
|------|------|
| `authenticate.js` | Treats `Guacamole-Token` / `tbpam_token` as PAM session; validates via `HEAD {core}/api/session/` |
| `pamPermission.js` | RBAC via CyberSIO `/v2/api/auth/me` or `/v2/api/users/effective-permissions` |
| `apiHelperFunction.js` | Login `POST /api/tokens`, token→core routing, Guacamole REST proxy helpers |
| `service.js` | Assets, sessions, monitoring, recordings, ACL sync, active connections (Guacamole REST) |
| `guacamoleRbacSync.js` | Maps IAM effective permissions → Guacamole system permissions |
| `config/db.js` | PAM tables + mirrors/uses `guacamole_*` schema |

### tbpam-core (`Backend/tbpam-core/`)

| Component | Path | Notes |
|-----------|------|--------|
| Guacamole client source | `client/guacamole/`, `guacamole-common/`, `guacamole-ext/` | Upstream 1.6.0 + tbPAM patches |
| Prebuilt WAR | `client/tbPAM.war` | Deployed artifact (Dockerfile copies WAR) |
| Extensions (source) | `client/extensions/*` | sftp-scan-gate, dbshell UI, auth-jdbc (incl. live monitoring), auth-json, auth-totp (tbpam), history-recording |
| Extension JARs (runtime) | `config/guacamole/extensions/` | See JAR table below |
| Native guacd | `server/prebuilt/usr/` | **No `guacamole-server` source tree in repo** |
| Properties | `guacamole.properties`, `Infra/tbpam-core/guacamole.properties` | Auth priority, vault broker, recording paths |
| PAM UX patches | `frontend-patches/pam-session-terminate.js`, `pamModeService.js` in WAR source | Wrapper mode, kill detection |

### tbCyberSIO (`Backend/auth-v2/`)

- **Session identity:** `GET /v2/api/auth/me` returns `effectivePermissions` (OpenAPI: `Backend/auth-v2/src/docs/openapi.js`).
- **Service lookup:** `GET /v2/api/users/effective-permissions?username=` (used by `pamPermission.js`).
- **tbPAM integration:** `auth-v2/src/services/integrations/tbpam/*` — login sync, HMAC/service keys (see dependency doc).

---

## Authentication flow today

1. User logs in through tbPAM backend → `POST` to Guacamole core ` /api/tokens` (`getAuthToken` in `apiHelperFunction.js`).
2. Response `authToken` is stored as session id in `login_logs.session_id` and returned to clients as **`tbpam_token` / `Guacamole-Token`**.
3. tbPAM backend middleware validates that token with **`HEAD /api/session/`** (still Guacamole session semantics).
4. CyberSIO permissions are loaded **separately** (JWT or service key), not from the Guacamole token.
5. Asset connections: UI opens core URL with `?token=` → Guacamole JS client uses token for **tunnel + REST** (`activeConnections`, sharing profiles, streams).

**HTTP header auth** (`guacamole-auth-header`) is configured (`http-auth-header: X-Auth-Request-User`) with `extension-priority: header, postgresql` in properties — used for trusted proxy flows, not a full replacement for portal login.

**Encrypted JSON auth** (`guacamole-auth-json-1.6.0.jar`, `json-secret-key` in properties) is loaded at runtime (see `logs/tbpam-core/guacd/guacamole.log`) — potential path for **ephemeral connection grants** without JDBC user passwords.

---

## JAR inventory (`config/guacamole/extensions/`)

| JAR | SHA-256 | Version / manifest | Source module (if any) | Status | Business function | Guac deps | Migration impact if removed |
|-----|---------|-------------------|------------------------|--------|-------------------|-----------|----------------------------|
| `guacamole-auth-ban-1.6.0.jar` | `cb732ceb…f2215` | Maven 3.4.1, JDK 21 | `client/extensions/guacamole-auth-ban` (upstream layout) | Stock 1.6.0 | Brute-force ban listener | Auth listener | Lose IP ban; not protocol-critical |
| `guacamole-auth-header-1.6.0.jar` | `b6f250f7…e912a` | Maven 3.4.1 | Upstream module | Stock | Trusted header → Guac user | Auth only | Break header SSO path |
| `guacamole-auth-jdbc-postgresql-1.6.0.jar` | `271c0ebd…126ad` | Built-by root, JDK 21 | `client/extensions/guacamole-auth-jdbc` | **Modified build** (includes `live_monitoring` mapper XML in JAR) | PostgreSQL auth + management API backing | Auth, JDBC, REST | **Breaks entire management plane** until replaced |
| `guacamole-auth-json-1.6.0.jar` | `3b21501a…e943d` | Maven 3.4.1 | `client/extensions/guacamole-auth-json` | Stock + configured secret | Ephemeral encrypted user/connection JSON | Auth, connection inject | Candidate for **session grant** transport |
| `guacamole-auth-ldap-1.6.0.jar` | `f9254452…d1747` | Maven 3.8.7 | Upstream | Stock (enabled in some env configs) | AD/LDAP auth | Auth only | Optional retirement if IAM-only |
| `guacamole-auth-restrict-1.6.0.jar` | `7b5a9359…d7b40` | Maven 3.8.7 | Upstream | Stock | Time/host restrictions | Auth filter | Policy feature |
| `guacamole-auth-totp-1.6.0.jar` | `045f9c9a…bd26` | Maven 3.4.1 | Upstream | Stock (superseded in Docker by removal of `tbpam-auth-totp` only) | Guacamole TOTP | Auth | IAM TOTP preferred |
| `tbpam-auth-totp-1.6.0.jar` | `d14d0d3a…be5f` | Built-by root | `client/extensions/guacamole-auth-totp` (`com.tbpam.auth.totp`) | **Custom** | tbPAM TOTP enforcement | Auth | Dockerfile **removes** from image; verify runtime |
| `guacamole-dbshell-1.6.0.jar` | `14f77383…ff0bc` | Maven 3.3.0 | `client/extensions/guacamole-dbshell` | **Custom UI** (translations only) | Registers `dbshell` protocol in UI | Protocol metadata | UI breaks without native plugin anyway |
| `guacamole-history-recording-storage-1.6.0.jar` | `eab845b9…35c0` | Maven 3.4.1 | `client/extensions/guacamole-history-recording-storage` | **Custom** | Recording files ↔ JDBC history | JDBC, playback | Playback/listing breaks until PAM metadata |
| `guacamole-sftp-log-capture.jar` | `298e3eaf…de10` | Impl 1.0.0 | `client/extensions` pattern (`com.local.guac.sftp`) | **Custom** | SFTP transfer audit to DB | Auth provider hook | Lose SFTP SQL audit |
| `guacamole-sftp-scan-gate.jar` | `fa869cb0…3aa` | JDK 21 | `client/extensions/sftp-scan-gate` | **Custom** | Malware scan gate on tunnel streams | REST tunnel override | **SFTP scan/upload hold breaks** |
| `guacamole-vault-extension-1.6.0.jar` | `d700846e…1fea` | Fat JAR (Gson bundled) | **No matching source in tree** for `org.apache.guacamole.vault.VaultCredential*` | **Binary-only custom** | Vault broker creds, rotation listener | Auth + connection intercept | **Vault sessions break** |

**Note:** Checked-in `client/extensions/guacamole-vault` is upstream **KSM** vault; deployed JAR is **`VaultCredentialAuthenticationProvider`** (tbPAM broker) — treat as **binary-only** until source is recovered.

**Deployed vs source:** `scripts/compare-war-to-client-src.sh` and `docs/SOURCE_RECOVERY.md` document WAR ↔ source drift checks. JDBC extension JAR is a **thin PostgreSQL façade** (~39 classes) plus embedded MyBatis fragments; bulk of JDBC customizations live in **`guacamole-auth-jdbc-base` sources** bundled into the WAR at build time.

---

## Native guacd audit

### Packaging

- `Dockerfile`: `COPY server/prebuilt/usr/ /usr/` — loads `/usr/local/sbin/guacd`, `/usr/local/lib/libguac*.so*`.
- `LD_LIBRARY_PATH=/usr/local/lib` (image env).
- **libguac ABI:** `libguac.so.25` / `.25.0.0` (Guacamole server 1.6.x family).

### Artifacts (SHA-256)

| Artifact | SHA-256 | Notes |
|----------|---------|--------|
| `guacd` | `10fd1e36…137c4` | ELF pie, **with debug_info, not stripped** |
| `libguac.so.25.0.0` | `c0ff34bb…8a4f9` | Core library |
| `libguac-client-ssh.so` | `d34fa062…e3310` | **Custom command ACL + logger** |
| `libguac-client-dbshell.so` | `1dd760d5…ab88` | **Custom DB shell + command logger** |
| `libguac-client-rdp.so` | (see image) | Graphical recording settings per `TBPAM-GUACAMOLE-CHANGES.md` |
| `libguac-client-vnc.so` | | |
| `libguac-client-kubernetes.so` | | |
| `libguac-client-telnet.so` | | |

### Source availability

- **`guacamole-server` C source is not present** under `/root/tbpam`.
- Operational documentation references edits under `/opt/guacamole-server-1.6.0` (`client/docs/TBPAM-GUACAMOLE-CHANGES.md`) — **not reproducible from this repo alone**.
- Binaries include **debug symbols**; behavior was verified via **string inspection** (not execution).

### Verified native behavior (strings in `libguac-client-ssh.so`)

- Loads ACL from **`/etc/guacamole/command-acl.conf`** (`guac_ssh_acl_*`).
- Interactive enforcement: whitelist/blacklist, dangerous command confirmation (`yes/no`).
- **`guac_ssh_command_logger_*`** → PostgreSQL `INSERT INTO command_logs (...)` via **libpq**.
- Uses connection parameters: username, hostname, **asset id** from settings.
- Typescript support: `guac_terminal_create_typescript`, parameters `typescript-path`, `create-typescript-path`.

### Verified native behavior (`libguac-client-dbshell.so`)

- Reuses SSH ACL machinery for SQL command policy.
- DB types: mysql, postgresql, oracle, sqlserver, mongodb connection parameter names present in binary.
- Same `command_logs` INSERT shape as SSH.
- **Cannot verify** query parsing depth (pipelines, multi-statement) without source or runtime test.

### guacd version

Exact upstream tag not embedded in strings sampled; **treat as 1.6.0 fork** aligned with client JARs and `libguac.so.25`.

---

## DB Shell flow (current)

```mermaid
sequenceDiagram
  participant UI as tbPAM UI
  participant BE as tbPAM Backend
  participant JDBC as guacamole_connection*
  participant GW as Guacamole WAR
  participant GD as guacd dbshell plugin
  participant DB as Target DB

  UI->>BE: Save asset (protocol=dbshell, parameters)
  BE->>JDBC: INSERT guacamole_connection + parameters
  UI->>GW: Open /client/?token= (Guacamole token)
  GW->>GW: JDBC UserContext loads connection config
  GW->>GD: Guacamole protocol "dbshell" + params
  Note over GW,GD: Vault extension may inject username/password server-side
  GD->>DB: Native client connection
  GD->>GD: ACL + command_logger → command_logs
```

- UI protocol fields: `Frontend/tb-pam-ui/src/components/Assets/AssetsForm.jsx`, `config/guacamole/protocols/dbshell.json`.
- Native plugin: **`libguac-client-dbshell.so`** (required; do not replace with stock).
- Java extension `guacamole-dbshell-1.6.0.jar` is **UI/translations only** (`client/extensions/guacamole-dbshell/pom.xml`).

---

## SSH command monitoring (current)

| Stage | Implementation |
|-------|----------------|
| Policy | tbPAM backend ACL policies → SSH to core → write `/etc/guacamole/command-acl.conf` (`service.js`, env `TBPAM_CORE_COMMAND_*`) |
| Enforcement | Native SSH (and dbshell) plugin reads ACL file |
| Persistence | **Direct PostgreSQL insert** from native code to `command_logs` |
| Portal read | tbPAM backend queries `command_logs` (`/command-monitoring/*`) |
| Typescript path | Backend may SSH-read `/var/lib/guacamole/typescripts` for supplemental monitoring (`TBPAM_CORE_COMMAND_MONITORING_PATH`) |

**Gap vs proposed PAM event contract:** Existing columns (`connection_session_id`, `session_id`, `username`, `asset_ip`, `type`, `command_status`) map partially; **tenant_id**, **pam_session_id**, and **guacd node id** are not consistently set from Java layer today — gateway must inject via connection parameters if native code reads them (asset id pattern exists in binary).

---

## Session recording

- Global properties: `typescript-path`, `create-typescript-path`, `recording-search-path` (`guacamole.properties`).
- Server default **`recording-include-keys`** documented as changed to **on** in fork (`TBPAM-GUACAMOLE-CHANGES.md`) — affects keystrokes in graphical recordings.
- Extension `guacamole-history-recording-storage` ties filesystem recordings/typescript to JDBC history for Guacamole UI player.
- tbPAM UI opens player via core URL + token (`WorkBenchAssetsHeaderCells.jsx`, `HistoryConnectionHeaderCells.jsx`).

---

## SFTP scan / file transfer

- **Protocol support:** `SftpScanGate.shouldScan` only when tunnel protocol is **`ssh`** (`sftp-scan-gate/.../SftpScanGate.java`).
- **Mechanism:** Extension provides **alternate** `org.apache.guacamole.rest.tunnel.StreamResource` / tunnel resources; uses Guacamole tunnel stream indices for file transfer.
- **Backend APIs:** `/v1/tbpam/scanners/scan`, `/v1/tbpam/file-scan-events/*` (`SftpScanConfig.java`).
- **Held files:** `SftpScanHoldStore` writes under `tbpam-scan-hold-dir` (default `/var/lib/guacamole/scan-hold`) — **filesystem affinity per core node**.
- **Outbound downloads:** Audited via scan client; confirm per-deployment whether all download paths pass scan gate (code audits outbound in `StreamResource`).

---

## Live session monitoring

- tbPAM backend obtains Guacamole **sharing profile key** via REST (`ACTIVE_CONNECTION_SHARING_*` in `backend_api.js`, logic in `service.js` ~3126+).
- Custom JDBC extension: `LiveMonitoringKeyService` → table `live_monitoring_keys` (source under `guacamole-auth-jdbc-base/.../livemonitoring/`).
- Observer joins with **`?key=`** in URL; `pamModeService` treats as PAM mode.
- Read-only enforcement: depends on Guacamole sharing profile configuration + JDBC; **must be revalidated server-side** in gateway design.

---

## Security findings (audit)

**Do not commit or log live secrets.** Locations only:

| Issue | Location | Risk |
|-------|----------|------|
| DB passwords, LDAP bind, broker keys, `json-secret-key`, SMTP password in plain properties | `Infra/tbpam-core/guacamole.properties`, `Backend/tbpam-core/guacamole.properties` | Credential leak from repo/images |
| TLS verification disabled for Guacamole HTTPS | `apiHelperFunction.js` (`rejectUnauthorized: false`) | MITM on core API |
| `vault-broker-ssl-verify: false` | guacamole.properties | MITM on credential broker |
| Default SSH fallbacks in controller | `controller.js` ~1368+ (`TBPAM_CORE_PASSWORD` defaults) | Unsafe dev defaults |
| Keystore password in Dockerfile | `Backend/tbpam-core/Dockerfile` `ChangeMe@123` | Weak TLS for Tomcat |
| Certificates/keys in repo | `certs/`, `auth.json`, `encrypted.b64` (staged) | Exposure if real |
| Guacamole token in browser URL | Workbench/history redirect URLs | Token disclosure via logs/Referer |
| `login_logs.session_id` stores raw Guacamole token | `apiHelperFunction.js` | PII/session secret in DB |

**Remediation plan:** Rotate all exposed credentials; move secrets to vault/env injection; enable TLS verification with proper trust stores; replace URL token passing with one-time launch grants; introduce PAM session table separate from transport secrets.

---

## Documentation references

- Fork changelog: `Backend/tbpam-core/client/docs/TBPAM-GUACAMOLE-CHANGES.md`
- PAM session terminate: `Backend/tbpam-core/docs/pam-session-terminate.md`
- Apache architecture: [Guacamole architecture](https://guacamole.apache.org/doc/1.6.0/gug/guacamole-architecture.html)
- Custom protocols: [Custom protocols 1.6.0](https://guacamole.apache.org/doc/1.6.0/gug/custom-protocols.html)

---

## Unverified / gaps

- `usePamAssetCatalog()` referenced in `connectionAssetsService.js` **without definition** — asset-catalog decoupling **incomplete** in tree.
- Threat-intel Guacamole extension referenced in properties — **no source/JAR** found under `tbpam-core` (behavior **unverified**).
- `guacamole-server` rebuild pipeline not in CI from this repo.
- Exact command-boundary semantics for SSH/dbshell without native source or black-box tests.