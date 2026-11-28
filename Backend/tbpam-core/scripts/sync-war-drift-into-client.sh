#!/usr/bin/env bash
# Copy the few app sources that differ between checked-in tbPAM.war and develop tree.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WAR="${ROOT}/client/tbPAM.war"
SRC="${ROOT}/client/guacamole/src/main/frontend/src/app"

PATHS=(
  client/directives/guacClientNotification.js
  client/directives/guacFileBrowser.js
  client/templates/client.html
  client/templates/guacFileTransfer.html
  client/templates/guacFileTransferManager.html
)

[[ -f "$WAR" ]] || { echo "Missing $WAR"; exit 1; }
[[ -d "$SRC" ]] || { echo "Missing $SRC — clone client repo into client/"; exit 1; }

for rel in "${PATHS[@]}"; do
  dest="$SRC/$rel"
  mkdir -p "$(dirname "$dest")"
  unzip -p "$WAR" "app/$rel" > "$dest"
  echo "synced app/$rel"
done

echo "Done. Rebuild with: cd client && mvn clean package -DskipTests"