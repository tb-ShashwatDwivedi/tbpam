#!/usr/bin/env python3
"""PAM UI test cases — standard QA column format (Scanner, Discovery/VM, File Transfer)."""
from datetime import date
from pathlib import Path

import re

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent
SHOT_DIR = ROOT / "screenshots"
OUT = ROOT / "PAM-UI-Test-Cases-192.168.0.54.xlsx"

# SNAP id (in artifacts column) → PNG under docs/ui-testing/screenshots/
SNAP_TO_FILE = {
    "SNAP-SCN-01": "SNAP-SCN-01-loading.png",
    "SNAP-SCN-02": "SNAP-SCN-02-login.png",
    "SNAP-SCN-03": "SNAP-SCN-03-scanner-health-toast.png",
    "SNAP-SCN-07": "SNAP-SCN-07-file-activity.png",
    "SNAP-SCN-08": "SNAP-SCN-08-file-activity-rows.png",
    "SNAP-SCN-09": "SNAP-SCN-09-file-review.png",
    "SNAP-DSC-01": "SNAP-DSC-01-discovery.png",
    "SNAP-FT-01": "SNAP-FT-01-audit.png",
    "SNAP-FT-04": "SNAP-FT-01-audit.png",
}

PRODUCT = "tbPAM (CyberSIO PAM UI)"
RELEASE = "UAT / 0.0.0 (Sep 2026)"
BASE_URL = "https://192.168.0.54:9000"
USER = "guacadmin"
PASSWORD = "Admin@12345"

HEADERS = [
    "Test Case ID",
    "tool/product name",
    "release version",
    "Module Name",
    "File Name",
    "Scenario",
    "Input",
    "Expected Result (Expected output/behavior)",
    "Status (Pass/Fail)",
    "artifacts",
    "screenshot file (on disk)",
    "Screenshot (embedded)",
]

HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=10)
WRAP = Alignment(wrap_text=True, vertical="top")


def style_sheet(ws):
    for col, cell in enumerate(ws[1], start=1):
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions


def add_rows(ws, cases):
    for row in cases:
        ws.append(row)
    for r in range(2, ws.max_row + 1):
        for c in range(1, len(HEADERS) + 1):
            ws.cell(r, c).alignment = WRAP


def resolve_snap_path(artifacts: str) -> Path | None:
    if not artifacts:
        return None
    upper = artifacts.upper()
    for key in sorted(SNAP_TO_FILE, key=lambda k: len(k), reverse=True):
        if key in upper:
            p = SHOT_DIR / SNAP_TO_FILE[key]
            if p.is_file():
                return p
    return None


def embed_thumb(ws, row: int, col_letter: str, image_path: Path, max_width: int = 320):
    img = XLImage(str(image_path))
    if img.width > max_width:
        scale = max_width / img.width
        img.width = int(img.width * scale)
        img.height = int(img.height * scale)
    ws.add_image(img, f"{col_letter}{row}")
    ws.row_dimensions[row].height = max(80, min(220, img.height * 0.75))


def tc(
    tid,
    module,
    file_name,
    scenario,
    input_text,
    expected,
    artifacts="",
):
    snap_path = resolve_snap_path(artifacts)
    rel = ""
    if snap_path:
        rel = str(snap_path.relative_to(ROOT.parent.parent))  # tb-PAM/docs/...
    return [
        tid,
        PRODUCT,
        RELEASE,
        module,
        file_name,
        scenario,
        input_text,
        expected,
        "",
        artifacts,
        rel,
        "",
    ]


# --- Test case definitions ---
CASES = []

