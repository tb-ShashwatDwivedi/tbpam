"""
Generates Excel (.xlsx) test-case sheets for the frontend changes.

Each feature is written to its own .xlsx file. Run:
    python3 generate_test_cases.py
"""

import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))

COLUMNS = [
    ("Test Case ID", 14),
    ("Feature / Module", 22),
    ("Test Scenario", 40),
    ("Pre-conditions", 30),
    ("Test Steps", 55),
    ("Test Data", 26),
    ("Expected Result", 50),
    ("Priority", 10),
    ("Test Type", 16),
    ("Status", 12),
]

HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
TITLE_FONT = Font(bold=True, color="1F4E78", size=14)
CELL_FONT = Font(size=10)
ALT_FILL = PatternFill("solid", fgColor="EAF1FB")
THIN = Side(style="thin", color="B7C3D0")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP_TOP = Alignment(wrap_text=True, vertical="top")
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)


def build_sheet(ws, title, rows):
    # Title row
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(COLUMNS))
    tcell = ws.cell(row=1, column=1, value=title)
    tcell.font = TITLE_FONT
    tcell.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 24

    # Header row
    header_row = 2
    for col_idx, (name, width) in enumerate(COLUMNS, start=1):
        c = ws.cell(row=header_row, column=col_idx, value=name)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = CENTER
        c.border = BORDER
        ws.column_dimensions[c.column_letter].width = width
    ws.row_dimensions[header_row].height = 26

    # Data rows
    for i, row in enumerate(rows):
        r = header_row + 1 + i
        for col_idx, value in enumerate(row, start=1):
            c = ws.cell(row=r, column=col_idx, value=value)
            c.font = CELL_FONT
            c.border = BORDER
            if col_idx in (1, 8, 9, 10):
                c.alignment = CENTER
            else:
                c.alignment = WRAP_TOP
            if i % 2 == 1:
                c.fill = ALT_FILL

    ws.freeze_panes = "A3"
    ws.sheet_view.showGridLines = False


def make_file(filename, sheets):
    """sheets: list of (sheet_title, page_title, rows)."""
    wb = Workbook()
    for idx, (sheet_title, page_title, rows) in enumerate(sheets):
        ws = wb.active if idx == 0 else wb.create_sheet()
        build_sheet(ws, page_title, rows)
        ws.title = sheet_title[:31]
    path = os.path.join(OUTPUT_DIR, filename)
    wb.save(path)
    print("Wrote", path)


