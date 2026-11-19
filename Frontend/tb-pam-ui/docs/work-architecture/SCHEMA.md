# Module JSON schema (tbPAM Frontend Work Architecture)

Each PAM page module is described by ONE JSON file in this folder.
The workbook builder reads these files and renders one sheet per module,
matching the layout of `Backend/tbpam-backend/docs/tbPatchManager_Frontend_Work_Architecture .xlsx`.

File name: `<slug>.json` (lowercase, hyphens). One JSON object per file.

## JSON shape

```json
{
  "sheet": "Dashboard",
  "title": "tbPAM Frontend - Dashboard",
  "overview": {
    "Module": "Dashboard",
    "Purpose": "one sentence, max 180 chars",
    "Route": "/pam",
    "Roles": "super_admin (ADMINISTER)",
    "Main files": "src/components/Dashboard.jsx, src/constants/pam_backend_api.js",
    "Technology": "React 18, Vite, Tailwind, react-hot-toast, lucide-react, @tb/cybersio-platform-shared, apiService/api.js",
    "Advanced search": "NA",
    "Backend architecture": "NA",
    "Database / persistence": "NA"
  },
  "features": [
    ["Area", "What it does", "Access / Notes", "Main files"],
    ["Stat cards", "Active sessions, assets, users counts", "All roles", "components/Dashboard.jsx"]
  ],
  "workflows": [
    ["Action", "Frontend flow", "Result"],
    ["Page load", "useEffect -> fetchDashboardData() -> Promise.allSettled", "Widget states updated"]
  ],
  "apis": [
    ["Purpose", "Method", "Endpoint", "Used for"],
    ["Dashboard KPIs", "GET", "/v1/tbpam/dashboard-kpi", "Stat cards"]
  ],
  "logic": [
    ["Area", "Key detail", "File / component"],
    ["Data hook", "allSettled isolates endpoint failures", "components/Dashboard.jsx"]
  ],
  "notes": [
    ["Observation", "Current behaviour", "Follow-up"],
    ["Error UX", "Failures only console.error", "Consider per-widget toasts"]
  ],
  "hierarchy": [
    ["#", "Hierarchy / data flow"],
    ["1", "Dashboard.jsx -> StatCard, charts, Table"]
  ],
  "diagram": "one-line flow: Component -> hook -> apiService -> GET /v1/tbpam/... -> render",
  "figure": "Figure 1 - Dashboard frontend sequence: ..."
}
```

## Rules

- First row of every list is the table header row. Keep it exactly as shown above.
- `features`: 4-8 rows. `workflows`: 3-6 rows. `apis`: 3-10 rows (only endpoints the module really calls).
- `logic`: 3-6 rows. `notes`: 2-4 rows (real observations from the code; if nothing concrete, say so plainly).
- `hierarchy`: 2-4 numbered rows, `->` separated flow.
- Every string <= 220 chars. Use `NA` when a field does not apply.
- File paths are repo-relative from `Frontend/tb-pam-ui/` (e.g. `src/components/Users/Users.jsx`).
- Endpoints are real paths from `src/constants/pam_backend_api.js`; use `GET`/`POST`/`PUT`/`DELETE` and the method the module actually uses.
- Only state what the code shows. No invented features.

## Advanced search

PAM uses simple list search in most tables. In `overview["Advanced search"]` write `NA` unless the
module's code calls an advanced-search hook/service, in which case name the hook and entity.