# ========== SCANNER ==========
MOD_SCAN = "Scanner"
SCAN_ROUTE = "/pam/scanner/scanners"
CASES += [
    tc(
        "SCN-001",
        MOD_SCAN,
        f"{SCAN_ROUTE} · ScannerIntegration.jsx",
        "Access Scanner Integration over HTTPS with self-signed certificate",
        f"1. Open {BASE_URL}{SCAN_ROUTE}\n2. Advanced → Proceed to 192.168.0.54\n3. Login: {USER} / (password) + CAPTCHA",
        "CyberSIO loads; Scanner Integration page visible with scanner cards or empty state",
        "SNAP-SCN-01",
    ),
    tc(
        "SCN-002",
        MOD_SCAN,
        "ScannerIntegration.jsx",
        "Scanner list summary chips",
        "Configure ≥1 scanner; open Scanners page",
        "Chips show total scanners and Healthy/Unhealthy counts consistent with health badges",
        "SNAP-SCN-02",
    ),
    tc(
        "SCN-003",
        MOD_SCAN,
        "ScannerIntegration.jsx · Check Health",
        "Manual health check updates DB and UI",
        "Click Check Health; wait for toast",
        "Toast reports success or N unhealthy; card badges and last-checked time update; unhealthy scanner shows Unhealthy (not stuck Healthy)",
        "SNAP-SCN-03",
    ),
    tc(
        "SCN-004",
        MOD_SCAN,
        "AddScannerModal.jsx",
        "Add antimalware scanner",
        "Add Scanner → name, type Antimalware, endpoint http://<clam-host>:8088, Active, malware policy Hold for review → Save",
        "Scanner created; appears in list; Max File Size field not shown (hidden); backend accepts config",
        "SNAP-SCN-04",
    ),
    tc(
        "SCN-005",
        MOD_SCAN,
        "AddScannerModal.jsx",
        "Add sandbox (CAPE) scanner",
        "Add Scanner → type Sandbox, endpoint http://<cape-host>:8000 → Save",
        "Single sandbox per type rule enforced; health check can reach /apiv2 or configured health path",
        "SNAP-SCN-05",
    ),
    tc(
        "SCN-006",
        MOD_SCAN,
        "AddScannerModal.jsx",
        "Edit scanner status Active/Inactive",
        "Edit scanner → toggle Inactive → Save",
        "Status persists; inactive AV does not block routing when sandbox active (per PAM policy)",
        "SNAP-SCN-06",
    ),
    tc(
        "SCN-007",
        MOD_SCAN,
        "/pam/scanner/file-activity · FileActivityLog.jsx",
        "File Activity Log columns and hidden file size",
        "Upload test file via Guacamole SFTP; open File Activity Log",
        "Row shows user, file, scanner, result, status, action, transfer; file size not displayed under filename",
        "SNAP-SCN-07",
    ),
    tc(
        "SCN-008",
        MOD_SCAN,
        "FileActivityLog.jsx · sandbox flow",
        "Sandbox malicious → pending review",
        "Upload EICAR or CAPE malicious sample (sandbox-only or AV+review policy)",
        "Result Malicious; Status Pending review; Transfer Held; poll until pending_review",
        "SNAP-SCN-08",
    ),
    tc(
        "SCN-009",
        MOD_SCAN,
        "/pam/scanner/file-review · FileReviewQueue.jsx",
        "File Review approve/reject",
        "Open File Review → Review → Approve with comment",
        "Row moves to approved history; Guacamole can resume if session open",
        "SNAP-SCN-09",
    ),
    tc(
        "SCN-010",
        MOD_SCAN,
        "FileReviewQueue.jsx · cancel vs session",
        "User Cancel transfer labeling",
        "Hold file → press Cancel transfer in Guacamole (do not logout)",
        "Activity log: Status/Action/Transfer = Cancelled by user; decision_reason cancelled_by_user",
        "SNAP-SCN-10",
    ),
    tc(
        "SCN-011",
        MOD_SCAN,
        "FileActivityLog.jsx · session close",
        "Logout while transfer held — not Cancelled by user",
        "Hold file → logout/close Guacamole session (no Cancel)",
        "After core PATCH expired: Session closed / Expired — not Held, not Cancelled by user",
        "SNAP-SCN-11 · core log outcome expired",
    ),
    tc(
        "SCN-012",
        MOD_SCAN,
        "file_review_history · PAM backend",
        "File Review history retention",
        "Complete review actions over 30d window; set interval 30d on File Review",
        "Approved/rejected/expired/cancelled rows visible in File Review history table",
        "SNAP-SCN-09",
    ),
    tc(
        "SCN-013",
        MOD_SCAN,
        "ScannerIntegration.jsx · login gate",
        "Unauthenticated access redirects to CyberSIO login",
        f"Open {BASE_URL}{SCAN_ROUTE} without session",
        "Login form with Username, Password, CAPTCHA, Sign In (see SNAP-SCN-02)",
        "SNAP-SCN-02",
    ),
    tc(
        "SCN-014",
        MOD_SCAN,
        "ScannerCard.jsx",
        "Scanner card health toast vs badge",
        "Check Health when one scanner down",
        "Red toast N unhealthy; card badge Unhealthy for failed scanner (see SNAP-SCN-03)",
        "SNAP-SCN-03",
    ),
    tc(
        "SCN-015",
        MOD_SCAN,
        "FileActivityLog.jsx",
        "Mixed rows: held, cancelled, scan error",
        "Run sandbox upload + cancel + pending review scenarios",
        "Rows match screenshot: Scan Error subtext, Pending review Held, Cancelled by user columns",
        "SNAP-SCN-08",
    ),
]

