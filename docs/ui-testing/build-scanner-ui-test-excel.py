#!/usr/bin/env python3
"""Generate PAM Scanner Integration UI test workbook with embedded screenshots."""
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.drawing.image import Image as XLImage
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent
SHOT_DIR = ROOT / "screenshots"
OUT = ROOT / "PAM-Scanner-UI-Test-192.168.0.54.xlsx"

URL = "https://192.168.0.54:9000/pam/scanner/scanners"
USER = "guacadmin"
PASSWORD = "Admin@12345"

HEADER_FILL = PatternFill("solid", fgColor="1E3A5F")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
WRAP = Alignment(wrap_text=True, vertical="top")


def style_header_row(ws, row=1):
    for cell in ws[row]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def set_col_widths(ws, widths):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


wb = Workbook()

# --- Sheet 1: Overview ---
ws0 = wb.active
ws0.title = "Overview"
rows = [
    ["PAM Scanner Integration — UI test pack"],
    [f"Date: {date.today().isoformat()}"],
    [f"Environment URL: {URL}"],
    [f"Test user: {USER}"],
    ["Password: (see Credentials sheet — do not email plain text)"],
    [],
    ["Browser SSL (self-signed cert)"],
    ["1. Open the URL in Chrome/Edge."],
    ["2. If you see 'Your connection is not private' / ERR_CERT_AUTHORITY_INVALID:"],
    ["   • Click Advanced (or Show Details → proceed link)."],
    ["   • Choose 'Proceed to 192.168.0.54 (unsafe)'."],
    ["3. CyberSIO login appears — complete CAPTCHA, then Sign In."],
    [],
    ["Scope"],
    ["• Scanner Integration list (cards/table), Check Health, Add/Edit scanner"],
    ["• File Activity Log & File Review (navigation from PAM menu if enabled)"],
    ["• File size fields are hidden in UI (verify not shown)"],
    [],
    ["Automation note"],
    ["Headless capture hit login CAPTCHA; execute manual steps and attach snaps in Snapshots sheet."],
]
for r, row in enumerate(rows, start=1):
    ws0.cell(r, 1, row[0] if row else "")
ws0.cell(1, 1).font = Font(bold=True, size=14)
set_col_widths(ws0, [100])

# --- Sheet 2: Credentials ---
ws_cred = wb.create_sheet("Credentials")
ws_cred.append(["Field", "Value"])
ws_cred.append(["Username", USER])
ws_cred.append(["Password", PASSWORD])
ws_cred.append(["Realm (SSO)", "master (optional — use local Sign In above)"])
style_header_row(ws_cred)
set_col_widths(ws_cred, [22, 40])

# --- Sheet 3: Test cases ---
ws = wb.create_sheet("TestCases")
headers = [
    "ID",
    "Module",
    "Test case",
    "Steps",
    "Expected result",
    "Actual result",
    "Pass/Fail",
    "Screenshot ref",
]
ws.append(headers)
style_header_row(ws)

