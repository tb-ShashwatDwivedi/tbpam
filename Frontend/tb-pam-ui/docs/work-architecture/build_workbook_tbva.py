#!/usr/bin/env python3
"""Build tbPAM_work_architecture_doc_frontend.xlsx in the tbVA narrative architecture format.

Mirrors the section skeleton and styling of
  docs/TBVA_work_architecture_doc_frontend (1).xlsx
for the tbPAM frontend: one sheet per page module + an Overview sheet,
six numbered sections each, with a generated flow diagram per module.

Reads modules-tbva/<slug>.json, writes ../tbPAM_work_architecture_doc_frontend.xlsx
"""
import json
import os
import textwrap

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "modules-tbva")
DIAGRAMS = os.path.join(BASE, "diagrams-tbva")
OUT = os.path.abspath(os.path.join(BASE, "..", "tbPAM_work_architecture_doc_frontend.xlsx"))

NAVY = "1F4E78"
LIGHT = "DDEBF7"
BODY = "1F1F1F"

L1_F = Font(name="Arial", size=12, bold=True, color="FFFFFF")
L2_F = Font(name="Arial", size=10, bold=True, color="000000")
TXT_F = Font(name="Arial", size=10, color="000000")
HDR_F = Font(name="Arial", size=9, bold=True, color="FFFFFF")
BODY_F = Font(name="Arial", size=9, color=BODY)
LBL_F = Font(name="Arial", size=9, bold=True, color=BODY)

NAVY_FILL = PatternFill("solid", fgColor=NAVY)
LIGHT_FILL = PatternFill("solid", fgColor=LIGHT)

THIN = Side(style="thin")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
LEFT_C = Alignment(horizontal="left", vertical="center", wrap_text=True)
LEFT_T = Alignment(horizontal="left", vertical="top", wrap_text=True)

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

COMMON_ARCH = [
    ["Frontend Framework", "React 18.3.1; react-router-dom 7.8.0", "Component-based UI and route-level access control across PAM pages"],
    ["Styling", "Tailwind CSS 3.4.17", "Utility-first layout, light/dark theme utility classes"],
    ["Microfrontend Integration", "single-spa-react 6.0.2; Vite 7.0.4 / Webpack build", "Runs as a frontend microfrontend inside the tbPAM product shell"],
    ["Shared UI Library", "@tb/cybersio-platform-shared", "Shared Table, Card, Modal, form controls, charts and API client"],
    ["State Management", "React useState / useEffect / useMemo / useCallback / useRef", "Page-local state, selection, filter and refresh handling"],
    ["API Layer", "API constants in src/constants/pam_backend_api.js; helpers in src/utils/api_new.js", "Centralized endpoint registry and reusable GET/POST/PUT/DELETE helpers"],
    ["Notifications", "react-hot-toast 2.5.2", "Success and error feedback for API operations"],
    ["Icons", "lucide-react 0.539.0", "Module navigation and row/action icons"],
    ["Access Control", "PermissionProtectedRoute + pam_navigation.js (ADMINISTER / AUDIT / WORKBENCH)", "Route-level RBAC driven by system permissions from the API"],
]

DEPENDENCIES = [
    ["react", "18.3.1", "UI components and hooks"],
    ["react-router-dom", "7.8.0", "Navigation, route params and route-level guards"],
    ["@tb/cybersio-platform-shared", "Shared package", "Table, Card, Modal, form controls, charts and shared API client"],
    ["tailwindcss", "3.4.17", "Utility-first styling and dark-mode classes"],
    ["axios", "1.11.0", "HTTP client used by the shared API layer"],
    ["react-hot-toast", "2.5.2", "Success and error notifications"],
    ["lucide-react", "0.539.0", "Icons for navigation, modules and actions"],
    ["single-spa-react", "6.0.2", "React integration for the microfrontend runtime"],
    ["jspdf / jspdf-autotable", "3.0.4 / 5.0.7", "PDF export used by audit and report tables"],
    ["vite / webpack", "7.0.4 / 5.89.0", "Development and microfrontend build tooling"],
]


