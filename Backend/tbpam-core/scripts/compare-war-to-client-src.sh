#!/usr/bin/env bash
# Diff checked-in tbPAM.war against guacamole-client develop frontend sources.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WAR="${ROOT}/client/tbPAM.war"
SRC="${ROOT}/client/guacamole/src/main/frontend/src/app"
PATCH="${ROOT}/frontend-patches"

if [[ ! -f "$WAR" ]]; then
  echo "Missing WAR: $WAR" >&2
  exit 1
fi
if [[ ! -d "$SRC" ]]; then
  echo "Missing client source: $SRC" >&2
  echo "Clone: git clone -b develop https://github.com/tb-ShashwatDwivedi/guacamole-client-1.6.0.git ${ROOT}/client" >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
unzip -q "$WAR" -d "$TMP/war"

echo "━━━━ app/ source (WAR vs develop) ━━━━"
diff -rq "$SRC" "$TMP/war/app" || true

echo ""
echo "━━━━ WAR-only top-level patches (not in Maven tree) ━━━━"
for f in pam-session-terminate.js sftp-scan-gate.js sftp-scan-gate.css; do
  if [[ -f "$TMP/war/$f" ]]; then
    if [[ -f "$PATCH/pam-session-terminate.js" && "$f" == pam-session-terminate.js ]]; then
      echo "  $f — in WAR + frontend-patches/ (post-build patch)"
    else
      echo "  $f — in WAR (check extensions/ or patch pipeline)"
    fi
  fi
done

if [[ -f "$SRC/auth/service/pamModeService.js" ]]; then
  echo ""
  echo "━━━━ pamModeService (should match) ━━━━"
  if diff -q "$SRC/auth/service/pamModeService.js" "$TMP/war/app/auth/service/pamModeService.js" 2>/dev/null; then
    echo "  OK: identical"
  else
    echo "  DIFF: port from WAR or update develop"
  fi
fi

if [[ -f "$SRC/index/controllers/indexController.js" ]]; then
  echo ""
  echo "━━━━ indexController (should match) ━━━━"
  if diff -q "$SRC/index/controllers/indexController.js" "$TMP/war/app/index/controllers/indexController.js" 2>/dev/null; then
    echo "  OK: identical"
  else
    echo "  DIFF: port from WAR or update develop"
  fi
fi