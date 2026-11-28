#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MODULE_DIR="$SCRIPT_DIR/guacamole-auth-ldap"
CORE_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
EXT_DIR="$CORE_ROOT/config/guacamole/extensions"
JAR_NAME="guacamole-auth-ldap-1.6.0.jar"

echo "==> Building guacamole-auth-ldap (profile attributes for LDAP users)"
( cd "$MODULE_DIR" && mvn -q package -DskipTests )

BUILT="$MODULE_DIR/target/$JAR_NAME"
if [[ ! -f "$BUILT" ]]; then
  echo "Expected jar not found: $BUILT" >&2
  exit 1
fi

mkdir -p "$EXT_DIR"
cp -f "$BUILT" "$EXT_DIR/$JAR_NAME"
echo "==> Installed $EXT_DIR/$JAR_NAME"