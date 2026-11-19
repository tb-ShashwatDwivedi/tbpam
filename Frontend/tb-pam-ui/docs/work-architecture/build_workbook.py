#!/usr/bin/env python3
"""Build tbPAM_Frontend_Work_Architecture.xlsx from module JSON files.

Mirrors the layout/styling of tbPatchManager_Frontend_Work_Architecture .xlsx:
one sheet per page module + Index + Shared sheet, with 7 numbered sections and
a generated architecture diagram (PNG) per module.
"""
import json
import os
import textwrap

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
MODULES = os.path.join(BASE, "modules")
DIAGRAMS = os.path.join(BASE, "diagrams")
OUT = os.path.abspath(os.path.join(BASE, "..", "tbPAM_Frontend_Work_Architecture.xlsx"))

NAVY = "1F4E79"
LIGHT = "DDEBF7"
GREY = "595959"

TITLE_F = Font(name="Calibri", size=16, bold=True, color=NAVY)
SEC_F = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
SUB_F = Font(name="Calibri", size=11, bold=True, color=NAVY)
HDR_F = Font(name="Calibri", size=10.5, bold=True, color="FFFFFF")
BODY_F = Font(name="Calibri", size=10, color="000000")
CAP_F = Font(name="Calibri", size=9.5, color=GREY)

NAVY_FILL = PatternFill("solid", fgColor=NAVY)
LIGHT_FILL = PatternFill("solid", fgColor=LIGHT)

THIN = Side(style="thin")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP_TOP = Alignment(vertical="top", wrap_text=True)
CENTER = Alignment(vertical="center", wrap_text=True)

ORDER = [
    "dashboard", "users", "user-groups", "assets", "accounts", "asset-permissions",
    "asset-settings", "workbench-assets", "workflow-policies", "request-access",
    "my-asset-requests", "all-asset-requests", "command-request", "command-asset-requests",
    "command-request-logs", "vault-dashboard", "secret-engines", "access-authentication",
    "acl-policies", "command-acl", "script-manager", "active-connections",
    "history-connections", "audit-logs", "command-monitoring", "file-transfer-logs",
    "user-activity", "session-audit-logs", "anomalies-overview", "anomaly-triage",
    "anomaly-detail", "anomaly-sessions", "privileged-users", "anomaly-configuration",
    "scanner-integration", "file-review", "file-activity-log", "direct-access-linux",
    "direct-access-windows", "syslog-configuration", "email", "domain", "ip-reputation",
    "reports",
]

SHEET_LABELS = {
    "dashboard": "Dashboard", "users": "Users", "user-groups": "User Groups",
    "assets": "Assets", "accounts": "Accounts", "asset-permissions": "Asset Permissions",
    "asset-settings": "Asset Settings", "workbench-assets": "Asset Connections",
    "workflow-policies": "Workflow Policies", "request-access": "Request Access",
    "my-asset-requests": "My Asset Requests", "all-asset-requests": "All Asset Requests",
    "command-request": "Command Request", "command-asset-requests": "Command Asset Requests",
    "command-request-logs": "Command Request Logs", "vault-dashboard": "Vault Dashboard",
    "secret-engines": "Secret Engines", "access-authentication": "Access",
    "acl-policies": "ACL Policies", "command-acl": "Command ACL",
    "script-manager": "Script Manager", "active-connections": "Active Connections",
    "history-connections": "History Connections", "audit-logs": "Audit Logs",
    "command-monitoring": "Command Monitoring", "file-transfer-logs": "File Transfer Logs",
    "user-activity": "User Activity", "session-audit-logs": "Session Audit Logs",
    "anomalies-overview": "Anomalies Overview", "anomaly-triage": "Anomaly Triage",
    "anomaly-detail": "Anomaly Detail", "anomaly-sessions": "Active Sessions",
    "privileged-users": "Privileged Users", "anomaly-configuration": "Anomaly Configuration",
    "scanner-integration": "Scanners Integration", "file-review": "File Review",
    "file-activity-log": "File Activity Log", "direct-access-linux": "Direct Access - Linux",
    "direct-access-windows": "Direct Access - Windows",
    "syslog-configuration": "Syslog Configuration", "email": "Email",
    "domain": "Domain", "ip-reputation": "IP Reputation", "reports": "Reports",
}


