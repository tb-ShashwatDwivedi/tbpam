#!/usr/bin/env python3
"""Scanner module API test cases — Excel (QA column format)."""
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "PAM-Scanner-API-Test-Cases.xlsx"

PRODUCT = "tbPAM Backend — Scanner / File Scan"
RELEASE = "UAT (Sep 2026)"
BASE = "https://192.168.0.54:4002"
PREFIX = f"{BASE}/v1/tbpam"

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
]

FILL = PatternFill("solid", fgColor="1F4E78")
FONT = Font(bold=True, color="FFFFFF", size=10)
WRAP = Alignment(wrap_text=True, vertical="top")


def row(
    tid,
    module,
    endpoint,
    scenario,
    inp,
    expected,
    artifacts="scanner-api-tests.http",
):
    return [tid, PRODUCT, RELEASE, module, endpoint, scenario, inp, expected, "", artifacts]


def api(method, path, auth, extra=""):
    return f"{method} {PREFIX}{path}\nAuth: {auth}\n{extra}".strip()


CASES = []

# --- Health ---
CASES += [
    row(
        "API-001",
        "Platform",
        "GET /health",
        "PAM process health",
        api("GET", "/health", "none"),
        "HTTP 200, body OK",
    ),
    row(
        "API-002",
        "Platform",
        "GET /v1/tbpam/health",
        "PAM API prefix health",
        api("GET", "/v1/tbpam/health", "none"),
        "HTTP 200",
    ),
]

# --- Scanner configuration (UI admin — Bearer token) ---
MOD_CFG = "Scanner configuration"
CASES += [
    row(
        "API-010",
        MOD_CFG,
        "GET /scanners",
        "List all scanner configurations",
        api("GET", "/scanners", "Bearer <tbpam_token>"),
        "200 success:true; data[] with id, scannerType, serverEndpoint, healthStatus, status",
    ),
    row(
        "API-011",
        MOD_CFG,
        "POST /scanners",
        "Create antimalware scanner",
        api(
            "POST",
            "/scanners",
            "Bearer <tbpam_token>",
            'Body JSON: {"name":"AV-Test","scannerType":"antimalware","serverEndpoint":"http://192.168.0.236:8088","status":"active","malwareAction":"review","connectionTimeoutSec":30,"scanTimeoutSec":300}',
        ),
        "201 or 200; health probe runs; duplicate type → 409",
    ),
    row(
        "API-012",
        MOD_CFG,
        "POST /scanners",
        "Duplicate scanner type rejected",
        api("POST", "/scanners", "Bearer", "Second antimalware while one exists"),
        "409 success:false; message mentions one scanner per type",
    ),
    row(
        "API-013",
        MOD_CFG,
        "POST /scanners",
        "Create sandbox scanner",
        api(
            "POST",
            "/scanners",
            "Bearer",
            '{"scannerType":"sandbox","serverEndpoint":"http://192.168.0.236:8000",...}',
        ),
        "200/201; only one sandbox allowed",
    ),
    row(
        "API-014",
        MOD_CFG,
        "GET /scanners/{id}",
        "Get scanner by id",
        api("GET", "/scanners/1", "Bearer"),
        "200 data object; 404 unknown id",
    ),
    row(
        "API-015",
        MOD_CFG,
        "PUT /scanners/{id}",
        "Update status inactive",
        api("PUT", "/scanners/1", "Bearer", '{"status":"inactive"}'),
        "200; status persisted",
    ),
    row(
        "API-016",
        MOD_CFG,
        "PUT /scanners/{id}",
        "Invalid malwareAction rejected",
        api("PUT", "/scanners/1", "Bearer", '{"malwareAction":"escalate"}'),
        "400 validation error",
    ),
    row(
        "API-017",
        MOD_CFG,
        "DELETE /scanners/{id}",
        "Delete scanner",
        api("DELETE", "/scanners/1", "Bearer"),
        "200; subsequent GET 404",
    ),
    row(
        "API-018",
        MOD_CFG,
        "POST /scanners/check-endpoint",
        "Probe endpoint without save",
        api(
            "POST",
            "/scanners/check-endpoint",
            "Bearer",
            '{"serverEndpoint":"http://192.168.0.236:8088","scannerType":"antimalware"}',
        ),
        "200 success:false when unhealthy; data.healthStatus unhealthy|degraded; HTTP always 200",
    ),
    row(
        "API-019",
        MOD_CFG,
        "POST /scanners/{id}/health-check",
        "Persist health on saved scanner",
        api("POST", "/scanners/1/health-check", "Bearer"),
        "200 JSON; success true/false; DB health_status updated; unhealthy returns success:false not 503",
    ),
]

