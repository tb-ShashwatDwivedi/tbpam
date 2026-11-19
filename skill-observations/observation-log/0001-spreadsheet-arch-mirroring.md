---
id: 1
title: "Mirroring a reference workbook onto a sibling codebase needs a JSON schema + generator split"
status: open
type: open-source
skill: []
proposes_skill: ["reference-doc-mirroring"]
target_file: []
siblings_checked: "family-name: none declared in skill-observations/skill-families.md - checked, instance-specific, no propagation"
area: "document generation / codebase documentation"
date: 2026-11-19
session_context: "Rebuilding a frontend work-architecture workbook for a sibling product in the same monorepo, mirroring an existing spreadsheet's sheet layout and styling."
parked_until:
resolved:
resolution:
reference:
commands_verified:
---

**Issue:** A reference spreadsheet (one sheet per page, fixed 7-section layout, styled headers, embedded flow-diagram PNGs) had to be reproduced for a different application. Writing every sheet's cell content directly into an .xlsx script is slow and burns context, and letting several agents write spreadsheet fragments produces inconsistent structure and no way to regenerate.

**Suggested improvement:** Split the job into three artifacts: (1) a JSON schema file (read by all workers) defining the exact section tables and header rows, (2) one JSON file per page written by parallel workers from the real source code, and (3) a generator script that reads those JSON files and renders the styled workbook plus the diagram images. The generator is then the single source of truth for layout and styling, so layout changes cost one edit instead of N.

**Principle:** When reproducing a structured document across many similar items, separate content (per-item data files) from rendering (one generator) and pin the format in a machine-checkable schema file that every producer reads; parallelism then scales content without risking structural drift, and the result stays regenerable.

**Second instance (19-11-2026, tbVA → tbPAM):** Applied the same split to a second, differently-formatted reference workbook (narrative 6-section architecture docs instead of a fixed 7-section layout). The reused stage-1 facts were converted by parallel workers into a new-format schema, and one generator switched layout, styling and diagram rendering. What made it cheap: stage-1 JSONs are format-independent facts, so a new target format costs a schema + a generator, not new research. Two defects surfaced only at build time and were fixed structurally in the generator (repeated header rows inside a section table, and rows of inconsistent width) rather than in the 44 content files.