def font(size, bold=False):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def wrap(text, width=26):
    text = text.replace("->", "-> ")
    return textwrap.wrap(text, width=width) or [""]


def make_diagram(text, path, caption):
    """Render a simple flow diagram PNG for a module."""
    steps = [s.strip() for s in text.split("->") if s.strip()]
    if not steps:
        steps = [caption]
    W, H = 1180, 700
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    f = font(17)
    fs = font(14)
    fc = font(13)

    d.text((20, 14), "tbPAM Frontend - " + caption, fill="#1F4E79", font=font(21, True))

    cols = 3
    bw, bh = 340, 108
    gx, gy = 55, 45
    x0, y0 = 30, 70
    pos = []
    for i, step in enumerate(steps):
        r, c = divmod(i, cols)
        x = x0 + c * (bw + gx)
        y = y0 + r * (bh + gy)
        pos.append((x, y))
    max_rows = (len(steps) + cols - 1) // cols
    if y0 + max_rows * (bh + gy) > H - 30:
        scale = (H - 30 - y0) / max_rows / (bh + gy)
        bh = int(bh * scale)
        pos = []
        for i, step in enumerate(steps):
            r, c = divmod(i, cols)
            pos.append((x0 + c * (bw + gx), y0 + r * (bh + gy)))

    for i, step in enumerate(steps):
        x, y = pos[i]
        d.rounded_rectangle([x, y, x + bw, y + bh], radius=12, fill="#DDEBF7", outline="#1F4E79", width=3)
        lines = wrap(step, 30)[:4]
        lh = 20
        ty = y + (bh - lh * len(lines)) / 2
        for j, line in enumerate(lines):
            tw = d.textlength(line, font=fs)
            d.text((x + (bw - tw) / 2, ty + j * lh), line, fill="#1F3864", font=fs)
        if i:
            px, py = pos[i - 1]
            if py == y:
                ax = px + bw
                ay = y + bh / 2
                d.line([ax + 6, ay, x - 8, ay], fill="#1F4E79", width=3)
                d.polygon([(x - 8, ay), (x - 24, ay - 7), (x - 24, ay + 7)], fill="#1F4E79")
            else:
                ax = px + bw / 2
                d.line([ax, py + bh + 6, ax, y - 10], fill="#1F4E79", width=3)
                d.polygon([(ax, y - 8), (ax - 7, y - 24), (ax + 7, y - 24)], fill="#1F4E79")
    d.rectangle([0, H - 24, W, H], fill="#F2F2F2")
    d.text((16, H - 21), "Figure - " + caption + " frontend flow", fill="#595959", font=fc)
    img.save(path)
    return path


def set_widths(ws):
    for col, w in zip("ABCD", (28, 46, 40, 46)):
        ws.column_dimensions[col].width = w
    ws.sheet_view.showGridLines = False


def section(ws, row, text):
    ws.cell(row=row, column=1, value=text)
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=4)
    for c in range(1, 5):
        cell = ws.cell(row=row, column=c)
        cell.font = SEC_F
        cell.fill = NAVY_FILL
        cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[row].height = 22
    return row + 1


def sub(ws, row, text):
    ws.cell(row=row, column=1, value=text)
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=4)
    for c in range(1, 5):
        cell = ws.cell(row=row, column=c)
        cell.font = SUB_F
        cell.fill = LIGHT_FILL
        cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[row].height = 18
    return row + 1


