#!/usr/bin/env bash
# Bake frontend patches into client/tbPAM.war (run from tbpam-core root).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WAR="${ROOT}/client/tbPAM.war"
PATCH_JS="${ROOT}/frontend-patches/pam-session-terminate.js"
PATCH_LAUNCH="${ROOT}/frontend-patches/pam-launch.html"
MARKER='pam-session-terminate.js'
TMP="$(mktemp -d)"
CACHE_BUST="$(date +%Y%m%d%H%M)"

cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

if [[ ! -f "$WAR" ]]; then
  echo "Missing WAR: $WAR" >&2
  exit 1
fi

unzip -q "$WAR" -d "$TMP"
cp "$PATCH_JS" "$TMP/pam-session-terminate.js"
cp "$PATCH_LAUNCH" "$TMP/pam-launch.html"

INDEX="$TMP/index.html"
python3 - "$INDEX" "$MARKER" "$CACHE_BUST" <<'PY'
import re
import sys

path, marker, cache_bust = sys.argv[1:4]
text = open(path, encoding='utf-8').read()
tag = f'<script src="pam-session-terminate.js?v={cache_bust}"></script>'
needle = '<script src="sftp-scan-gate.js"></script>'

if marker not in text:
    if needle in text:
        text = text.replace(needle, needle + '\n' + tag, 1)
    else:
        needle2 = '<script src="app.js'
        if needle2 not in text:
            raise SystemExit(f'index.html: cannot find insertion point in {path}')
        text = text.replace(needle2, tag + '\n' + needle2, 1)
else:
    text = re.sub(
        r'<script src="pam-session-terminate\.js[^"]*"></script>',
        tag,
        text,
        count=1,
    )
open(path, 'w', encoding='utf-8').write(text)
print(f'Patched {path} ({tag})')
PY

python3 - "$TMP" "$WAR" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1:3]
with zipfile.ZipFile(dst, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for root, _dirs, files in os.walk(src):
        for name in files:
            path = os.path.join(root, name)
            arc = os.path.relpath(path, src)
            zf.write(path, arc)
print(f'Updated {dst}')
PY