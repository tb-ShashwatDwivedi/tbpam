#!/usr/bin/env python3
"""Build tbPAM_work_architecture_doc_frontend.xlsx in the tbVA *page* architecture format.

Layout follows docs/TBVA_work_architecture_doc_frontend (1).xlsx sheets 'Dashboard' / 'Targets':

  1. Current Architecture
     1.1 Overview            (key/values, Purpose, Module Summary, Architecture Summary)
     1.2 Architecture Diagram (figure)
     1.3 Page Layout         (figure + Row|Section|Widgets| |Grid table)
     1.4 Component Hierarchy (figure + Component|Source|Type|Responsibility)
     1.5 Data Flow           (figure + Trigger|Mechanism| |Calls made|Loader behaviour)
     1.6 API Integration     (Endpoints consumed + API helper functions)
     1.7 Data Transformation  (Function|Used for|Input|Output and rules)
     1.8 State Management     (State|Initial|Owner| |Consumed by)
     1.9 Loading and Error Handling (Scenario|Behaviour)
     1.10 Dependencies        (Package| |Version|Used in <Module> for)

Content comes from modules-tbva/<slug>.json (tbVA-format facts) and modules/<slug>.json
(stage-1 facts: features, endpoints, notes).
"""
import json
import os
import re
import textwrap

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
SRC2 = os.path.join(BASE, "modules-tbva")
SRC1 = os.path.join(BASE, "modules")
DIAGRAMS = os.path.join(BASE, "diagrams-page")
OUT = os.path.abspath(os.path.join(BASE, "..", "tbPAM_work_architecture_doc_frontend.xlsx"))

NAVY, LIGHT, BODYC = "1F4E78", "DDEBF7", "1F1F1F"
L1_F = Font(name="Arial", size=12, bold=True, color="FFFFFF")
L2_F = Font(name="Arial", size=10, bold=True, color="000000")
TXT_F = Font(name="Arial", size=10, color="000000")
HDR_F = Font(name="Arial", size=9, bold=True, color="FFFFFF")
BODY_F = Font(name="Arial", size=9, color=BODYC)
LBL_F = Font(name="Arial", size=9, bold=True, color=BODYC)
CAP_F = Font(name="Arial", size=9, italic=True, color="595959")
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
    ["Micro-frontend shell", "single-spa (single-spa-react 6), Vite 7 / Webpack 5", "Host mounts tb-pam-ui as a micro-frontend; every page is served under /pam"],
    ["UI framework", "React 18.3, react-router-dom 7", "Component rendering, hooks-based state and routing inside tb-pam-ui"],
    ["Styling", "Tailwind CSS 3.4 (with dark: variants)", "Responsive grid layout, light and dark theme"],
    ["Page component", "Module component (React)", "Owns page state, composes the child components and wires the row actions"],
    ["API layer", "API constants in src/constants/pam_backend_api.js; helpers in src/utils/api_new.js", "Central list of /v1/tbpam endpoints; reusable GET/POST/PUT/DELETE helpers on the shared Axios client"],
    ["Shared library", "@tb/cybersio-platform-shared", "Provides Table, Modal, Card, form controls, charts, Loader and the shared API client"],
    ["Icons", "lucide-react 0.539", "Navigation and row/action icons"],
    ["Access control", "PermissionProtectedRoute (ADMINISTER / AUDIT / WORKBENCH)", "Route-level RBAC driven by system permissions returned by the API"],
]

DEPENDENCIES = [
    ["react / react-dom", "^18.3.1", "Hooks (useState, useEffect, useMemo, useCallback, useRef) and rendering"],
    ["react-router-dom", "^7.8.0", "Routing to the module route inside the micro-frontend"],
    ["single-spa-react", "^6.0.2", "Micro-frontend lifecycle (mount / unmount) for tb-pam-ui"],
    ["lucide-react", "^0.539.0", "Icons for navigation, modules and row actions"],
    ["axios", "^1.11.0", "HTTP client used through the shared api instance, not imported directly"],
    ["tailwindcss", "^3.4.17", "Utility classes for layout, spacing and dark mode"],
    ["vite / webpack", "^7.0.4 / ^5.89.0", "Development and micro-frontend build tooling"],
    ["@tb/cybersio-platform-shared", "Shared package", "Table, Modal, Card, form controls, charts, Loader and the shared Axios client"],
    ["react-hot-toast", "^2.5.2", "Success and error toast notifications"],
    ["jspdf / jspdf-autotable", "^3.0.4 / ^5.0.7", "PDF export used by audit, anomaly and report tables"],
]