def table(ws, row, rows, ncols=4):
    """rows[0] is the header row."""
    for i, r in enumerate(rows):
        for c in range(ncols):
            val = r[c] if c < len(r) and r[c] is not None else ""
            cell = ws.cell(row=row + i, column=c + 1, value=val)
            if i == 0:
                cell.font = HDR_F
                cell.fill = NAVY_FILL
                cell.alignment = CENTER
                cell.border = BORDER
            else:
                cell.font = BODY_F
                cell.alignment = WRAP_TOP
                cell.border = BORDER
        if i == 0:
            for c in range(2, ncols + 1):
                ws.merge_cells(start_row=row, start_column=c, end_row=row, end_column=ncols)
            ws.row_dimensions[row].height = 17.5
        else:
            ws.row_dimensions[row].height = 17.5
    return row + len(rows)


def kv_table(ws, row, pairs):
    """Key/value table: label in A, value merged B:D."""
    hdr = table(ws, row, [["Item", "Details"]], ncols=2)
    r = hdr
    for k, v in pairs:
        ws.cell(row=r, column=1, value=k)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=4)
        cell = ws.cell(row=r, column=2, value=v)
        for c in range(1, 5):
            cc = ws.cell(row=r, column=c)
            cc.font = BODY_F
            cc.alignment = WRAP_TOP
            cc.border = BORDER
        ws.cell(row=r, column=1).font = Font(name="Calibri", size=10, bold=True)
        ws.row_dimensions[r].height = 17.5
        r += 1
    return r


def build_module_sheet(wb, data, slug):
    ws = wb.create_sheet(data["sheet"][:31])
    set_widths(ws)
    ws.cell(row=2, column=1, value=data.get("title") or ("tbPAM Frontend - " + data["sheet"]))
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=4)
    ws["A2"].font = TITLE_F
    ws.row_dimensions[2].height = 26

    r = 5
    r = section(ws, r, "1. Module Overview")
    ov = data.get("overview", {})
    pairs = [
        ("Project", "tbPAM Frontend (tb-pam-ui)"),
        ("Module", ov.get("Module", data["sheet"])),
        ("Purpose", ov.get("Purpose", "")),
        ("Route", ov.get("Route", "")),
        ("Roles", ov.get("Roles", "")),
        ("Main files", ov.get("Main files", "")),
        ("Technology", ov.get("Technology", "")),
        ("Advanced search", ov.get("Advanced search", "NA")),
        ("Backend architecture", "NA"),
        ("Database / persistence", "NA"),
    ]
    r = kv_table(ws, r, pairs)
    r += 1

    r = section(ws, r, "2. Main Screen and Features")
    r = table(ws, r, data.get("features", []))
    r += 1

    r = section(ws, r, "3. Important Workflows")
    r = table(ws, r, data.get("workflows", []))
    r += 1

    r = section(ws, r, "4. API Summary")
    r = table(ws, r, data.get("apis", []))
    r += 1

    r = section(ws, r, "5. Important Logic and Files")
    r = table(ws, r, data.get("logic", []))
    r += 1

    r = section(ws, r, "6. Notes to Keep in Mind")
    r = table(ws, r, data.get("notes", []))
    r += 1

    r = section(ws, r, "7. Frontend Architecture")
    r = sub(ws, r, "7.1 Component Hierarchy")
    r = table(ws, r, data.get("hierarchy", []))
    r += 1

    r = sub(ws, r, "7.2 Architecture Diagram")
    diagram_row = r
    png = os.path.join(DIAGRAMS, slug + ".png")
    make_diagram(data.get("diagram", data.get("figure", "")), png, data["sheet"])
    img = XLImage(png)
    img.width = 1180
    img.height = 700
    ws.add_image(img, "A%d" % diagram_row)
    # reserve space for the image
    r = diagram_row + 36
    cap = ws.cell(row=r, column=1, value=data.get("figure") or ("Figure 1 - " + data["sheet"] + " frontend flow."))
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=4)
    cap.font = CAP_F
    cap.alignment = WRAP_TOP
    r += 2

    r = sub(ws, r, "7.3 Backend / Database Architecture")
    r = kv_table(ws, r, [("Backend architecture", "NA"), ("Database schema / source tables", "NA")])
    ws.freeze_panes = "A6"
    return ws