cases = [
    (
        "TC-01",
        "Access",
        "Open Scanner Integration via HTTPS",
        f"1. Browse to {URL}\n2. Bypass cert warning (Advanced → Proceed)\n3. Wait for CyberSIO shell",
        "Page loads without cert block; login or app shell visible",
        "",
        "",
        "SNAP-01, SNAP-02",
    ),
    (
        "TC-02",
        "Auth",
        "Local sign-in",
        f"1. Username: {USER}\n2. Password: (Credentials sheet)\n3. Enter CAPTCHA\n4. Sign In",
        "Redirect to PAM; Scanner Integration reachable",
        "",
        "",
        "SNAP-02",
    ),
    (
        "TC-03",
        "Scanner list",
        "Scanner Integration header & counts",
        "Navigate to Scanner Integration\nVerify title, scanner count chips (total / healthy)",
        "Counts match configured scanners; no console errors",
        "",
        "",
        "SNAP-03",
    ),
    (
        "TC-04",
        "Scanner list",
        "Scanner cards content",
        "Verify each card: name, type, endpoint, health badge, timeouts, malware policy, Active/Inactive",
        "Max File Size NOT shown (hidden). Health badge updates after check.",
        "",
        "",
        "SNAP-03",
    ),
    (
        "TC-05",
        "Health",
        "Check Health",
        "Click Check Health\nWait for toast",
        "Toast success or N unhealthy; badges reflect DB health_status",
        "",
        "",
        "SNAP-04",
    ),
    (
        "TC-06",
        "Scanner CRUD",
        "Add scanner modal",
        "Click Add Scanner\nVerify fields: name, type, endpoint, timeouts, malware action",
        "Max File Size field NOT visible. Save succeeds.",
        "",
        "",
        "SNAP-05",
    ),
    (
        "TC-07",
        "Scanner CRUD",
        "Edit scanner",
        "Edit existing scanner\nChange malware action or status\nSave",
        "Updates persist; Max File Size still hidden; defaults 1024 MB on backend",
        "",
        "",
        "SNAP-06",
    ),
    (
        "TC-08",
        "File Activity",
        "Activity log columns",
        "Open File Activity Log\nUpload or use existing rows",
        "File name shown; file size under name NOT shown (sandbox score OK if present)",
        "",
        "",
        "SNAP-07",
    ),
    (
        "TC-09",
        "File Review",
        "Review queue",
        "Open File Review\nOpen a held file modal",
        "Size field NOT in modal; approve/reject only when pending",
        "",
        "",
        "SNAP-08",
    ),
    (
        "TC-10",
        "Session",
        "Logout vs cancel labels",
        "Hold file → logout (no Cancel) vs Cancel transfer",
        "Logout → Session closed/Expired on PAM (after core PATCH expired). Cancel → Cancelled by user.",
        "",
        "",
        "SNAP-09",
    ),
]

for c in cases:
    ws.append(c)

for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
    for cell in row:
        cell.alignment = WRAP

set_col_widths(ws, [8, 14, 22, 36, 28, 20, 10, 14])
ws.freeze_panes = "A2"

# --- Sheet 4: Snapshots ---
ws_snap = wb.create_sheet("Snapshots")
ws_snap.append(["Ref", "Description", "File"])
style_header_row(ws_snap)

snap_meta = [
    ("SNAP-01", "App shell loading (HTTPS OK after ignore cert)", "01-initial-page.png"),
    ("SNAP-02", "CyberSIO login (CAPTCHA required)", "04-scanner-integration.png"),
    ("SNAP-03", "Scanner Integration — manual after login", "(attach after test)"),
    ("SNAP-04", "After Check Health", "(attach after test)"),
    ("SNAP-05", "Add Scanner modal", "(attach after test)"),
    ("SNAP-06", "Edit Scanner modal", "(attach after test)"),
    ("SNAP-07", "File Activity Log", "(attach after test)"),
    ("SNAP-08", "File Review modal", "(attach after test)"),
    ("SNAP-09", "Session close vs cancel row", "(attach after test)"),
]

row_anchor = 2
for ref, desc, fname in snap_meta:
    ws_snap.cell(row_anchor, 1, ref)
    ws_snap.cell(row_anchor, 2, desc)
    ws_snap.cell(row_anchor, 3, fname)
    path = SHOT_DIR / fname
    if path.is_file():
        img = XLImage(str(path))
        img.width = min(img.width, 520)
        img.height = int(img.height * (520 / max(img.width, 1))) if img.width > 520 else img.height
        ws_snap.add_image(img, f"E{row_anchor}")
    row_anchor += 22

set_col_widths(ws_snap, [10, 42, 28, 4, 55])
ws_snap.cell(1, 5, "Preview").font = Font(bold=True)

wb.save(OUT)
print(f"Wrote {OUT}")
