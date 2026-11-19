# TBVA-style module JSON schema (tbPAM Frontend Work Architecture)

The tbPAM workbook follows the **tbVA narrative architecture format**: each page module gets one
sheet with six numbered sections (same section skeleton as
`docs/TBVA_work_architecture_doc_frontend (1).xlsx`).

Builder: `build_workbook_tbva.py` — reads `modules-tbva/<slug>.json` and renders
`../tbPAM_work_architecture_doc_frontend.xlsx`.

## Source of facts (important)

`modules/<slug>.json` already holds code-grounded findings for the same page (features, workflows,
APIs, logic, notes). **Read it first** and reuse its content; then open source files only where a
TBVA section needs more detail (state/handlers, validation rules, API constant names).
Never restate anything the code does not show.

## File JSON shape

```json
{
  "sheet": "Assets",
  "module": "Assets",
  "route": "/pam/assets",
  "roles": "super_admin (ADMINISTER)",
  "purpose": "one paragraph, 200-400 chars, describing what the user does on this page",

  "architecture_extra": [["Component", "Technology / Pattern", "Responsibility"], ["Data fetching", "getApiData helper", "..."]],

  "components": [["Component", "Source / Location", "Frontend Responsibility"], ["Assets", "src/components/Assets/Assets.jsx", "..."]],
  "shared_components": [["Shared Item", "Origin", "Usage"], ["Table", "@tb/cybersio-platform-shared", "..."]],

  "workflow_1_title": "3.1 Asset Lifecycle",
  "workflow_1": [["Step", "User Action", "Frontend Processing"], ["1. Open page", "...", "..."]],
  "workflow_3_title": "3.3 Table Operations",
  "workflow_3": [["Operation", "Frontend Behavior"], ["Create", "..."]],

  "diagram": "Assets.jsx -> shared Table -> getApiData -> /v1/tbpam/assets_list -> render",

  "api_endpoints": [["Method", "API Constant", "Path Pattern"], ["GET", "API.ASSETS_LIST", "/v1/tbpam/assets_list"]],
  "api_flow": [["Layer", "Responsibility"], ["API constants", "..."]],

  "state": [["State / Handler", "Purpose", "Used In"], ["searchQuery", "...", "..."]],
  "logic": [["Logic", "Implementation", "Result"], ["...", "...", "..."]],
  "validation": [["Area", "Rule", "Component"], ["...", "...", "..."]],

  "assumptions": [["Item", "Detail"], ["...", "..."]]
}
```

## Rules

- First row of every list is the table header — copy it exactly as shown above.
- The builder injects these for you (do NOT include them):
  - section 1.1 document info (Project Name / Product / Module / Scope / Version / Prepared By / Date) and the Purpose label row
  - the common 1.2 architecture rows (framework, styling, routing/RBAC, API layer, notifications, icons, shared UI) — you only add module-specific rows in `architecture_extra`
  - the whole 6.1 Frontend Dependencies table (React 18.3.1, react-router-dom 7.8.0, tailwindcss 3.4.17, react-hot-toast 2.5.2, lucide-react 0.539.0, axios 1.11.0, jspdf 3.0.4, @tb/cybersio-platform-shared)
  - the section titles and the 2.2 / 4.2 headers
- `components`: 4-8 rows. `shared_components`: 3-6 rows.
- `workflow_1`: 4-7 rows (Step | User Action | Frontend Processing). `workflow_3`: 3-6 rows (Operation | Frontend Behavior).
- `api_endpoints`: 3-10 rows (Method | API Constant | Path Pattern). Use the constant name from `src/constants/pam_backend_api.js` (e.g. `API.ASSETS_LIST`) when the constant exists, otherwise write the inline literal.
- `api_flow`: 3-5 rows. `state`: 3-7 rows. `logic`: 3-6 rows. `validation`: 3-6 rows. `assumptions`: 2-4 rows.
- Every string <= 240 chars. Use "NA" when a section truly does not apply.
- File paths are relative to `Frontend/tb-pam-ui/` (e.g. `src/components/Assets/Assets.jsx`).
- Write only the files assigned to you in `modules-tbva/`.