# ---------------------------------------------------------------------------
# 1) COMMAND AUDIT (CommandAuditLogs + CommandMonitoring)
# ---------------------------------------------------------------------------
command_audit_rows = [
    ["CA_01", "Command Audit Logs", "Page loads restricted command audit logs",
     "User logged in with audit access",
     "1. Navigate to Command Audit Logs page\n2. Wait for table to load",
     "-",
     "Table loads with restricted command logs (type=restricted), default interval 1 day (1d)",
     "High", "Functional", ""],
    ["CA_02", "Command Audit Logs", "Time range dropdown default value",
     "On Command Audit Logs page",
     "1. Observe the Time range dropdown",
     "-",
     "Dropdown defaults to '1 day'; options are 1 day / 7 days / 30 days",
     "Medium", "UI", ""],
    ["CA_03", "Command Audit Logs", "Changing time range refetches table (core fix)",
     "Table already loaded with 1 day data",
     "1. Change Time range dropdown from '1 day' to '7 days'\n2. Observe network call and table",
     "interval=7d",
     "API is called again with interval=7d and table refreshes with new data (not stale)",
     "High", "Functional", ""],
    ["CA_04", "Command Audit Logs", "Time range 30 days refetch",
     "Table loaded",
     "1. Select '30 days' in Time range",
     "interval=30d",
     "API called with interval=30d and type=restricted; table updates",
     "High", "Functional", ""],
    ["CA_05", "Command Audit Logs", "Search with time range combined",
     "Table loaded",
     "1. Set Time range to '7 days'\n2. Type a command/user in search box",
     "search=<text>, interval=7d",
     "Table filters by search while keeping selected interval; API includes both params",
     "Medium", "Functional", ""],
    ["CA_06", "Command Audit Logs", "Export uses selected time range",
     "Time range set to '7 days'",
     "1. Set Time range '7 days'\n2. Select File type CSV\n3. Click Export",
     "interval=7d, format=csv, type=restricted",
     "CSV file downloads containing restricted logs for the selected interval",
     "High", "Functional", ""],
    ["CA_07", "Command Audit Logs", "Export as PDF",
     "On page",
     "1. Select File type PDF\n2. Click Export",
     "format=pdf",
     "PDF file downloads with restricted command audit logs",
     "Medium", "Functional", ""],
    ["CA_08", "Command Audit Logs", "Pagination works with interval",
     "More than 10 records exist",
     "1. Set interval\n2. Navigate to page 2",
     "page=1",
     "Second page loads keeping the same interval and type filters",
     "Medium", "Functional", ""],
    ["CA_09", "Command Audit Logs", "Empty state",
     "No logs for chosen interval",
     "1. Select interval with no data",
     "-",
     "Table shows 'No audit logs found' message; no crash",
     "Low", "UI", ""],
    ["CA_10", "Command Audit Logs", "Backend error handling",
     "Backend down / returns error",
     "1. Load page while API errors",
     "-",
     "Graceful empty/error state, no blank white screen",
     "High", "Negative", ""],

    ["CM_01", "Command Monitoring", "Page loads normal command logs",
     "User logged in",
     "1. Navigate to Command Monitoring page",
     "type=normal",
     "Table loads normal command execution logs with default interval 1 day",
     "High", "Functional", ""],
    ["CM_02", "Command Monitoring", "Changing time range refetches table (core fix)",
     "Table loaded with 1 day data",
     "1. Change Time range to '7 days'",
     "interval=7d, type=normal",
     "API refetched with interval=7d; table updates instead of showing stale data",
     "High", "Functional", ""],
    ["CM_03", "Command Monitoring", "30 days refetch retains type=normal",
     "Table loaded",
     "1. Select '30 days'",
     "interval=30d, type=normal",
     "API called with interval=30d and type=normal",
     "High", "Functional", ""],
    ["CM_04", "Command Monitoring", "Export uses selected time range",
     "Time range set",
     "1. Set Time range\n2. Choose format\n3. Click Export",
     "interval=<sel>, type=normal",
     "Export downloads normal command logs for the selected interval/format",
     "Medium", "Functional", ""],
    ["CM_05", "Command Monitoring", "Search + interval combined",
     "Table loaded",
     "1. Set interval\n2. Search by command/Asset/IP/device",
     "search=<text>",
     "Results filtered by search within selected interval",
     "Medium", "Functional", ""],
    ["CM_06", "Command Monitoring", "Empty state",
     "No normal logs for interval",
     "1. Select interval with no data",
     "-",
     "Shows 'No command logs found'",
     "Low", "UI", ""],
]