FIG_W = 1406


# ---------------------------------------------------------------- PIL helpers
def font(size, bold=False):
    for p in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def box(d, x, y, w, h, text, fill="#DDEBF7", outline="#1F4E78", fs=None, tcol="#1F3864", r=12):
    d.rounded_rectangle([x, y, x + w, y + h], radius=r, fill=fill, outline=outline, width=3)
    fs = fs or font(17)
    lines = textwrap.wrap(text.replace("->", "-> "), max(12, int(w / 11)))[:5]
    lh = fs.size + 6
    ty = y + (h - lh * len(lines)) / 2
    for i, line in enumerate(lines):
        tw = d.textlength(line, font=fs)
        d.text((x + (w - tw) / 2, ty + i * lh), line, fill=tcol, font=fs)


def arrow(d, x1, y1, x2, y2, col="#1F4E78", w=3):
    d.line([x1, y1, x2, y2], fill=col, width=w)
    import math
    a = math.atan2(y2 - y1, x2 - x1)
    for s in (0.5, -0.5):
        d.polygon([(x2, y2), (x2 - 16 * math.cos(a + s), y2 - 16 * math.sin(a + s)),
                   (x2 - 16 * math.cos(a - s), y2 - 16 * math.sin(a - s))], fill=col)


def title_bar(d, text, sub, W):
    d.text((24, 16), text, fill="#1F4E78", font=font(26, True))
    if sub:
        d.text((24, 52), sub, fill="#595959", font=font(15))
    d.line([(0, 76), (W, 76)], fill="#1F4E78", width=2)


def fig_caption(d, W, H, text):
    d.rectangle([0, H - 26, W, H], fill="#F7F7F7")
    d.text((18, H - 22), text, fill="#595959", font=font(14))


def fig_architecture(path, module, comps, apis):
    W, H = FIG_W, 946
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    title_bar(d, "tbPAM Frontend - %s" % module, "High-level frontend architecture", W)
    box(d, W / 2 - 300, 110, 600, 90, "%s page component" % module, fill="#B4C7E7", fs=font(20))
    kids = [c[0] for c in comps[:6]] or ["page sections"]
    cw = 210
    gap = (W - 120 - cw * len(kids)) / max(1, len(kids) - 1) if len(kids) > 1 else 0
    for i, k in enumerate(kids):
        x = 60 + i * (cw + gap)
        box(d, x, 270, cw, 96, k, fs=font(15))
        arrow(d, W / 2, 200, x + cw / 2, 268)
    box(d, 60, 430, 620, 100, "Shared services - @tb/cybersio-platform-shared\nTable, Modal, Card, form controls, charts, Loader",
        fill="#EAF1F8", fs=font(16))
    box(d, 726, 430, 620, 100, "API layer - src/utils/api_new.js\ngetApiData / postApiData / putApiData / deleteApiData",
        fill="#EAF1F8", fs=font(16))
    arrow(d, W / 2, 366, 370, 428)
    arrow(d, W / 2, 366, 1036, 428)
    eps = []
    for a in apis[:5]:
        m = a[2] if len(a) > 2 else ""
        eps.append("%s %s" % (a[0] if a else "", m))
    box(d, 60, 600, W - 120, 110, "Backend REST endpoints under /v1/tbpam\n" + " | ".join(eps) if eps else "Backend REST endpoints under /v1/tbpam",
        fill="#F2F2F2", fs=font(15))
    arrow(d, 370, 530, 500, 598)
    arrow(d, 1036, 530, 900, 598)
    box(d, 60, 760, W - 120, 100, "Routing and access control - PermissionProtectedRoute, pamNavigation and filterNavigationByPermissions",
        fill="#F2F2F2", fs=font(15))
    fig_caption(d, W, H, "Figure 1: %s high-level architecture." % module)
    img.save(path)