# ========== DISCOVERY / VM ASSET CONNECTION ==========
MOD_DISC = "Discovery · Asset connection (VM)"
DISC_ROUTE = "/pam/discover/accounts"
CASES += [
    tc(
        "DSC-001",
        MOD_DISC,
        f"{DISC_ROUTE} · Discover.jsx",
        "Open Discovery accordion",
        f"Navigate {BASE_URL}{DISC_ROUTE}",
        "Tabs/accordion: Discover Accounts, Account Discovery Tasks, Execution History",
        "SNAP-DSC-01",
    ),
    tc(
        "DSC-002",
        MOD_DISC,
        "DiscoverAccounts.jsx · GET /v1/tbpam/connections",
        "Asset connection list loads (VM/SSH targets)",
        "Open Account Discovery Tasks tab",
        "Table lists connections: Name, protocol, identifier; pagination works; search filters rows",
        "SNAP-DSC-02",
    ),
    tc(
        "DSC-003",
        MOD_DISC,
        "DiscoverAccountHeaderCells.jsx · Execute",
        "Execute discovery on VM asset",
        "Click Terminal (Execute) on a row where protocol=ssh and VM is reachable from PAM",
        "Streaming Logs modal opens; shows Connected to stream; log lines stream in green console",
        "SNAP-DSC-03",
    ),
    tc(
        "DSC-004",
        MOD_DISC,
        "SSE /v1/tbpam/account-discovery/stream",
        "Discovery completes successfully on VM",
        "Run Execute on valid Linux VM with discovery credentials configured",
        "done event: Discovery Completed, Hosts Processed ≥1, Accounts Stored ≥0; modal can close without browser hang",
        "SNAP-DSC-04",
    ),
    tc(
        "DSC-005",
        MOD_DISC,
        "DiscoverAccounts.jsx · SSE error",
        "Unreachable or wrong VM / credentials",
        "Execute on asset with wrong IP, powered-off VM, or blocked SSH",
        "Stream shows Backend error or Connection lost; SSE closes; user can retry after fix",
        "SNAP-DSC-05",
    ),
    tc(
        "DSC-006",
        MOD_DISC,
        "DiscoverAccounts.jsx · modal close",
        "Close stream modal aborts SSE",
        "Start Execute → click X on Streaming Logs",
        "Modal closes; EventSource closed (no duplicate streams on next Execute)",
        "SNAP-DSC-06",
    ),
    tc(
        "DSC-007",
        MOD_DISC,
        "ExecutionHistory.jsx · GET execution-history",
        "Execution history records VM runs",
        "After successful DSC-004, open Execution History tab",
        "New run appears with timestamp, asset, status aligned with stream result",
        "SNAP-DSC-07",
    ),
    tc(
        "DSC-008",
        MOD_DISC,
        "AccountDiscovery.jsx · DISCOVER_ACCOUNTS",
        "Discover Accounts data view",
        "Open Discover Accounts tab; search accounts",
        "Discovered accounts listed (or API-backed list); login_state Success/Failed visible",
        "SNAP-DSC-08",
    ),
    tc(
        "DSC-009",
        MOD_DISC,
        "VM connectivity pre-check",
        "SSH port and firewall for discovery worker",
        "From PAM backend host: ssh to VM identifier on port 22",
        "TCP connect succeeds before UI Execute; if fail, fix network before blaming UI",
        "SNAP-DSC-09 · ssh -v log",
    ),
    tc(
        "DSC-010",
        MOD_DISC,
        "Auth on SSE stream",
        "Stream API with logged-in session",
        "Execute while logged in as admin; repeat after session timeout",
        "Authenticated stream works; expired session shows connection error (re-login)",
        "SNAP-DSC-10",
    ),
]