# ---------------------------------------------------------------------------
# 2) USER ACTIVITY (table + detail modal)
# ---------------------------------------------------------------------------
user_activity_rows = [
    ["UA_01", "User Activity - Table", "Page loads admin activity events",
     "Logged in with audit access",
     "1. Navigate to User Activity page",
     "-",
     "Table loads with columns: User, Action, Target, Created At, Details",
     "High", "Functional", ""],
    ["UA_02", "User Activity - Table", "Action badge colour coding",
     "Activity data present",
     "1. Observe Action column badges",
     "CREATE / UPDATE / DELETE",
     "CREATE=green, UPDATE=blue, DELETE=red, others=gray badge",
     "Medium", "UI", ""],
    ["UA_03", "User Activity - Table", "User column shows performed_by",
     "Data present",
     "1. Check User column value",
     "context.performed_by",
     "Shows performed_by; '-' when missing",
     "Medium", "Functional", ""],
    ["UA_04", "User Activity - Table", "Target column truncation",
     "Long target value",
     "1. Observe long target text",
     "-",
     "Target truncates with ellipsis and shows full text on hover (title)",
     "Low", "UI", ""],
    ["UA_05", "User Activity - Table", "Created At formatting",
     "Data present",
     "1. Check Created At column",
     "created_at ISO string",
     "Displays locale date-time; '-' if missing",
     "Low", "UI", ""],
    ["UA_06", "User Activity - Search", "Search by user/action/target",
     "Data present",
     "1. Type in search box",
     "search=<text>",
     "Table filters results by matching user/action/target",
     "Medium", "Functional", ""],
    ["UA_07", "User Activity - Modal", "Open details modal via eye icon",
     "At least one row present",
     "1. Click the Details (eye) icon on a row",
     "-",
     "Detail modal opens titled 'Activity #<id>'",
     "High", "Functional", ""],
    ["UA_08", "User Activity - Modal", "Overview section fields",
     "Modal open",
     "1. Observe Overview block",
     "-",
     "Shows Performed by, Source IP, Event type, Action badge, Target, Protocol, Detail, Performed at, Created at",
     "High", "Functional", ""],
    ["UA_09", "User Activity - Modal", "Changes table before/after (new feature)",
     "Activity has context.changes",
     "1. Open modal for a CREATE/UPDATE/DELETE activity\n2. Observe Changes table",
     "changes[].field/before/after",
     "Changes table shows Field | Previous | New with human-readable field labels",
     "High", "Functional", ""],
    ["UA_10", "User Activity - Modal", "Field label formatting",
     "Modal open with changes",
     "1. Observe Field column",
     "attributes.guac-organization",
     "Field 'attributes.guac-organization' displays as 'Organization' (prefix/dots stripped, title case)",
     "Medium", "UI", ""],
    ["UA_11", "User Activity - Modal", "Null/empty value rendering",
     "Change with null/empty before or after",
     "1. Observe Previous/New cells",
     "before=null, after=''",
     "Empty/null values render as '—'",
     "Medium", "UI", ""],
    ["UA_12", "User Activity - Modal", "Boolean value rendering",
     "Change with boolean value",
     "1. Observe boolean field (e.g. disabled)",
     "after=false",
     "Boolean renders as Yes/No",
     "Low", "UI", ""],
    ["UA_13", "User Activity - Modal", "REDACTED values preserved",
     "Password change present",
     "1. Observe password field row",
     "after=[REDACTED]",
     "Value shows as [REDACTED] exactly as returned; no plaintext",
     "High", "Security", ""],
    ["UA_14", "User Activity - Modal", "Activity with no changes",
     "Activity without context.changes",
     "1. Open such activity modal",
     "changes=[]",
     "Shows 'No field-level changes recorded for this activity.'",
     "Low", "UI", ""],
    ["UA_15", "User Activity - Modal", "Close modal",
     "Modal open",
     "1. Click Close / overlay",
     "-",
     "Modal closes and returns to table",
     "Medium", "Functional", ""],
    ["UA_16", "User Activity - Modal", "DELETE activity before values",
     "DELETE_USER activity",
     "1. Open a DELETE activity",
     "before=<old>, after=null",
     "Previous column shows old values, New column shows '—'",
     "Medium", "Functional", ""],
]

# ---------------------------------------------------------------------------
# 3) HISTORY CONNECTION (time range merge + refetch)
# ---------------------------------------------------------------------------
history_conn_rows = [
    ["HC_01", "History Connection", "Page loads history connections",
     "Logged in",
     "1. Navigate to History Connections page",
     "interval=1d",
     "Table loads with default interval 1 day",
     "High", "Functional", ""],
    ["HC_02", "History Connection", "Single merged Time range dropdown",
     "On page",
     "1. Observe filter controls",
     "-",
     "Only one 'Time range' dropdown exists (Export range merged into it), plus File type",
     "Medium", "UI", ""],
    ["HC_03", "History Connection", "Changing time range refetches table (core fix)",
     "Table loaded",
     "1. Change Time range to '7 days'",
     "interval=7d",
     "Table refetches with interval=7d (refreshTrigger); no stale data",
     "High", "Functional", ""],
    ["HC_04", "History Connection", "Export uses same time range",
     "Time range set to '7 days'",
     "1. Select CSV\n2. Click Export",
     "interval=7d, format=csv",
     "Export uses the same interval as the table",
     "High", "Functional", ""],
    ["HC_05", "History Connection", "Search by username/host",
     "Table loaded",
     "1. Type in search box",
     "search=<text>",
     "Table filters by username/host within selected interval",
     "Medium", "Functional", ""],
    ["HC_06", "History Connection", "Recording redirect uses resolve-core-url",
     "Row has recording logs",
     "1. Click Recording icon on a row",
     "recording_url from API",
     "Opens recording using recording_url from /resolve-core-url (not static config)",
     "High", "Functional", ""],
    ["HC_07", "History Connection", "No recording available",
     "Row without logs",
     "1. Observe Recording column",
     "-",
     "Shows 'N/A' and no button",
     "Low", "UI", ""],
]

