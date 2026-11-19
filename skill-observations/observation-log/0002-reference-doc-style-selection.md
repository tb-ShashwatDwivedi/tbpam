---
id: 2
title: "A reference workbook can hold several sheet styles - identify the canonical one before templating"
status: open
type: open-source
skill: []
proposes_skill: ["reference-doc-mirroring"]
target_file: []
siblings_checked: "family-name: none declared in skill-observations/skill-families.md - checked, instance-specific, no propagation"
area: "document generation / template fidelity"
date: 2026-11-19
session_context: "Rebuilding a frontend architecture workbook for a sibling product; the reference workbook mixed a six-section narrative module sheet with a ten-section per-page sheet format, and the first build followed the wrong one."
parked_until:
resolved:
resolution:
reference:
commands_verified:
---

**Issue:** The reference spreadsheet contained two different per-sheet layouts: one sheet used a six-section narrative (Overview / Components / Workflows / API / State / Dependencies) with a single diagram, while the page sheets used a ten-section format (Overview, Architecture Diagram, Page Layout, Component Hierarchy, Data Flow, API Integration, Data Transformation, State Management, Loading and Error Handling, Dependencies) with four figures per sheet. Sampling a single sheet and templating from it produced a document the user rejected as "not the right layout" - the structure matched a real sheet but not the dominant one.

**Suggested improvement:** Before templating from a reference document, enumerate every sheet first: list the section headings, figure counts and column counts per sheet, and cluster them into layout families. Then confirm which family is the canonical "per module" layout when more than one exists. Only after that, extract the styles of a representative sheet from the chosen family.

**Principle:** When a reference artefact contains multiple structural variants, the variance must be measured across the whole artefact before its structure is copied; one representative sample is a guess, and a guess at the wrong variant produces output that is internally consistent but off-target.