# ========== FILE TRANSFER ==========
MOD_FT = "File Transfer (SFTP + Audit)"
CASES += [
    tc(
        "FT-001",
        MOD_FT,
        "Guacamole SFTP client · tbpam-core sftp-scan-gate",
        "Inbound SFTP upload through scan gate",
        "Open RDP/SFTP session to asset; upload small clean .txt file",
        "Transfer completes or queues scan; no client crash; PAM scan event created",
        "SNAP-FT-01",
    ),
    tc(
        "FT-002",
        MOD_FT,
        "sftp-scan-gate.js · POST /scanners/scan",
        "Upload blocked when malicious",
        "Upload EICAR or known malicious sample (AV or sandbox policy block/review)",
        "Transfer blocked or held; userMessage shown in client; File Activity row created",
        "SNAP-FT-02",
    ),
    tc(
        "FT-003",
        MOD_FT,
        "FileActivityLog.jsx",
        "Transfer column semantics",
        "Cases: allowed clean, held review, blocked malicious, cancelled, session expired",
        "Transfer shows Completed/Held/Blocked/Cancelled by user/Expired per policy — not raw not_started alone",
        "SNAP-FT-03",
    ),
    tc(
        "FT-004",
        MOD_FT,
        "/pam/sftp-file-transfer-audit-logs · SftpFileTransferAuditLogs.jsx",
        "SFTP audit log list",
        f"Open {BASE_URL}/pam/sftp-file-transfer-audit-logs",
        "Stats cards load; table shows uploads/downloads; filters by action; search works",
        "SNAP-FT-04",
    ),
    tc(
        "FT-005",
        MOD_FT,
        "SftpFileTransferAuditLogs.jsx · export",
        "Export audit logs",
        "Select interval/format → Export",
        "CSV/XLS downloads; rows match on-screen filters",
        "SNAP-FT-05",
    ),
    tc(
        "FT-006",
        MOD_FT,
        "Outbound download audit",
        "SFTP download from asset",
        "Download file from VM via Guacamole",
        "Download succeeds; outbound audit entry (if configured); no malware scan block on download",
        "SNAP-FT-06",
    ),
    tc(
        "FT-007",
        MOD_FT,
        "PATCH file-scan-events outcome",
        "Outcome PATCH after allow",
        "Approve held file; transfer completes",
        "Core PATCH completed; Activity log transfer Completed",
        "SNAP-FT-07 · core Scan outcome PATCH OK",
    ),
    tc(
        "FT-008",
        MOD_FT,
        "PATCH outcome failed bind",
        "Cancel transfer updates PAM",
        "Cancel held upload",
        "PATCH returns 200; transfer_status failed; cancelled_by_user",
        "SNAP-FT-08",
    ),
    tc(
        "FT-009",
        MOD_FT,
        "Session logout during upload",
        "Logout while file in Held/sandbox queue",
        "Start upload → logout without Cancel",
        "Core PATCH expired; UI Session closed — not Held indefinitely",
        "SNAP-FT-09",
    ),
    tc(
        "FT-010",
        MOD_FT,
        "FILE_SCAN_REVIEW_TTL_HOURS",
        "Review window not 5 minutes",
        "pending_review → GET .../file-scan-events/{id}/status",
        "expiresAt ~24h from review start (not scan_timeout 300s)",
        "SNAP-FT-10 · API JSON",
    ),
    tc(
        "FT-011",
        MOD_FT,
        "SftpFileTransferAuditLogs.jsx",
        "Audit page login shell (pre-auth)",
        f"Open audit URL logged out",
        "Same CyberSIO login as other PAM routes (SNAP-FT-01)",
        "SNAP-FT-01",
    ),
]

