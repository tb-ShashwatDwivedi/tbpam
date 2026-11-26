# Admin session kill — session-ended UI and no reconnect on refresh

`frontend-patches/pam-session-terminate.js` is baked into `client/tbPAM.war` by `scripts/patch-tbpam-war.sh`.

## Behavior

1. **Admin kill**: after a 12s connect grace, polls every 2s; if the tunnel UUID was in `activeConnections` and then drops off, ends the session. Also ends on Guacamole `SESSION_CLOSED` / tunnel `CLOSED` (after grace). Poll never kills if the UUID was never listed (workbench false-positive guard).
2. **Terminated flag** is stored per launch token (`GUAC_PAM_SESSION_TERMINATED:<token>`). On refresh, `index` guards rebroadcast `guacPamSessionEnded` so the Cybersio screen shows before reconnect.
2. **Tunnel close / SESSION_CLOSED (`0x020B`)**: same path.
3. **Refresh**: `GUAC_PAM_SESSION_TERMINATED` stays in `sessionStorage` for the same launch token; reload shows session-ended instead of opening a new client.
4. **New launch** from Cybersio with a new `token` or `key` clears the terminated flag.

## Rebuild WAR after editing the patch

```bash
cd Backend/tbpam-core
chmod +x scripts/patch-tbpam-war.sh
./scripts/patch-tbpam-war.sh
```

The patch must register on `angular.module('client')`, not a new module (otherwise `index` never loads it).

Redeploy the core image or restart Tomcat with the updated `tbPAM.war`.