def font(size, bold=False):
    for p in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def make_diagram(text, path, title):
    steps = [s.strip() for s in (text or "").split("->") if s.strip()] or [title]
    W, H = 1500, 650
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    fs = font(19)
    fc = font(16)
    d.text((24, 16), "tbPAM Frontend - " + title, fill="#1F4E78", font=font(27, True))
    cols = 3
    bw, bh, gx, gy = 430, 118, 50, 45
    x0, y0 = 30, 80
    pos = []
    for i in range(len(steps)):
        r, c = divmod(i, cols)
        pos.append((x0 + c * (bw + gx), y0 + r * (bh + gy)))
    max_rows = (len(steps) + cols - 1) // cols
    avail = H - y0 - 40
    if max_rows * (bh + gy) > avail:
        k = avail / (max_rows * (bh + gy))
        bh = int(bh * k)
        pos = []
        for i in range(len(steps)):
            r, c = divmod(i, cols)
            pos.append((x0 + c * (bw + gx), y0 + r * (bh + gy)))
    for i, step in enumerate(steps):
        x, y = pos[i]
        d.rounded_rectangle([x, y, x + bw, y + bh], radius=14, fill="#DDEBF7", outline="#1F4E78", width=4)
        lines = textwrap.wrap(step.replace("->", "-> "), 30)[:4]
        lh = 24
        ty = y + (bh - lh * len(lines)) / 2
        for j, line in enumerate(lines):
            tw = d.textlength(line, font=fs)
            d.text((x + (bw - tw) / 2, ty + j * lh), line, fill="#1F3864", font=fs)
        if i:
            px, py = pos[i - 1]
            if py == y:
                ay = y + bh / 2
                d.line([px + bw + 8, ay, x - 10, ay], fill="#1F4E78", width=4)
                d.polygon([(x - 8, ay), (x - 28, ay - 9), (x - 28, ay + 9)], fill="#1F4E78")
            else:
                ax = px + bw / 2
                d.line([ax, py + bh + 8, ax, y - 12], fill="#1F4E78", width=4)
                d.polygon([(ax, y - 10), (ax - 9, y - 30), (ax + 9, y - 30)], fill="#1F4E78")
    d.rectangle([0, H - 28, W, H], fill="#F2F2F2")
    d.text((18, H - 24), "Figure - " + title + " frontend flow", fill="#595959", font=fc)
    img.save(path)
    return path


def widths(ws):
    for col, w in zip("ABC", (30, 48, 52)):
        ws.column_dimensions[col].width = w
    ws.sheet_view.showGridLines = False


def l1(ws, r, text):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    for c in range(1, 4):
        cell = ws.cell(row=r, column=c)
        cell.font = L1_F
        cell.fill = NAVY_FILL
        cell.alignment = LEFT_C
    ws.row_dimensions[r].height = 24
    return r + 1


def l2(ws, r, text):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    for c in range(1, 4):
        cell = ws.cell(row=r, column=c)
        cell.font = L2_F
        cell.fill = LIGHT_FILL
        cell.alignment = LEFT_C
    ws.row_dimensions[r].height = 18
    return r + 1


