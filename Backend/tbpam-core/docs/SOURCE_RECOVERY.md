# Recovering tbPAM-core source from `tbPAM.war` + upstream clones

## Layout (flat — repo root = clone root)

| Path | Branch | Role |
|------|--------|------|
| `client/` (git root) | `develop` | Maven superproject — **build** `guacamole.war` → `client/tbPAM.war` |
| `client/tbPAM.war` | — | Deploy artifact (binary or Maven output) |
| `frontend-patches/pam-session-terminate.js` | — | Post-build via `scripts/patch-tbpam-war.sh` until in source |
| `server/` (git root) | `feat/db-shell-logging` | guacd + protocol **source** |
| `server/prebuilt/usr/` | — | Prebuilt guacd/libs for Docker (`COPY server/prebuilt/usr/`) |
| `config/guacamole/extensions/*.jar` | — | Built from `client/extensions/*` Maven modules |

## Clone commands (into `client/` and `server/` directly)

```bash
cd Backend/tbpam-core/client
git clone -b develop https://github.com/tb-ShashwatDwivedi/guacamole-client-1.6.0.git .

cd ../server
# move prebuilt aside first if refreshing clone
mkdir -p prebuilt && mv usr prebuilt/usr 2>/dev/null || true
git clone -b feat/db-shell-logging https://github.com/tb-ShashwatDwivedi/guacamole-server.git .
```

## WAR vs `develop`

- **`pamModeService.js`** and **`indexController.js`** — match `develop` under `guacamole/src/main/frontend/src/app/`.
- After `./scripts/sync-war-drift-into-client.sh`, **`app/`** should match the checked-in WAR (5 file drift).
- **`pam-session-terminate.js`** — WAR + `frontend-patches/` only until merged into Maven tree.

## Recovery workflow

### 1. Compare

```bash
cd Backend/tbpam-core
./scripts/compare-war-to-client-src.sh
```

### 2. Sync WAR drift into sources

```bash
./scripts/sync-war-drift-into-client.sh
```

### 3. Build client WAR

```bash
cd client
mvn clean package -DskipTests
cp guacamole/target/guacamole-*.war tbPAM.war
cd ..
./scripts/patch-tbpam-war.sh
```

### 4. Build server (optional — replaces `server/prebuilt/usr`)

Autotools from `server/configure.ac`. Install to a staging prefix, then sync into `server/prebuilt/usr/` for Docker.

### 5. Extensions

```bash
cd client
mvn clean package -DskipTests -pl extensions/sftp-scan-gate,extensions/guacamole-vault,... -am
```

Copy `extensions/*/target/*.jar` → `config/guacamole/extensions/`.

## Keep old WAR backups

Retain `tbPAM.war.bak.*` until Maven-built WAR + patch passes regression.

## Git note

`Backend/tbpam-core/.gitignore` ignores `client/.git/` and `server/.git/` — clones stay local unless you use submodules.