# ---------------------------------------------------------------------------
# 4) CREATE USER (valid-until clearing)
# ---------------------------------------------------------------------------
create_user_rows = [
    ["CU_01", "Create User", "Create user with expiry date",
     "Admin on Create User modal",
     "1. Fill required fields\n2. Set Date Expired\n3. Submit",
     "date_expired=<date>",
     "User created; valid-until sent with formatted date",
     "High", "Functional", ""],
    ["CU_02", "Create User", "Create user without expiry",
     "On Create User modal",
     "1. Fill required fields, leave Date Expired empty\n2. Submit",
     "date_expired=''",
     "User created; valid-until sent as empty string",
     "High", "Functional", ""],
    ["CU_03", "Create User", "Edit user - clear expiry date (core fix)",
     "Editing a user that has an expiry date",
     "1. Open Edit User\n2. Clear the Date Expired field\n3. Submit",
     "date_expired='' ",
     "valid-until is sent as empty string so backend removes the expiry (previously omitted)",
     "High", "Functional", ""],
    ["CU_04", "Create User", "Edit user - change expiry date",
     "Editing user",
     "1. Change Date Expired to a new date\n2. Submit",
     "date_expired=<new>",
     "valid-until updated with new formatted date",
     "Medium", "Functional", ""],
    ["CU_05", "Create User", "Name validation start/end letter",
     "On modal",
     "1. Enter name starting with number\n2. Blur",
     "name='1abc'",
     "Validation error: must start with a letter",
     "Medium", "Negative", ""],
    ["CU_06", "Create User", "Username not editable on edit",
     "Editing user",
     "1. Observe Username field",
     "-",
     "Username disabled with note 'Username could not be editable!'",
     "Low", "UI", ""],
]

# ---------------------------------------------------------------------------
# 5) CREATE GROUP (exclude current group from member groups)
# ---------------------------------------------------------------------------
create_group_rows = [
    ["CG_01", "Create Group", "Member Groups list on create",
     "Create Group modal open",
     "1. Open Member Groups dropdown",
     "-",
     "All groups listed (no self-exclusion in create mode)",
     "Medium", "Functional", ""],
    ["CG_02", "Create Group", "Edit group excludes itself (core fix)",
     "Editing group 'Admins'",
     "1. Open Edit for 'Admins'\n2. Open Member Groups dropdown",
     "group=Admins",
     "'Admins' does NOT appear in Member Groups options (cannot be its own member)",
     "High", "Functional", ""],
    ["CG_03", "Create Group", "Case-insensitive self-exclusion",
     "Editing group with mixed case id",
     "1. Open Member Groups dropdown",
     "-",
     "Current group excluded regardless of letter case",
     "Medium", "Functional", ""],
    ["CG_04", "Create Group", "Other groups still selectable on edit",
     "Editing a group",
     "1. Open Member Groups dropdown",
     "-",
     "All other groups remain available for selection",
     "Medium", "Functional", ""],
    ["CG_05", "Create Group", "Existing member groups preserved",
     "Editing group with member groups",
     "1. Open modal",
     "-",
     "Previously selected member groups remain selected (excluding self)",
     "Medium", "Functional", ""],
]

