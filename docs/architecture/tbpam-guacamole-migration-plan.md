# Guacamole Control-Plane Decoupling — Migration Plan

## Principles

- **Decouple control plane; preserve customized guacd protocol layer.**  
- No removal of extensions/native plugins until parity tests pass.  
- No destructive schema drops in early phases.  
- Incremental deploy behind feature flags (`PAM_SESSION_GATEWAY_ENABLED`, etc.).

---

## Phase 0 — Discovery and baseline ✅ (this audit)

**Deliverables:**

- `tbpam-guacamole-current-state.md`
- `tbpam-guacamole-dependency-map.md`
- `tbpam-pam-session-gateway-design.md`
- `tbpam-feature-migration-matrix.md`
- `tbpam-guacamole-migration-plan.md`

**Actions:**

- [x] JAR + native SHA inventory  
- [x] Map auth/tunnel/monitoring flows  
- [ ] Recover vault extension **source** or document permanent binary stewardship  
- [ ] Import `guacamole-server` source or secure build archive for reproducible guacd  
- [ ] Fix `usePamAssetCatalog` reference (`connectionAssetsService.js`) before catalog phase  

**Risks:** Binary-only vault + guacd — **High** for long-term maintenance.

**Rollback:** N/A (read-only audit).

---

## Phase 1 — Session gateway foundation

**Objective:** PAM session row + launch grant + tunnel connect without changing guacd.

| Task | Owner module | Risk |
|------|--------------|------|
| Define `pam_sessions` schema (additive) | tbPAM backend `db.js` | Low |
| `POST` create session with CyberSIO JWT + permission checks | backend routes/controller | Med |
| Grant signing service (reuse auth-json crypto code or shared secret in vault) | backend + core | Med |
| Gateway filter + synthetic `AuthenticatedUser` | tbpam-core Java | Med |
| Hook `TunnelRequestService` to validate grant not JDBC token | tbpam-core Java | High |
| Feature flag: parallel path with legacy token | both | Low |

**Acceptance:**

- SSH/RDP/VNC/dbshell connect via grant in staging.  
- Legacy token path still works.  

**Rollback:** Disable feature flag; clients use `POST /api/tokens`.

---

## Phase 2 — Feature preservation

| Task | Notes |
|------|--------|
| Inject `pam_session_id` into connection parameters for native loggers | Verify via `command_logs` |
| Recording metadata table + gateway path assignment | Keep filesystem layout |
| SFTP scan regression on grant-based tunnels | In-process only |
| Session terminate API → gateway `deregisterTunnel(sessionToken)` | Link pam-session-terminate.js to PAM API |
| Live monitor: issue read-only grant | Deprecate sharing profile REST gradually |

**Acceptance:** Feature matrix rows green in staging.

**Rollback:** Per-feature flags.

---

## Phase 3 — Authentication & management decoupling

| Task | Notes |
|------|--------|
| tbPAM middleware validates PAM session / CyberSIO, not `HEAD /api/session/` | `authenticate.js` |
| UI stops embedding Guacamole token in URLs | Workbench/history components |
| Restrict Guacamole REST (`/api/session/data/*`) to admin break-glass | Tomcat filter |
| Continue JDBC asset sync OR enable PAM asset catalog | Fix `usePamAssetCatalog` |
| Reduce `guacamoleRbacSync` scope to connection permissions only | Until catalog owns RBAC |

**Acceptance:** Portal works with CyberSIO JWT only; Guac admin APIs unused by normal users.

**Rollback:** Re-enable token validation middleware.

---

## Phase 4 — HA and security hardening

| Task | Notes |
|------|--------|
| Shared storage for recordings + scan-hold | NFS/S3 |
| Session ownership registry (Redis/DB) | Cross-node terminate |
| TLS verify enablement | backend + vault extension |
| Secret rotation | properties, .env, broker keys |
| Durable command event delivery if moving off libpq in guacd | **Only if redesign** — default keep native insert |
| Tenant columns on `command_logs` / sessions | Migrations additive |

**Acceptance:** Two-core failover test; pen test on grant replay.

---

## Phase 5 — Legacy removal

**Only after integration tests pass:**

- Remove unused auth providers (LDAP, openid in core) per environment.  
- Remove `tbpam_token` = Guacamole token mapping.  
- Retire JDBC-backed user login for portal users.  
- Keep: dbshell JAR, sftp extensions, vault JAR, native guacd, tunnel servlets.

**Acceptance:** No dependency on Guacamole authentication token in frontend or PAM API.

---

## Risk register

| Risk | Level | Mitigation |
|------|-------|------------|
| Binary guacd cannot be rebuilt | **High** | Obtain source; archive signed binaries |
| Vault JAR source missing | **High** | Decompile baseline or rewrite against broker OpenAPI |
| sftp-scan-gate classloader conflicts | Med | Integration tests on every WAR build |
| Multi-core terminate | Med | Session registry |
| Token-in-URL leakage | Med | Phase 3 URL change |
| Command logger DB failure | Med | Monitor insert errors; alert (native logs failures) |

---

## Rollback strategy (global)

1. Feature flags revert to Guacamole token login.  
2. Database migrations additive only — no drop columns.  
3. Keep previous WAR + guacd image tags deployable.  
4. Document one-command flag disable in runbook.

---

## Testing gates between phases

- Automated: backend unit tests (`guacamoleRbac.test.js`, session validation tests).  
- Manual: matrix in `tbpam-feature-migration-matrix.md`.  
- Load: tunnel connect storm on single core.  
- Security: grant replay, path traversal on recordings, SFTP hold ID validation.

---

## Dependencies

| Dependency | Phase |
|------------|-------|
| CyberSIO Auth V2 stable `/auth/me` | 1+ |
| Vault broker availability | 1+ |
| PostgreSQL shared | 0+ |
| Optional Redis | 4 |

---

## Suggested implementation order (engineering)

1. `pam_sessions` + create API  
2. Grant crypto + gateway verify  
3. SSH connect E2E  
4. dbshell + vault broker E2E  
5. Command correlation fields  
6. Terminate + pam-session-terminate integration  
7. SFTP + recording player grants  
8. Middleware JWT cutover  
9. HA + cleanup  

---

## References

- Design: `tbpam-pam-session-gateway-design.md`  
- Current state: `tbpam-guacamole-current-state.md`  
- Apache tunnel servlet: https://guacamole.apache.org/doc/guacamole-common/org/apache/guacamole/servlet/GuacamoleHTTPTunnelServlet.html  