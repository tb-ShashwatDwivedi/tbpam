#!/usr/bin/env bash
# Download PostgreSQL JDBC into config/guacamole/lib/postgresql.jar (build machine with internet).
set -euo pipefail

VERSION="${POSTGRESQL_JDBC_VERSION:-42.7.4}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
LIB_DIR="${CORE_DIR}/config/guacamole/lib"
DEST="${LIB_DIR}/postgresql.jar"
MIN_BYTES=512000

URL="https://repo1.maven.org/maven2/org/postgresql/postgresql/${VERSION}/postgresql-${VERSION}.jar"
TMP="$(mktemp)"

cleanup() { rm -f "$TMP"; }
trap cleanup EXIT

mkdir -p "$LIB_DIR"
echo "Downloading postgresql-${VERSION}.jar..."
if ! wget -q --timeout=120 "$URL" -O "$TMP"; then
    curl -fsSL --connect-timeout 120 "$URL" -o "$TMP"
fi

size=$(stat -c%s "$TMP")
if [ "$size" -lt "$MIN_BYTES" ]; then
    echo "ERROR: Download looks invalid (${size} bytes). Expected >= ${MIN_BYTES}." >&2
    exit 1
fi

rm -f "$DEST"
cp "$TMP" "$DEST"
echo "Installed ${DEST} ($(stat -c%s "$DEST") bytes)"