# ---------------------------------------------------------------------------
# 6) LOGIN ATTEMPTS WEEKLY CHART
# ---------------------------------------------------------------------------
login_chart_rows = [
    ["LC_01", "Login Attempts Chart", "Chart renders successful & failed",
     "Dashboard has login data",
     "1. Open Audit Dashboard\n2. View Login Attempts chart",
     "series with successful/failed",
     "Two lines rendered: Successful (green), Failed (red)",
     "High", "Functional", ""],
    ["LC_02", "Login Attempts Chart", "Lines start from zero (core fix)",
     "Data present",
     "1. Inspect line baselines",
     "successful=13, failed=14",
     "Each line reflects its own count from 0 baseline (not stacked/summed)",
     "High", "Functional", ""],
    ["LC_03", "Login Attempts Chart", "No blue total line",
     "Data present",
     "1. Observe chart series",
     "-",
     "Total dashed line removed; only successful & failed lines shown",
     "Medium", "UI", ""],
    ["LC_04", "Login Attempts Chart", "Tooltip has no duplicate rows (core fix)",
     "Data present",
     "1. Hover a data point",
     "-",
     "Tooltip shows Successful and Failed once each (area layers excluded)",
     "High", "UI", ""],
    ["LC_05", "Login Attempts Chart", "Tooltip footer totals",
     "Data present",
     "1. Hover a point",
     "-",
     "Footer shows Total and Success rate %",
     "Medium", "Functional", ""],
    ["LC_06", "Login Attempts Chart", "Summary pills",
     "Data present",
     "1. Observe pills above chart",
     "-",
     "Shows Successful, Failed, Success rate totals",
     "Medium", "UI", ""],
    ["LC_07", "Login Attempts Chart", "Peak day badge",
     "Data present",
     "1. Observe header badge",
     "-",
     "Amber 'Peak: <day>' badge shows highest total day",
     "Low", "UI", ""],
    ["LC_08", "Login Attempts Chart", "Empty state",
     "No login data",
     "1. Load with empty series",
     "series=[]",
     "Shows 'No login attempt data available.'",
     "Low", "UI", ""],
]

# ---------------------------------------------------------------------------
# 7) RESOLVE CORE URL (shared helper usage)
# ---------------------------------------------------------------------------
resolve_core_rows = [
    ["RC_01", "Resolve Core URL", "Helper calls resolve-core-url API",
     "Logged in",
     "1. Trigger any connection redirect",
     "GET /v1/tbpam/resolve-core-url",
     "API returns coreUrl, recording_url, coreId, coreBaseUrl",
     "High", "Functional", ""],
    ["RC_02", "Resolve Core URL", "Response cached across calls",
     "First call succeeded",
     "1. Trigger multiple redirects",
     "-",
     "API result cached; not re-fetched on every redirect",
     "Medium", "Performance", ""],
    ["RC_03", "Active Connection", "Redirect uses coreUrl (core fix)",
     "Active connection present",
     "1. Click connect (ArrowUpRight) on a row",
     "coreUrl?key=<liveKey>",
     "Popup opens using coreUrl from API instead of config.BASE_URL",
     "High", "Functional", ""],
    ["RC_04", "History Connection", "Recording uses recording_url (core fix)",
     "Row with recording",
     "1. Click Recording icon",
     "recording_url + id/logId?token",
     "Recording opens using recording_url from API instead of config.BASE_VIDEO_URL",
     "High", "Functional", ""],
    ["RC_05", "WorkBench Assets", "Redirect uses coreUrl (core fix)",
     "Asset present, access allowed",
     "1. Click connect on a workbench asset",
     "coreUrl + encodedId?token",
     "Opens using coreUrl from API instead of config.BASE_URL",
     "High", "Functional", ""],
    ["RC_06", "Resolve Core URL", "API failure handling",
     "resolve-core-url errors",
     "1. Trigger redirect while API fails",
     "-",
     "Error handled gracefully (toast/error), cache not poisoned, retry possible",
     "High", "Negative", ""],
]


def main():
    make_file("Command_Audit_Test_Cases.xlsx", [
        ("Command Audit", "Command Audit Logs & Command Monitoring - Test Cases", command_audit_rows),
    ])
    make_file("User_Activity_Test_Cases.xlsx", [
        ("User Activity", "User Activity (Table + Detail Modal) - Test Cases", user_activity_rows),
    ])
    make_file("History_Connection_Test_Cases.xlsx", [
        ("History Connection", "History Connection (Time Range + Recording) - Test Cases", history_conn_rows),
    ])
    make_file("Create_User_Test_Cases.xlsx", [
        ("Create User", "Create/Edit User (valid-until clearing) - Test Cases", create_user_rows),
    ])
    make_file("Create_Group_Test_Cases.xlsx", [
        ("Create Group", "Create/Edit Group (Member Groups self-exclusion) - Test Cases", create_group_rows),
    ])
    make_file("Login_Attempts_Chart_Test_Cases.xlsx", [
        ("Login Attempts Chart", "Login Attempts Weekly Chart - Test Cases", login_chart_rows),
    ])
    make_file("Resolve_Core_URL_Test_Cases.xlsx", [
        ("Resolve Core URL", "Resolve Core URL (Active/History/WorkBench redirects) - Test Cases", resolve_core_rows),
    ])


if __name__ == "__main__":
    main()