def build_index(wb, modules):
    ws = wb.create_sheet("Index")
    set_widths(ws)
    ws.cell(row=2, column=1, value="tbPAM Frontend - Work and Architecture")
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=4)
    ws["A2"].font = TITLE_F
    ws.row_dimensions[2].height = 26

    r = 4
    r = section(ws, r, "Document Information")
    r = kv_table(ws, r, [
        ("Project Name", "tbPAM Frontend (tb-pam-ui)"),
        ("Product", "tbPAM (Privileged Access Management)"),
        ("Scope", "Frontend architecture only. Backend architecture and database rows are marked NA."),
        ("Document Version", "1.0"),
        ("Prepared By", "Saurabh Singh"),
        ("Date", "19-11-2026"),
        ("Technology stack (shared)",
         "React 18, React Router, Vite, Tailwind CSS, react-hot-toast, lucide-react, @tb/cybersio-platform-shared "
         "(Table, Modal, Card, charts), api helpers in src/utils/api.js and src/utils/api_new.js, RBAC via "
         "src/constants/pam_navigation.js"),
    ])
    r += 1

    r = section(ws, r, "Page Index (one sheet per page)")
    rows = [["Sheet / Page", "Route", "Roles", "Advanced Search"]]
    for slug in ORDER:
        m = modules.get(slug)
        if not m:
            continue
        ov = m.get("overview", {})
        rows.append([
            m["sheet"], ov.get("Route", ""), ov.get("Roles", ""), ov.get("Advanced search", "NA"),
        ])
    r = table(ws, r, rows)
    r += 1

    r = section(ws, r, "Sheet layout")
    layout = [
        ["1. Module Overview", "Project, module, purpose, route, main files, technology / roles, backend architecture (NA), database (NA)"],
        ["2. Main Screen and Features", "Area, what it does, access / notes, main files"],
        ["3. Important Workflows", "Action, frontend flow, result"],
        ["4. API Summary", "Purpose, method, endpoint, used for"],
        ["5. Important Logic and Files", "Area, key detail, file / component"],
        ["6. Notes to Keep in Mind", "Observation, current behaviour, follow-up"],
        ["7. Frontend Architecture", "Component hierarchy plus frontend architecture / workflow diagram"],
    ]
    r = table(ws, r, layout, ncols=2)
    r += 1
    ws.cell(row=r, column=1,
            value="NA = not applicable to the frontend (backend architecture, database, server-only logic) "
                  "or not specified for that page.")
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=4)
    ws.cell(row=r, column=1).font = CAP_F
    ws.cell(row=r, column=1).alignment = WRAP_TOP
    ws.freeze_panes = "A6"
    return ws