def text_block(ws, r, text, font_=TXT_F):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    cell = ws.cell(row=r, column=1)
    cell.font = font_
    cell.alignment = LEFT_T
    ws.row_dimensions[r].height = max(16, 13 * (1 + len(text) // 150))
    return r + 1


def kv_rows(ws, r, pairs):
    for k, v in pairs:
        a = ws.cell(row=r, column=1, value=k)
        b = ws.cell(row=r, column=2, value=v)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
        for c in range(1, 4):
            cell = ws.cell(row=r, column=c)
            cell.font = LBL_F if c == 1 else BODY_F
            cell.border = BORDER
            cell.alignment = LEFT_C
        ws.row_dimensions[r].height = 16.5
        r += 1
    return r


def norm(rows, header):
    """Normalise a table block: canonical header row first, equal width, no stray header repeats."""
    if not rows:
        return [list(header)]
    out = []
    for row in rows:
        row = list(row) + [""] * (len(header) - len(row))
        out.append(row[: len(header)])
    first = [str(c).strip() for c in out[0]]
    if first == list(header):
        return out
    if set(first) <= set(header) and any(first):
        out[0] = list(header)
        return out
    return [list(header)] + out


def table(ws, r, rows, header=None):
    if header:
        rows = norm(rows, header)
    for i, row in enumerate(rows):
        for c in range(3):
            val = row[c] if c < len(row) and row[c] is not None else ""
            cell = ws.cell(row=r + i, column=c + 1, value=val)
            cell.border = BORDER
            if i == 0:
                cell.font = HDR_F
                cell.fill = NAVY_FILL
            else:
                cell.font = BODY_F
            cell.alignment = LEFT_C
        ws.row_dimensions[r + i].height = 16.5
    return r + len(rows)


def build_module(wb, d, slug):
    ws = wb.create_sheet(d["sheet"][:31])
    widths(ws)
    module = d.get("module") or d["sheet"]

    r = 1
    r = l1(ws, r, "1. Current Architecture — %s" % module)
    r = l2(ws, r, "1.1 Overview")
    r = kv_rows(ws, r, [
        ("Project Name", "tbPAM — Privileged Access Management"),
        ("Product", "tbPAM"),
        ("Module", module),
        ("Document Scope", "Frontend architecture only"),
        ("Document Version", "1.0"),
        ("Prepared By", "Frontend Engineering"),
        ("Date", "19-11-2026"),
        ("Route", d.get("route", "NA")),
        ("Roles", d.get("roles", "NA")),
    ])
    r += 1
    r = l2(ws, r, "Purpose")
    r = text_block(ws, r, d.get("purpose", "NA"))
    r += 1
    r = l2(ws, r, "Architecture Summary")
    extra = list(d.get("architecture_extra", []))
    hdr3 = {"Component", "Technology / Pattern", "Responsibility"}
    while extra and set(str(c).strip() for c in extra[0]) <= hdr3:
        extra.pop(0)
    arch = [["Component", "Technology / Pattern", "Responsibility"]] + COMMON_ARCH + extra
    r = table(ws, r, arch, ["Component", "Technology / Pattern", "Responsibility"])
    r += 1

    r = l1(ws, r, "2. Frontend Components & Responsibilities")
    r = l2(ws, r, "2.1 Screen / Component Breakdown")
    r = table(ws, r, d.get("components", []), ["Component", "Source / Location", "Frontend Responsibility"])
    r += 1
    r = l2(ws, r, "2.2 Shared Components & Conventions")
    r = table(ws, r, d.get("shared_components", []), ["Shared Item", "Origin", "Usage"])
    r += 1

    r = l1(ws, r, "3. %s" % d.get("workflow_title", "User Workflows & Operations"))
    r = l2(ws, r, d.get("workflow_1_title", "3.1 Primary Workflow"))
    r = table(ws, r, d.get("workflow_1", []), ["Step", "User Action", "Frontend Processing"])
    r += 1
    r = l2(ws, r, "3.2 High-Level Flow")
    png = os.path.join(DIAGRAMS, slug + ".png")
    make_diagram(d.get("diagram", ""), png, d["sheet"])
    img = XLImage(png)
    img.width, img.height = 1500, 650
    ws.add_image(img, "A%d" % r)
    r += 34
    r += 1
    r = l2(ws, r, d.get("workflow_3_title", "3.3 Operation Handling"))
    r = table(ws, r, d.get("workflow_3", []), ["Operation", "Frontend Behavior"])
    r += 1

    r = l1(ws, r, "4. API Integration")
    r = l2(ws, r, "4.1 API Endpoints, Request Wrappers & Integration")
    r = table(ws, r, d.get("api_endpoints", []), ["Method", "API Constant", "Path Pattern"])
    r += 1
    r = l2(ws, r, "4.2 API Client & Request Flow")
    r = table(ws, r, d.get("api_flow", []), ["Layer", "Responsibility"])
    r += 1

    r = l1(ws, r, "5. State Management & Validation")
    r = l2(ws, r, "5.1 State & Hooks")
    r = table(ws, r, d.get("state", []), ["State / Handler", "Purpose", "Used In"])
    r += 1
    r = l2(ws, r, "5.2 Key Logic")
    r = table(ws, r, d.get("logic", []), ["Logic", "Implementation", "Result"])
    r += 1
    r = l2(ws, r, "5.3 Validation & Navigation Rules")
    r = table(ws, r, d.get("validation", []), ["Area", "Rule", "Component"])
    r += 1

    r = l1(ws, r, "6. Dependencies, Assumptions & Scope Boundaries")
    r = l2(ws, r, "6.1 Frontend Dependencies")
    r = table(ws, r, [["Dependency", "Version", "Frontend Role"]] + DEPENDENCIES, ["Dependency", "Version", "Frontend Role"])
    r += 1
    r = l2(ws, r, "6.2 Assumptions & Scope Boundaries")
    r = table(ws, r, d.get("assumptions", []), ["Item", "Detail"])
    return ws


def build_overview(wb, modules):
    ws = wb.create_sheet("Overview")
    widths(ws)
    r = 1
    r = l1(ws, r, "1. tbPAM Frontend — Architecture Overview")
    r = l2(ws, r, "1.1 Document Information")
    r = kv_rows(ws, r, [
        ("Project Name", "tbPAM — Privileged Access Management"),
        ("Product", "tbPAM"),
        ("Scope", "Frontend architecture only; backend architecture and database are out of scope"),
        ("Document Version", "1.0"),
        ("Prepared By", "Frontend Engineering"),
        ("Date", "19-11-2026"),
        ("Application", "Frontend/tb-pam-ui (React 18.3.1 + Vite 7.0.4, single-spa-react microfrontend)"),
    ])
    r += 1
    r = l2(ws, r, "1.2 Application Architecture")
    r = table(ws, r, [["Component", "Technology / Pattern", "Responsibility"]] + COMMON_ARCH, ["Component", "Technology / Pattern", "Responsibility"])
    r += 1
    r = l2(ws, r, "1.3 Module Index")
    rows = [["Sheet / Page", "Route", "Roles"]]
    for slug in ORDER:
        d = modules.get(slug)
        if not d:
            continue
        rows.append([d["sheet"], d.get("route", "NA"), d.get("roles", "NA")])
    r = table(ws, r, rows, ["Sheet / Page", "Route", "Roles"])
    r += 1
    r = l2(ws, r, "1.4 Access Control Model")
    r = table(ws, r, [
        ["Permission", "Access", "Behaviour"],
        ["ADMINISTER", "Full application", "All navigation items and admin-only routes are exposed"],
        ["AUDIT", "Audit sections only", "Audit, anomaly and report views; Session navigation is hidden"],
        ["WORKBENCH", "Request-driven access", "Asset Connections, Request Access, My Asset Requests, Command Request"],
        ["Default redirect", "By permission", "/pam for admin, /pam/activity/logs for audit, /pam/workbench/assets otherwise"],
    ])
    r += 1
    r = l2(ws, r, "1.5 Frontend Dependencies")
    r = table(ws, r, [["Dependency", "Version", "Frontend Role"]] + DEPENDENCIES, ["Dependency", "Version", "Frontend Role"])
    return ws


def main():
    os.makedirs(DIAGRAMS, exist_ok=True)
    os.makedirs(SRC, exist_ok=True)
    modules = {}
    for slug in ORDER:
        p = os.path.join(SRC, slug + ".json")
        if os.path.exists(p):
            with open(p) as f:
                modules[slug] = json.load(f)
        else:
            print("MISSING:", slug)
    wb = Workbook()
    wb.remove(wb.active)
    build_overview(wb, modules)
    for slug in ORDER:
        if slug in modules:
            build_module(wb, modules[slug], slug)
    wb.save(OUT)
    print("saved", OUT, "sheets:", len(wb.sheetnames))


if __name__ == "__main__":
    main()