# --- Core integration (X-API-Key) ---
MOD_CORE = "tbpam-core file scan"
KEY = "X-API-Key: <X_API_KEY from .env>"
CASES += [
    row(
        "API-020",
        MOD_CORE,
        "POST /scanners/scan",
        "Missing API key",
        api("POST", "/scanners/scan", "none", "Body: raw bytes"),
        "401 Invalid or missing API key",
    ),
    row(
        "API-021",
        MOD_CORE,
        "POST /scanners/scan",
        "Clean file — terminal allow (AV active)",
        api(
            "POST",
            "/scanners/scan",
            KEY,
            "Headers: X-File-Name, X-Username, X-Session-Id, X-Transfer-Id, X-Transfer-Direction: upload\nBody: benign text",
        ),
        "200 data.terminal=true, allowed=true; eventId present",
    ),
    row(
        "API-022",
        MOD_CORE,
        "POST /scanners/scan",
        "EICAR — malicious block or review",
        api("POST", "/scanners/scan", KEY, "Body: EICAR string; AV active"),
        "200 terminal true, allowed false OR 202 hold; scanResult malicious",
    ),
    row(
        "API-023",
        MOD_CORE,
        "POST /scanners/scan",
        "Sandbox-only routing — any extension",
        api("POST", "/scanners/scan", KEY, "AV inactive, sandbox active; file sample.zip"),
        "202 sandbox_queued; terminal false; pollAfterSeconds ~5",
    ),
    row(
        "API-024",
        MOD_CORE,
        "POST /scanners/scan",
        "No scanners configured — bypass",
        api("POST", "/scanners/scan", KEY, "No active AV/sandbox"),
        "200 allowed true; action skipped / antimalware_not_configured",
    ),
    row(
        "API-025",
        MOD_CORE,
        "POST /scanners/scan",
        "Oversized file",
        api("POST", "/scanners/scan", KEY, "Body > maxFileSizeMb"),
        "413 file too large",
    ),
    row(
        "API-026",
        MOD_CORE,
        "GET /file-scan-events/{id}/status",
        "Poll non-terminal sandbox",
        api("GET", "/file-scan-events/{eventId}/status", KEY),
        "200 data.terminal false until CAPE done; then pending_review or terminal block",
    ),
    row(
        "API-027",
        MOD_CORE,
        "GET /file-scan-events/{id}/status",
        "Poll after user cancel",
        api("GET", "/file-scan-events/{id}/status", KEY, "After PATCH failed+Cancelled by user"),
        "terminal true; allowed false; decision_reason cancelled_by_user",
    ),
    row(
        "API-028",
        MOD_CORE,
        "PATCH /file-scan-events/{id}/outcome",
        "Transfer completed",
        api("PATCH", "/file-scan-events/{id}/outcome", KEY, '{"status":"completed"}'),
        "200; transfer_status completed",
    ),
    row(
        "API-029",
        MOD_CORE,
        "PATCH /file-scan-events/{id}/outcome",
        "User cancel (core contract)",
        api(
            "PATCH",
            "/file-scan-events/{id}/outcome",
            KEY,
            '{"status":"failed","errorMessage":"Cancelled by user"}',
        ),
        "200; transfer_status failed; decision_reason cancelled_by_user; NOT SQL $2 error",
    ),
    row(
        "API-030",
        MOD_CORE,
        "PATCH /file-scan-events/{id}/outcome",
        "Session closed / logout",
        api(
            "PATCH",
            "/file-scan-events/{id}/outcome",
            KEY,
            '{"status":"expired","errorMessage":"Session closed. This file is no longer available for review."}',
        ),
        "200; scan_status & transfer_status expired; decision_reason expired",
    ),
    row(
        "API-031",
        MOD_CORE,
        "PATCH /file-scan-events/{id}/outcome",
        "Invalid status",
        api("PATCH", "/file-scan-events/{id}/outcome", KEY, '{"status":"blocked"}'),
        "400 status must be completed, failed, or expired",
    ),
    row(
        "API-032",
        MOD_CORE,
        "PATCH /file-scan-events/{id}/outcome",
        "Expired idempotent",
        api("PATCH", "/file-scan-events/{id}/outcome", KEY, '{"status":"expired"} — send twice'),
        "Both 200; no data loss",
    ),
    row(
        "API-033",
        MOD_CORE,
        "POST /file-scan-events/audit",
        "Outbound download audit",
        api(
            "POST",
            "/file-scan-events/audit",
            KEY,
            'JSON metadata only direction download',
        ),
        "200; audit row created; no scan of bytes",
    ),
]