def fig_layout(path, module, areas):
    W, H = FIG_W, 1350
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    title_bar(d, "tbPAM Frontend - %s" % module, "Page layout wireframe (top to bottom)", W)
    d.rectangle([40, 100, W - 40, H - 60], outline="#8EA9DB", width=3)
    d.text((56, 112), "Browser viewport - %s route" % module, fill="#595959", font=font(16))
    y = 160
    n = max(1, min(len(areas), 9))
    avail = (H - 120) - y
    bh = max(60, int(avail / (n + 0.6)))
    for i, a in enumerate(areas[:9]):
        fill = "#1F4E78" if i == 0 else "#DDEBF7"
        tcol = "#FFFFFF" if i == 0 else "#1F3864"
        box(d, 90, y, W - 180, bh - 18, a, fill=fill, tcol=tcol, fs=font(17), r=8)
        y += bh
    fig_caption(d, W, H, "Figure 2: %s page wireframe (top to bottom)." % module)
    img.save(path)


def fig_hierarchy(path, module, comps):
    W, H = FIG_W, 773
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    title_bar(d, "tbPAM Frontend - %s" % module, "Component tree of the page", W)
    root = "%s page" % module
    box(d, W / 2 - 260, 110, 520, 80, root, fill="#B4C7E7", fs=font(19))
    kids = [c[0] for c in comps[:8]] or ["page sections"]
    cw = 300
    rows = (len(kids) + 1) // 2
    for i, k in enumerate(kids):
        col, row = i % 2, i // 2
        x = 90 + col * (cw + 70)
        y = 250 + row * 120
        if y + 90 > H - 40:
            break
        box(d, x, y, cw, 90, k, fs=font(15))
        arrow(d, W / 2, 190, x + cw / 2, y - 4)
    fig_caption(d, W, H, "Figure 3: Component tree of the %s page." % module)
    img.save(path)


def fig_dataflow(path, module, triggers, apis):
    W, H = FIG_W, 762
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    title_bar(d, "tbPAM Frontend - %s" % module, "Data flow: trigger, fetch, state, render", W)
    box(d, 60, 120, 300, 90, triggers[0] if triggers else "Page mount", fill="#EAF1F8", fs=font(16))
    box(d, 430, 120, 320, 90, "API request helper\ngetApiData / postApiData", fill="#EAF1F8", fs=font(16))
    box(d, 820, 120, 320, 90, "Backend endpoints\n/v1/tbpam", fill="#F2F2F2", fs=font(16))
    arrow(d, 360, 165, 428, 165)
    arrow(d, 750, 165, 818, 165)
    arrow(d, 980, 210, 980, 300)
    box(d, 560, 300, 420, 90, "Response handling\nstate update + toast", fill="#DDEBF7", fs=font(16))
    arrow(d, 980, 210, 980, 298)
    row = 470
    d.text((60, 448), "Other triggers on the page", fill="#595959", font=font(15))
    for i, t in enumerate(triggers[1:5] or ["Refresh / filter change", "Row action"]):
        box(d, 60 + i * 340, row, 300, 80, t, fill="#EAF1F8", fs=font(15))
        arrow(d, 210 + i * 340, row - 2, 700, 392)
    box(d, 60, 600, W - 120, 90, "Render - shared Table, charts, cards and modals read the current state",
        fill="#B4C7E7", fs=font(16))
    arrow(d, 770, 392, 770, 598)
    fig_caption(d, W, H, "Figure 4: Data flow for %s." % module)
    img.save(path)


# ------------------------------------------------------------ sheet writers
def widths(ws):
    for col, w in zip("ABCDE", (30, 30, 34, 34, 30)):
        ws.column_dimensions[col].width = w
    ws.sheet_view.showGridLines = False


def l1(ws, r, text):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
    for c in range(1, 6):
        cell = ws.cell(row=r, column=c)
        cell.font = L1_F
        cell.fill = NAVY_FILL
        cell.alignment = LEFT_C
    ws.row_dimensions[r].height = 24
    return r + 1


def l2(ws, r, text):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
    for c in range(1, 6):
        cell = ws.cell(row=r, column=c)
        cell.font = L2_F
        cell.fill = LIGHT_FILL
        cell.alignment = LEFT_C
    ws.row_dimensions[r].height = 18
    return r + 1