wb = Workbook()
ws = wb.active
ws.title = "TestCases"
ws.append(HEADERS)
add_rows(ws, CASES)
style_sheet(ws)

widths = [12, 22, 14, 28, 32, 36, 40, 12, 18, 42, 14]
for i, w in enumerate(widths, start=1):
    ws.column_dimensions[get_column_letter(i)].width = w

# Embed photos in column L for rows that have files
IMG_COL = "L"
embedded = 0
for row in range(2, ws.max_row + 1):
    rel = ws.cell(row, 11).value
    if not rel:
        art = ws.cell(row, 10).value or ""
        p = resolve_snap_path(str(art))
    else:
        p = Path(ROOT.parent.parent) / rel if not Path(rel).is_absolute() else Path(rel)
        if not p.is_file():
            p = SHOT_DIR / Path(rel).name
    if p and p.is_file():
        try:
            embed_thumb(ws, row, IMG_COL, p)
            embedded += 1
        except Exception as exc:
            ws.cell(row, 12, f"(embed failed: {exc})")

# --- Gallery: all PNGs on disk ---
ws_g = wb.create_sheet("SnapshotGallery")
ws_g.append(["File", "Path", "Preview"])
for col, cell in enumerate(ws_g[1], start=1):
    cell.fill = HEADER_FILL
    cell.font = HEADER_FONT

row_g = 2
for png in sorted(SHOT_DIR.glob("*.png")):
    ws_g.cell(row_g, 1, png.name)
    ws_g.cell(row_g, 2, str(png))
    try:
        embed_thumb(ws_g, row_g, "D", png, max_width=480)
    except Exception:
        pass
    row_g += 24

ws_g.column_dimensions["A"].width = 36
ws_g.column_dimensions["B"].width = 70
ws_g.column_dimensions["D"].width = 55

# Instructions sheet
ws2 = wb.create_sheet("Instructions")
inst = [
    ["PAM UI test execution"],
    [f"Environment: {BASE_URL}"],
    [f"Date template: {date.today().isoformat()}"],
    [f"User: {USER}  Password: {PASSWORD}"],
    [],
    ["Where screenshots live (add more PNGs here, then re-run build script):"],
    [str(SHOT_DIR)],
    [],
    ["Regenerate Excel with embedded images:"],
    ["python3 docs/ui-testing/build-pam-ui-test-excel.py"],
    ["node docs/ui-testing/capture-pam-ui.mjs   # auto-capture login shells"],
    [],
    ["SSL"],
    ["Chrome/Edge: Advanced → Proceed to 192.168.0.54 (unsafe)"],
    [],
    ["Sheets"],
    ["TestCases — column L has embedded photo when SNAP file exists"],
    ["SnapshotGallery — every PNG in screenshots/ folder"],
]
for i, line in enumerate(inst, start=1):
    ws2.cell(i, 1, line[0] if line else "")
ws2.column_dimensions["A"].width = 90

wb.save(OUT)
print(f"Wrote {OUT} ({len(CASES)} cases, {embedded} embedded images)")
print(f"Snapshots folder: {SHOT_DIR}")
