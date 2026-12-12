# PAM Session Gateway — Implementation Milestone 1 (SSH Pilot)

## Enablement

**Backend**

- `PAM_SESSION_GATEWAY_ENABLED` defaults **on** (`false` to disable).
- `CYBERSIO_API_URL` and IAM JWT on requests to `POST /v1/tbpam/pam/sessions`.

**Frontend (Vite dev / webpack build)**

- `PAM_SESSION_GATEWAY_ENABLED` defaults **on** (`false` to disable).

**Core (Tomcat)**

- Build: `Backend/tbpam-core/scripts/build-client-war.sh` (Maven `com.tbpam.pam.*` + `patch-tbpam-war.sh` for `pam-launch.html`).
- Redeploy `client/tbPAM.war` to Tomcat.

**SFTP Scan Gate**

- Default **off**: `TBPAM_SFTP_SCAN_GATE_ENABLED` unset/false; UI `SFTP_SCAN_GATE_ENABLED = false`.

## New API

`POST /v1/tbpam/pam/sessions` (CyberSIO IAM bearer, permission `tbpam.workbench_assets.read`)

Request: `{ "connectionId": 123, "protocol": "ssh" }`

Response: `{ "success": true, "data": { "pamSessionId", "launchGrant", "clientLaunchUrl", "tunnelPath", ... } }` — **no Guacamole authToken**.

## Core tunnel

`GET/POST /tbPAM/pam-tunnel` — `PamLaunchTunnelServlet` validates `pam_launch_grant`, loads JDBC connection config, opens **existing guacd**.

Source: `Backend/tbpam-core/client/guacamole/src/main/java/com/tbpam/pam/`.

## End-to-end alignment checklist

| Step | Component | Verification |
|------|-----------|--------------|
| API | `POST /v1/tbpam/pam/sessions` | `authenticateIam` + `tbpam.workbench_assets.read`; body `{ connectionId, protocol: "ssh" }` |
| UI | Workbench SSH connect | `POST` sessions → `pam-launch.html` (no `?token=` on URL) |
| Core | `tbPAM.war` | `PamLaunchTunnelServlet`, `pam-launch.html` deployed (`docker compose build tbpam-core`) |
| IAM | CyberSIO roles | Users hold `tbpam.workbench_assets.read` (seed from tbPAM `permissions.json` or IAM admin) |
| Env | `tbpam-backend` | `CYBERSIO_API_URL`, `PAM_SESSION_GATEWAY_ENABLED=true` |

## Risk status (milestone 1)

| Risk | Status |
|------|--------|
| WAR not rebuilt (`PamLaunchTunnelServlet`) | **Mitigated** — run `build-client-war.sh`; verify `WEB-INF/classes/com/tbpam/pam/PamLaunchTunnelServlet.class` in `tbPAM.war`. |
| `pam-launch.html` script deps | **Mitigated** — loads `Blob.js`, `datalist-polyfill.min.js`, `guacamole-common-js/all.min.js` (same as main client `index.html`). |
| Vault JAR binary-only | **Mitigated (launch path)** — vault prep uses `getLinuxCreds` / break-glass via `pamConnectionVaultPrep.js` (no Guacamole admin `POST /api/tokens`). guacd still loads `guacamole-vault-extension` JAR at runtime unchanged. |
| Command correlation | **Mitigated** — gateway sets `asset-id` = JDBC connection id string, `connection_session_id` / `session_id` = `pam_session_id` (aligned with `AbstractGuacamoleTunnelService`). Ops: validate `command_logs` after one SSH session. |
| Gateway off by default | **Resolved** — backend + frontend default **on**; set `PAM_SESSION_GATEWAY_ENABLED=false` to roll back. |