# --- Admin file scan events (Bearer) ---
MOD_EVT = "File scan events (admin)"
CASES += [
    row(
        "API-040",
        MOD_EVT,
        "GET /file-scan-events",
        "File Activity list",
        api("GET", "/file-scan-events?page=1&limit=20&interval=7d", "Bearer"),
        "200 paginated data[]; fields include scanStatus, transferStatus, reason",
    ),
    row(
        "API-041",
        MOD_EVT,
        "GET /file-scan-events",
        "Filter scanResult malicious",
        api("GET", "/file-scan-events?scanResult=malicious", "Bearer"),
        "Only malicious rows",
    ),
    row(
        "API-042",
        MOD_EVT,
        "GET /file-scan-events/stats",
        "Dashboard counters",
        api("GET", "/file-scan-events/stats?interval=7d", "Bearer"),
        "200 data: malicious, pendingReview, allowed, blocked, total",
    ),
    row(
        "API-043",
        MOD_EVT,
        "GET /file-scan-events/export",
        "Export CSV",
        api("GET", "/file-scan-events/export?export=1&limit=5000", "Bearer"),
        "200 export payload; ≤5000 rows",
    ),
    row(
        "API-044",
        MOD_EVT,
        "GET /file-scan-events/review",
        "File Review queue alias",
        api("GET", "/file-scan-events/review?interval=30d", "Bearer"),
        "Same as forReview=true list",
    ),
    row(
        "API-045",
        MOD_EVT,
        "GET /file-scan-events?forReview=true",
        "Review history from file_review_history",
        api("GET", "/file-scan-events?forReview=true&interval=30d", "Bearer"),
        "200; includes approved/rejected/expired/cancelled; uses history table",
    ),
    row(
        "API-046",
        MOD_EVT,
        "PATCH /file-scan-events/{id}/review",
        "Approve held file",
        api("PATCH", "/file-scan-events/{id}/review", "Bearer", '{"decision":"approve","comment":"ok"}'),
        "200; scan_status approved; reviewer recorded",
    ),
    row(
        "API-047",
        MOD_EVT,
        "PATCH /file-scan-events/{id}/review",
        "Reject held file",
        api("PATCH", "/file-scan-events/{id}/review", "Bearer", '{"decision":"reject"}'),
        "200; scan_status rejected; transfer blocked",
    ),
    row(
        "API-048",
        MOD_EVT,
        "PATCH /file-scan-events/{id}/review",
        "Review after user cancel",
        api("PATCH", "/file-scan-events/{id}/review", "Bearer", "event cancelled_by_user"),
        "409 not available for review",
    ),
    row(
        "API-049",
        MOD_EVT,
        "PATCH /file-scan-events/{id}/review",
        "Invalid decision",
        api("PATCH", "/file-scan-events/{id}/review", "Bearer", '{"decision":"maybe"}'),
        "400 decision must be approve or reject",
    ),
]

# --- Policy / TTL ---
MOD_POL = "Scanner policy & TTL"
CASES += [
    row(
        "API-050",
        MOD_POL,
        "GET /file-scan-events/{id}/status",
        "Review TTL expiresAt",
        api("GET", "/file-scan-events/{id}/status", KEY, "After pending_review"),
        "expiresAt ~ now + FILE_SCAN_REVIEW_TTL_HOURS (default 24h), not scan_timeout 300s",
    ),
    row(
        "API-051",
        MOD_POL,
        "Background job",
        "processSandboxScanBatch expire",
        "Wait past expires_at on pending_review",
        "Row scan_status expired; user_message session closed text; history expired",
    ),
    row(
        "API-052",
        MOD_POL,
        "POST /scanners/scan",
        "malwareAction review",
        api("POST", "/scanners/scan", KEY, "Malicious + review policy"),
        "pending_review; action_taken pending_approval",
    ),
    row(
        "API-053",
        MOD_POL,
        "POST /scanners/scan",
        "failureAction escalate → sandbox queue on AV error",
        api("POST", "/scanners/scan", KEY, "AV down, sandbox up"),
        "Routes to sandbox not silent bypass",
    ),
]

wb = Workbook()
ws = wb.active
ws.title = "API_TestCases"
ws.append(HEADERS)
for c in ws[1]:
    c.fill = FILL
    c.font = FONT
    c.alignment = Alignment(horizontal="center", wrap_text=True)

for case in CASES:
    ws.append(case)
for r in range(2, ws.max_row + 1):
    for c in range(1, len(HEADERS) + 1):
        ws.cell(r, c).alignment = WRAP

widths = [10, 24, 12, 22, 36, 32, 48, 44, 10, 22]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = "A2"
ws.auto_filter.ref = ws.dimensions

ws2 = wb.create_sheet("HowToRun")
lines = [
    [f"Base URL: {PREFIX}"],
    [f"Generated: {date.today().isoformat()}"],
    [],
    ["Auth"],
    ["tbpam-core (Guacamole): X-API-Key header = process.env.X_API_KEY on tbpam-backend"],
    ["PAM UI / Postman admin: Authorization Bearer <token from CyberSIO login>"],
    [],
    ["Sample curls: see docs/ui-testing/scanner-api-tests.http in repo"],
    [],
    ["Swagger (if TYPE=development): GET /v1/tbpam/docs"],
]
for i, line in enumerate(lines, 1):
    ws2.cell(i, 1, line[0] if line else "")
ws2.column_dimensions["A"].width = 90

wb.save(OUT)
print(f"Wrote {OUT} ({len(CASES)} API test cases)")