def label(ws, r, text):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
    for c in range(1, 6):
        cell = ws.cell(row=r, column=c)
        cell.font = LBL_F
        cell.fill = LIGHT_FILL
        cell.alignment = LEFT_C
    ws.row_dimensions[r].height = 16.5
    return r + 1


def para(ws, r, text, font_=TXT_F):
    ws.cell(row=r, column=1, value=text)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
    cell = ws.cell(row=r, column=1)
    cell.font = font_
    cell.alignment = LEFT_T
    ws.row_dimensions[r].height = max(15, 13 * (1 + len(text) // 160))
    return r + 1


def kv(ws, r, pairs):
    for k, v in pairs:
        ws.cell(row=r, column=1, value=k)
        ws.cell(row=r, column=2, value=v)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
        for c in range(1, 6):
            cell = ws.cell(row=r, column=c)
            cell.font = LBL_F if c == 1 else BODY_F
            cell.border = BORDER
            cell.alignment = LEFT_C
        ws.row_dimensions[r].height = 16.5
        r += 1
    return r


def table(ws, r, rows, ncols=5):
    for i, row in enumerate(rows):
        for c in range(ncols):
            val = row[c] if c < len(row) and row[c] is not None else ""
            cell = ws.cell(row=r + i, column=c + 1, value=val)
            cell.border = BORDER
            cell.font = HDR_F if i == 0 else BODY_F
            if i == 0:
                cell.fill = NAVY_FILL
            cell.alignment = LEFT_C
        ws.row_dimensions[r + i].height = 16.5
    return r + len(rows)


def figure(ws, r, path, caption, height):
    img = XLImage(path)
    img.width, img.height = FIG_W, height
    ws.add_image(img, "A%d" % r)
    r += int(height / 20) + 2
    ws.cell(row=r, column=1, value=caption)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
    ws.cell(row=r, column=1).font = CAP_F
    ws.cell(row=r, column=1).alignment = LEFT_T
    return r + 2


EP_RE = re.compile(r"/v1/tbpam[^\s;,\)\]]*")
METHOD_RE = re.compile(r"(?:GET|POST|PUT|DELETE|PATCH)\s+(/[A-Za-z0-9_\-{}/]+)")


def calls_of(text):
    eps = EP_RE.findall(text or "") + METHOD_RE.findall(text or "")
    seen, out = set(), []
    for e in eps:
        e = e.rstrip(".")
        if e not in seen:
            seen.add(e)
            out.append(e)
    return "; ".join(out) if out else "NA"


def loader_of(text):
    t = (text or "").lower()
    if any(k in t for k in ("load", "fetch", "request", "page load", "mount")):
        return "Loader / spinner shown while the request is in flight"
    if any(k in t for k in ("submit", "save", "create", "delete", "update", "cancel", "post")):
        return "Action disabled and toast shown while the request is in flight"
    return "No loader - the affected widget updates in place"


def input_of(desc):
    t = (desc or "").lower()
    if "csv" in t:
        return "CSV rows selected by the user"
    if "response" in t or "get " in t or "fetch" in t:
        return "API response payload"
    if "user" in t or "form" in t or "input" in t:
        return "User input from the form"
    if "state" in t or "context" in t:
        return "Component state"
    if "filter" in t or "split" in t or "sort" in t:
        return "API response payload"
    return "Module data"


def method_of(desc):
    t = (desc or "").lower()
    for fn, m in (("getapidata", "GET"), ("postapidata", "POST"), ("putapidata", "PUT"),
                  ("deleteapidata", "DELETE"), ("patchapidata", "PATCH")):
        if fn in t:
            return m
    if "axios" in t or "request" in t:
        return "GET / POST as used"
    return "Local - no request"


def comp_type(name, src):
    n = (name or "").lower()
    if "context" in n:
        return "Context provider"
    if "header" in n and "cell" in n:
        return "Column factory"
    if "modal" in n or "form" in n:
        return "Form / modal"
    if "table" in n:
        return "Shared table"
    if "hook" in n or n.startswith("use"):
        return "Hook"
    if "column" in n:
        return "Column definition"
    if "shared" in (src or "").lower():
        return "Shared library component"
    return "Presentational component"


def build_sheet(wb, slug, d2, d1):
    module = d2.get("module") or d2["sheet"]
    ws = wb.create_sheet(d2["sheet"][:31])
    widths(ws)
    comps = [list(c) + [""] * (3 - len(c)) for c in d2.get("components", [])[1:]]
    features = [list(f) + [""] * (4 - len(f)) for f in (d1 or {}).get("features", [])[1:]]
    s1_apis = [list(a) + [""] * (4 - len(a)) for a in (d1 or {}).get("apis", [])[1:]]
    notes = [list(n) + [""] * (3 - len(n)) for n in (d1 or {}).get("notes", [])[1:]]
    apis = [list(a) + [""] * (3 - len(a)) for a in d2.get("api_endpoints", [])[1:]]
    state = [list(s) + [""] * (3 - len(s)) for s in d2.get("state", [])[1:]]
    logic = [list(x) + [""] * (3 - len(x)) for x in d2.get("logic", [])[1:]]
    validation = [list(x) + [""] * (3 - len(x)) for x in d2.get("validation", [])[1:]]
    wf1 = [list(w) + [""] * (3 - len(w)) for w in d2.get("workflow_1", [])[1:]]
    wf3 = [list(w) + [""] * (2 - len(w)) for w in d2.get("workflow_3", [])[1:]]
    api_flow = [list(x) + [""] * (2 - len(x)) for x in d2.get("api_flow", [])[1:]]

    r = 1
    r = l1(ws, r, "1. Current Architecture")
    r = l2(ws, r, "1.1 Overview")
    r = kv(ws, r, [
        ("Project Name", "tbPAM %s - Frontend Architecture" % module),
        ("Product", "tbPAM"),
        ("Module", "%s (route: %s) - tb-pam-ui micro-frontend" % (module, d2.get("route", "NA"))),
        ("Document Version", "1.0"),
        ("Date", "19-11-2026"),
    ])
    r += 1
    r = label(ws, r, "Purpose")
    r = para(ws, r, d2.get("purpose", "NA"))
    r += 1
    r = label(ws, r, "Module Summary")
    summary = ("%s is part of the tbPAM administration console. It is reachable at %s and is restricted to %s. "
               "The page is composed of %d components (section 1.4), consumes %d API endpoints (section 1.6) and "
               "keeps its state local to the page (section 1.8)."
               % (module, d2.get("route", "NA"), d2.get("roles", "NA"), len(comps), len(apis)))
    r = para(ws, r, summary)
    r += 1
    r = label(ws, r, "Architecture Summary")
    arch = [["Component", "Technology", "", "Responsibility"]] + [list(a) + [""] * (4 - len(a)) for a in COMMON_ARCH]
    for a in d2.get("architecture_extra", [])[1:]:
        arch.append(list(a) + [""] * (4 - len(a)))
    r = table(ws, r, arch, ncols=4)
    r += 1

    r = l2(ws, r, "1.2 Architecture Diagram")
    p1 = os.path.join(DIAGRAMS, slug + "-arch.png")
    fig_architecture(p1, module, comps, apis)
    r = figure(ws, r, p1, "Figure 1: High-level architecture of the %s page." % module, 946)
    r += 1

    r = l2(ws, r, "1.3 Page Layout")
    areas = [f[0] for f in features] or ["Page sections"]
    p2 = os.path.join(DIAGRAMS, slug + "-layout.png")
    fig_layout(p2, module, areas)
    r = figure(ws, r, p2, "Figure 2: %s page wireframe (top to bottom)." % module, 1350)
    layout_rows = [["Row", "Section", "Widgets / Components", "", "Access / Notes"]]
    for i, f in enumerate(features):
        layout_rows.append([str(i + 1), f[0], "%s (%s)" % (f[1], f[3]) if f[3] else f[1], "", f[2]])
    r = table(ws, r, layout_rows, ncols=5)
    r += 1

    r = l2(ws, r, "1.4 Component Hierarchy")
    p3 = os.path.join(DIAGRAMS, slug + "-tree.png")
    fig_hierarchy(p3, module, comps)
    r = figure(ws, r, p3, "Figure 3: Component tree of the %s page." % module, 773)
    comp_rows = [["Component", "Source", "Type", "Responsibility"]]
    for i, c in enumerate(comps):
        t = "Container (page)" if i == 0 else comp_type(c[0], c[1])
        comp_rows.append([c[0], c[1], t, c[2]])
    r = table(ws, r, comp_rows, ncols=4)
    r += 1

    r = l2(ws, r, "1.5 Data Flow")
    triggers = [w[0] for w in wf1] or ["Page mount"]
    p4 = os.path.join(DIAGRAMS, slug + "-flow.png")
    fig_dataflow(p4, module, triggers, apis)
    r = figure(ws, r, p4, "Figure 4: Data flow of the %s page." % module, 762)
    trig_rows = [["Trigger", "Mechanism", "", "Calls made", "Loader behaviour"]]
    for w in wf1:
        mech = (w[2] if len(w) > 2 else w[1]) or ""
        trig_rows.append([w[0], mech, "", calls_of(mech), loader_of(mech)])
    r = table(ws, r, trig_rows, ncols=5)
    if wf3:
        r += 1
        r = label(ws, r, "Page actions and table operations")
        act_rows = [["Operation", "Frontend behaviour"]] + [[w[0], w[1]] for w in wf3]
        r = table(ws, r, act_rows, ncols=2)
    r += 1

    r = l2(ws, r, "1.6 API Integration")
    r = para(ws, r, "All %s calls go through the shared helpers in src/utils/api_new.js (getApiData / postApiData / "
                    "putApiData / deleteApiData) against the /v1/tbpam endpoints declared in "
                    "src/constants/pam_backend_api.js." % module)
    r += 1
    r = label(ws, r, "Endpoints consumed")
    api_rows = [["Widget", "API constant", "Endpoint", "Params", "Response fields used"]]
    seen = set()
    for a in s1_apis:
        key = (a[0], a[2])
        if key in seen:
            continue
        seen.add(key)
        const = next((x[1] for x in apis if x[2] and x[2] in str(a[2])), a[2])
        api_rows.append([a[0], const, a[2], "page / limit / search as per endpoint", a[3] or "As returned by the endpoint"])
    if not api_rows[1:]:
        for a in apis:
            api_rows.append(["Page data", a[1], a[2], "NA", "As returned by the endpoint"])
    r = table(ws, r, api_rows, ncols=5)
    r += 1
    r = label(ws, r, "API helper functions")
    helper_rows = [["Function", "HTTP method", "Used by %s" % module, "Description"]]
    for x in api_flow:
        helper_rows.append([x[0], method_of(x[1]), "Yes", x[1]])
    r = table(ws, r, helper_rows, ncols=4)
    r += 1

    r = l2(ws, r, "1.7 Data Transformation")
    tr_rows = [["Function", "Used for", "Input", "Output and rules"]]
    for x in logic:
        tr_rows.append([x[0], x[2] or "src/components/%s" % module, input_of(x[1]), x[1]])
    if not logic:
        tr_rows.append(["Response handling", "%s page" % module, "JSON response body",
                        "Values are read from response.data and stored in component state without further mapping"])
    r = table(ws, r, tr_rows, ncols=4)
    r += 1

    r = l2(ws, r, "1.8 State Management")
    r = para(ws, r, "State is local to React: no global store is used by %s. The page owns the state below and "
                    "passes it down to the shared components." % module)
    st_rows = [["State", "Initial", "Owner / updated by", "", "Consumed by"]]
    for s in state:
        st_rows.append([s[0], "initial page value", s[1], "", s[2]])
    r = table(ws, r, st_rows, ncols=5)
    r += 1

    r = l2(ws, r, "1.9 Loading and Error Handling")
    err_rows = [["Scenario", "Behaviour"]]
    seen_txt = set()
    for n in notes:
        err_rows.append([n[0], n[1]])
        seen_txt.add((n[0] or "").strip().lower())
    for v in validation:
        if (v[0] or "").strip().lower() in seen_txt:
            continue
        err_rows.append(["Validation - %s" % v[0], v[1]])
        seen_txt.add((v[0] or "").strip().lower())
    if len(err_rows) == 1:
        err_rows.append(["API failure", "Handled by the shared API client; error surfaces through the shared error handler"])
    r = table(ws, r, err_rows, ncols=2)
    r += 1

    r = l2(ws, r, "1.10 Dependencies")
    dep_rows = [["Package", "", "Version", "Used in %s for" % module]]
    for x in DEPENDENCIES:
        dep_rows.append([x[0], "", x[1], x[2]])
    r = table(ws, r, dep_rows, ncols=4)
    return ws


def build_overview(wb, mods):
    ws = wb.create_sheet("Overview")
    widths(ws)
    r = 1
    r = l1(ws, r, "1. Current Architecture - tbPAM Frontend")
    r = l2(ws, r, "1.1 Overview")
    r = kv(ws, r, [
        ("Project Name", "tbPAM Frontend - Architecture Overview"),
        ("Product", "tbPAM"),
        ("Module", "All modules (route: /pam) - tb-pam-ui micro-frontend"),
        ("Document Version", "1.0"),
        ("Date", "19-11-2026"),
    ])
    r += 1
    r = label(ws, r, "Purpose")
    r = para(ws, r, "Describe how the tbPAM frontend is built: the micro-frontend shell, routing and access control, "
                    "the shared component and API layers, and the page modules that follow in the following sheets.")
    r += 1
    r = label(ws, r, "Module Summary")
    r = para(ws, r, "tb-pam-ui is a React 18 micro-frontend published under /pam. Navigation, routes and role guards "
                    "are declared in src/constants/pam_navigation.js; every endpoint is declared in "
                    "src/constants/pam_backend_api.js and called through src/utils/api_new.js. Each page module is "
                    "documented in its own sheet with the same 1.1 - 1.10 structure.")
    r += 1
    r = label(ws, r, "Architecture Summary")
    arch = [["Component", "Technology", "", "Responsibility"]] + [list(a) + [""] * (4 - len(a)) for a in COMMON_ARCH]
    r = table(ws, r, arch, ncols=4)
    r += 1
    r = l2(ws, r, "1.2 Architecture Diagram")
    p = os.path.join(DIAGRAMS, "overview-arch.png")
    fig_architecture(p, "tbPAM Frontend", [["Shell"], ["Navigation"], ["Routing"], ["Pages"], ["Shared UI"], ["API layer"]], [])
    r = figure(ws, r, p, "Figure 1: tbPAM frontend high-level architecture.", 946)
    r += 1
    r = l2(ws, r, "1.3 Module Index")
    rows = [["Sheet / Page", "Route", "", "Roles"]]
    for slug in ORDER:
        d = mods.get(slug)
        if d:
            rows.append([d["sheet"], d.get("route", "NA"), "", d.get("roles", "NA")])
    r = table(ws, r, rows, ncols=4)
    r += 1
    r = l2(ws, r, "1.4 Access Control Model")
    r = table(ws, r, [
        ["Permission", "Access", "", "Behaviour"],
        ["ADMINISTER", "Full application", "", "All navigation items and admin-only routes are exposed"],
        ["AUDIT", "Audit sections only", "", "Audit, anomaly and report views; Session navigation is hidden"],
        ["WORKBENCH", "Request-driven access", "", "Asset Connections, Request Access, My Asset Requests, Command Request"],
        ["Default redirect", "By permission", "", "/pam for admin, /pam/activity/logs for audit, /pam/workbench/assets otherwise"],
    ], ncols=4)
    r += 1
    r = l2(ws, r, "1.5 Dependencies")
    dep_rows = [["Package", "", "Version", "Used in tb-pam-ui for"]]
    for x in DEPENDENCIES:
        dep_rows.append([x[0], "", x[1], x[2]])
    r = table(ws, r, dep_rows, ncols=4)
    return ws


def main():
    os.makedirs(DIAGRAMS, exist_ok=True)
    mods, s1 = {}, {}
    for slug in ORDER:
        p2 = os.path.join(SRC2, slug + ".json")
        p1 = os.path.join(SRC1, slug + ".json")
        if os.path.exists(p2):
            mods[slug] = json.load(open(p2))
        else:
            print("MISSING tbva:", slug)
        if os.path.exists(p1):
            s1[slug] = json.load(open(p1))
        else:
            print("MISSING stage1:", slug)
    wb = Workbook()
    wb.remove(wb.active)
    build_overview(wb, mods)
    for slug in ORDER:
        if slug in mods:
            build_sheet(wb, slug, mods[slug], s1.get(slug))
    wb.save(OUT)
    print("saved", OUT, "sheets:", len(wb.sheetnames))


if __name__ == "__main__":
    main()