SHARED = {
    "sheet": "Shared - Common Services",
    "title": "tbPAM Frontend - Shared - Common Services",
    "overview": {
        "Module": "Shared - Common Services",
        "Purpose": "Cross-cutting frontend services used by every PAM page (HTTP layer, RBAC, shared UI, validation)",
        "Route": "NA",
        "Roles": "NA",
        "Main files": "src/utils/api.js, src/utils/api_new.js, src/constants/pam_navigation.js, src/constants/constants.js, src/hooks/*, src/components/Common/*",
        "Technology": "React 18, React Router, Vite, Tailwind CSS, react-hot-toast, lucide-react, @tb/cybersio-platform-shared",
        "Advanced search": "NA - PAM lists use simple search (page, limit, search) only",
    },
    "features": [
        ["Area", "What it does", "Access / Notes", "Main files"],
        ["HTTP client", "Base URL from localStorage BACKEND_URL; get/post/put/delete/patch helpers; auth headers", "All pages", "src/utils/api.js, src/utils/api_new.js"],
        ["RBAC routing", "PermissionProtectedRoute checks ADMINISTER / AUDIT / WORKBENCH permissions", "All routes", "src/constants/pam_navigation.js"],
        ["Navigation", "Sidebar and routes filtered by system permissions", "All roles", "src/constants/pam_navigation.js"],
        ["Shared UI", "Table, Modal, Pagination, forms, charts, tabs, command palette", "All pages", "src/components/Common, src/platform-shared/pam-shim.js"],
        ["Hooks", "Command palette, command log sync, local storage, pagination keyboard, user permissions", "All pages", "src/hooks/*"],
        ["Validation", "Field schemas and per-form validation rules", "Forms", "src/validations/*"],
        ["Error handling", "Central error handler and table error display", "All pages", "src/utils/errorHandler.js, src/utils/tableErrorDisplay.js"],
    ],
    "workflows": [
        ["Action", "Frontend flow", "Result"],
        ["App boot", "App.jsx -> BrowserRouter -> pamNavigationRoutes -> PermissionProtectedRoute", "Route rendered or redirected to default by permissions"],
        ["Nav render", "filterNavigationByPermissions(systemPermissions)", "Menu limited to ADMINISTER, AUDIT or WORKBENCH items"],
        ["API call", "api_new.js helper -> apiClient -> BACKEND_URL + endpoint", "JSON response or handled error"],
        ["Command sync", "useCommandLogSync(onRefresh, intervalMs)", "Command log table refreshes on a timer"],
    ],
    "apis": [
        ["Purpose", "Method", "Endpoint", "Used for"],
        ["Backend base URL", "GET", "localStorage BACKEND_URL", "Prefix for every PAM API call"],
        ["Endpoint catalogue", "NA", "src/constants/pam_backend_api.js", "Single source of all /v1/tbpam endpoints"],
    ],
    "logic": [
        ["Area", "Key detail", "File / component"],
        ["Permission model", "ADMINISTER = full app, AUDIT = audit sections, otherwise workbench only", "src/constants/constants.js"],
        ["Default redirect", "/pam for admin, /pam/activity/logs for audit, /pam/workbench/assets otherwise", "src/constants/pam_navigation.js"],
        ["Auth storage", "user_info in localStorage, userSystemPermissions in sessionStorage", "src/constants/pam_navigation.js"],
        ["Export helpers", "Download endpoints reused by audit and report tables", "src/utils/export_logs.js"],
    ],
    "notes": [
        ["Observation", "Current behaviour", "Follow-up"],
        ["No advanced search", "PAM tables use simple search; no shared advancedSearchService equivalent", "Keep list filters explicit per module"],
        ["Lazy routes", "All pages are lazy loaded and wrapped by PermissionProtectedRoute", "Keep permission metadata with each route"],
        ["Password Policies", "Route and component are commented out in navigation", "Remove or re-enable deliberately"],
    ],
    "hierarchy": [
        ["#", "Hierarchy / data flow"],
        ["1", "App.jsx -> Layout -> PermissionProtectedRoute -> module page components"],
        ["2", "Module page -> shared components (Table, Modal, charts) + utils/api_new.js helpers"],
        ["3", "utils/api_new.js -> apiClient (utils/api.js) -> BACKEND_URL + /v1/tbpam endpoints"],
    ],
    "diagram": "App.jsx -> PermissionProtectedRoute -> page component -> shared Table/Modal -> api_new.js helpers -> apiClient -> /v1/tbpam endpoints",
    "figure": "Figure 1 - Shared frontend service layer used by every tbPAM page.",
}


def main():
    os.makedirs(DIAGRAMS, exist_ok=True)
    modules = {}
    for slug in ORDER:
        p = os.path.join(MODULES, slug + ".json")
        if os.path.exists(p):
            with open(p) as f:
                modules[slug] = json.load(f)
        else:
            print("MISSING:", slug)
    wb = Workbook()
    wb.remove(wb.active)
    build_index(wb, modules)
    for slug in ORDER:
        if slug in modules:
            build_module_sheet(wb, modules[slug], slug)
    build_module_sheet(wb, SHARED, "shared")
    wb.save(OUT)
    print("saved", OUT, "sheets:", len(wb.sheetnames))


if __name__ == "__main__":
    main()
