#!/usr/bin/env python3
"""Guide §8.3 filter: copy only YARA files that compile (with CAPE's yara-python + externals), no duplicate rule names."""
import os
import re
import sys

import yara

src_dir, dst_dir = sys.argv[1], sys.argv[2]
os.makedirs(dst_dir, exist_ok=True)
RULE_RE = re.compile(r"^\s*(?:private\s+|global\s+)*rule\s+([A-Za-z_][A-Za-z0-9_]*)", re.MULTILINE)
seen, kept, skipped = set(), 0, 0
for root, _, files in os.walk(src_dir):
    for fname in sorted(files):
        if not fname.endswith((".yar", ".yara")):
            continue
        path = os.path.join(root, fname)
        try:
            content = open(path, encoding="utf-8").read()
        except UnicodeDecodeError:
            skipped += 1
            continue
        names = RULE_RE.findall(content)
        if not names or any(n in seen for n in names) or os.path.exists(os.path.join(dst_dir, fname)):
            skipped += 1
            continue
        try:
            yara.compile(filepath=path, externals={"filename": ""})
        except yara.Error:
            skipped += 1
            continue
        with open(os.path.join(dst_dir, fname), "w") as f:
            f.write(content)
        seen.update(names)
        kept += 1
print(f"Kept: {kept}  Skipped: {skipped}  Unique rules: {len(seen)}")
