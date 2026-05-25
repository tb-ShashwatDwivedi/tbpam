import * as XLSX from 'xlsx';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '../../PAM_Asset_Request_Feature_Test_Cases.xlsx');

const columns = [
  'Test ID',
  'Module',
  'Feature',
  'Test Case Title',
  'Type',
  'Priority',
  'Preconditions',
  'Test Steps',
  'Test Data',
  'Expected Result',
  'API / Route',
];

const backendRows = [
  ['BE-001', 'Backend', 'Workbench Assets API', 'List connections from guacamole_connection', 'API', 'High', 'Valid access_token; DB has connections', '1. GET /v1/tbpam/workbench/assets?page=0&limit=10\n2. Verify response', 'page=0, limit=10', '200; data.childConnections[] with identifier=connection_id, name=connection_name, protocol, assetId, assetName', 'GET /v1/tbpam/workbench/assets'],
  ['BE-002', 'Backend', 'Workbench Assets API', 'Search connections by name or protocol', 'API', 'Medium', 'Multiple connections in DB', '1. GET with search=ssh', 'search=ssh', '200; filtered childConnections matching search', 'GET /v1/tbpam/workbench/assets?search='],
  ['BE-003', 'Backend', 'Workbench Assets API', 'Pagination on workbench assets', 'API', 'Medium', '>10 connections', '1. GET page=0 limit=5\n2. GET page=1 limit=5', 'limit=5', 'pagination.totalRecords correct; pages differ', 'GET /v1/tbpam/workbench/assets'],
  ['BE-004', 'Backend', 'Workbench Assets API', 'Asset-requests assets alias returns same shape', 'API', 'Low', 'Same as BE-001', '1. GET /v1/tbpam/asset-requests/assets', '', 'Same mapping as workbench/assets (childConnections + pagination)', 'GET /v1/tbpam/asset-requests/assets'],
  ['BE-005', 'Backend', 'Asset Request', 'Create asset access request', 'API', 'High', 'Authenticated user; valid asset_id in guacamole_connection', '1. POST /v1/tbpam/asset-requests with body', 'asset_id, asset_name, description, start_date (today+), end_date, priority, status=pending, type=Asset', '201/200; success true; row in asset_requests', 'POST /v1/tbpam/asset-requests'],
  ['BE-006', 'Backend', 'Asset Request', 'Reject create with start_date before today', 'API', 'High', 'Authenticated user', '1. POST with start_date yesterday', 'past start_date', '400; message indicates invalid dates', 'POST /v1/tbpam/asset-requests'],
  ['BE-007', 'Backend', 'Asset Request', 'Reject create with end_date <= start_date', 'API', 'High', 'Authenticated user', '1. POST end_date same as start', '', '400; end_date must be after start_date', 'POST /v1/tbpam/asset-requests'],
  ['BE-008', 'Backend', 'Asset Request', 'List my requests for current user', 'API', 'High', 'User has requests', '1. GET /asset-requests/mine?username={user}', 'username from token', '200; data[] only for that user', 'GET /v1/tbpam/asset-requests/mine'],
  ['BE-009', 'Backend', 'Asset Request', 'Admin list all requests', 'API', 'High', 'User with ADMINISTER permission', '1. GET /asset-requests', '', '200; all requests per service rules', 'GET /v1/tbpam/asset-requests'],
  ['BE-010', 'Backend', 'Asset Request', 'Get request stats', 'API', 'Medium', 'Mixed status requests exist', '1. GET /asset-requests/stats', '', '200; counts by status', 'GET /v1/tbpam/asset-requests/stats'],
  ['BE-011', 'Backend', 'Asset Request', 'Get single request by id', 'API', 'Medium', 'Request id exists', '1. GET /asset-requests/:id', 'valid id', '200; request object', 'GET /v1/tbpam/asset-requests/:id'],
  ['BE-012', 'Backend', 'Asset Request', 'Owner update pending request', 'API', 'High', 'Own request status=pending', '1. PUT /asset-requests/:id with new dates/description', '', '200; updated row', 'PUT /v1/tbpam/asset-requests/:id'],
  ['BE-013', 'Backend', 'Asset Request', 'Owner delete pending/rejected/hold request', 'API', 'High', 'Own request in deletable status', '1. DELETE /asset-requests/:id', '', '200; record removed', 'DELETE /v1/tbpam/asset-requests/:id'],
  ['BE-014', 'Backend', 'Asset Request', 'Cannot delete approved request', 'API', 'Medium', 'Own request status=approved', '1. DELETE', '', '403/400; not allowed', 'DELETE /v1/tbpam/asset-requests/:id'],
  ['BE-015', 'Backend', 'Asset Request', 'Admin approve grants Guacamole permission', 'API', 'Critical', 'Admin token; pending request; user in Guacamole', '1. PATCH status approved', 'newStatus=approved', '200; permission granted using username; workflow log', 'PATCH /v1/tbpam/asset-requests/:id/status'],
  ['BE-016', 'Backend', 'Asset Request', 'Admin reject request', 'API', 'High', 'Pending request', '1. PATCH status rejected', '', '200; status=rejected; workflow log', 'PATCH /v1/tbpam/asset-requests/:id/status'],
  ['BE-017', 'Backend', 'Asset Request', 'Admin hold request', 'API', 'Medium', 'Pending request', '1. PATCH status hold', '', '200; status=hold', 'PATCH /v1/tbpam/asset-requests/:id/status'],
  ['BE-018', 'Backend', 'Asset Request', 'Access check - Guacamole permission', 'API', 'High', 'User has connection permission', '1. GET access/check?asset_id={id}', '', '200; allowed=true; source=guacamole', 'GET /v1/tbpam/asset-requests/access/check'],
  ['BE-019', 'Backend', 'Asset Request', 'Access check - approved request in range', 'API', 'High', 'Approved request active today', '1. GET access/check', '', 'allowed=true; source=asset_request', 'GET /v1/tbpam/asset-requests/access/check'],
  ['BE-020', 'Backend', 'Asset Request', 'Access check - denied without access', 'API', 'High', 'No permission; no approved request', '1. GET access/check', '', 'allowed=false', 'GET /v1/tbpam/asset-requests/access/check'],
  ['BE-021', 'Backend', 'Asset Request', 'Access check - ADMINISTER bypass', 'API', 'Medium', 'User with ADMINISTER', '1. GET access/check', '', 'allowed=true; source=system_admin', 'GET /v1/tbpam/asset-requests/access/check'],
  ['BE-022', 'Backend', 'Workflow Logs', 'List workflow logs with pagination', 'API', 'Medium', 'Logs from status changes', '1. GET /asset-requests/logs', 'page, limit, search', '200; logs + pagination', 'GET /v1/tbpam/asset-requests/logs'],
  ['BE-023', 'Backend', 'Workflow Logs', 'Filter logs by request_id', 'API', 'Low', 'Logs for request', '1. GET with request_id', '', 'Filtered logs only', 'GET /v1/tbpam/asset-requests/logs'],
  ['BE-024', 'Backend', 'Legacy Tree', 'Tree endpoint still available', 'API', 'Low', 'Valid Guacamole token', '1. GET /v1/tbpam/tree', '', '200 from Guacamole proxy if configured', 'GET /v1/tbpam/tree'],
];

const frontendRows = [
  ['FE-001', 'Frontend', 'API Constants', 'WORKBENCH points to DB assets endpoint', 'Integration', 'High', 'pam_backend_api.js loaded', '1. Inspect PAM_BACKEND_API.WORKBENCH', '', 'Value is /v1/tbpam/workbench/assets not /tree', 'WORKBENCH constant'],
  ['FE-002', 'Frontend', 'Request Access', 'Page loads asset table from workbench API', 'UI', 'High', 'Non-admin user logged in', '1. Navigate to /pam/request-access\n2. Observe network', '', 'GET workbench/assets; table shows connections', '/pam/request-access'],
  ['FE-003', 'Frontend', 'Request Access', 'Stat cards reflect mine requests + all assets', 'UI', 'Medium', 'User with some pending requests', '1. Open Request Access\n2. Check stat cards', '', 'Total/available/pending/approved counts correct', 'Request Access'],
  ['FE-004', 'Frontend', 'Request Access', 'Filter by status', 'UI', 'Medium', 'Mixed request states', '1. Click stat card filters', '', 'Filtered rows match status', 'Request Access'],
  ['FE-005', 'Frontend', 'Request Access', 'Submit new access request', 'UI', 'Critical', 'Non-admin; asset without active request', '1. Request Access on row\n2. Submit form', 'start=today, end=future', 'Success toast; status Pending', 'RequestAccessModal'],
  ['FE-006', 'Frontend', 'Request Access', 'Cannot select past dates in modal', 'UI', 'High', 'Open request modal', '1. Try select yesterday', '', 'Past dates disabled; validation on submit', 'RequestAccessModal'],
  ['FE-007', 'Frontend', 'Request Access', 'Request button disabled when pending/approved', 'UI', 'Medium', 'Asset with pending/approved request', '1. View row action', '', 'Disabled except rejected', 'RequestAccessHeaderCells'],
  ['FE-008', 'Frontend', 'My Asset Requests', 'List own requests', 'UI', 'High', 'User with requests', '1. Go to /pam/asset-requests/my-requests', '', 'Table from asset-requests/mine', '/pam/asset-requests/my-requests'],
  ['FE-009', 'Frontend', 'My Asset Requests', 'Edit pending request', 'UI', 'High', 'Own pending request', '1. Edit; save new dates', 'dates >= today', 'Success toast; list refreshes', 'EditAssetRequestModal'],
  ['FE-010', 'Frontend', 'My Asset Requests', 'Delete pending/rejected request', 'UI', 'High', 'Deletable request', '1. Delete; confirm', '', 'Removed; success toast', 'MyAssetRequests'],
  ['FE-011', 'Frontend', 'My Asset Requests', 'Edit clamps past dates to today', 'UI', 'Medium', 'Request with old dates in DB', '1. Open edit modal', '', 'Dates shown as today or later', 'EditAssetRequestModal'],
  ['FE-012', 'Frontend', 'All Asset Requests', 'Admin approve request', 'UI', 'Critical', 'Admin user', '1. All Asset Requests\n2. Approve', '', 'Status Approved; PATCH success', '/pam/asset-requests/all'],
  ['FE-013', 'Frontend', 'All Asset Requests', 'Admin review modal', 'UI', 'Medium', 'Request exists', '1. Open review', '', 'Details and status change', 'AssetRequestReviewModal'],
  ['FE-014', 'Frontend', 'Workflow Policies', 'Workflow logs table loads', 'UI', 'Medium', 'Admin user', '1. Workflow Policies page', '', 'Logs from asset-requests/logs', '/pam/workbench/workflow-policies'],
  ['FE-015', 'Frontend', 'Workflow Policies', 'View log detail modal', 'UI', 'Low', 'Log row exists', '1. Click view', '', 'WorkflowLogDetailModal opens', 'WorkflowLogDetailModal'],
  ['FE-016', 'Frontend', 'Workbench Assets', 'Uses workbench API not tree', 'UI', 'High', 'Non-admin user', '1. Asset Connections\n2. Check network', '', 'GET /workbench/assets', 'WorkBenchAssets'],
  ['FE-017', 'Frontend', 'Workbench Assets', 'Connect blocked without access', 'UI', 'Critical', 'No permission/request', '1. Click connect', '', 'Toast to request access first', 'WorkBenchAssetsHeaderCells'],
  ['FE-018', 'Frontend', 'Workbench Assets', 'Connect allowed with approval', 'UI', 'Critical', 'Approved request in range', '1. Click connect', '', 'access/check allowed; redirect', 'WorkBenchAssetsHeaderCells'],
  ['FE-019', 'Frontend', 'Navigation', 'Non-admin sees request pages in sidebar', 'UI', 'High', 'User role tbpamuser or User mapped', '1. Login\n2. Check sidebar', '', 'Request Access + My Asset Requests visible', 'workbenchNavigation'],
  ['FE-020', 'Frontend', 'Navigation', 'Admin does not see end-user request pages', 'UI', 'High', 'ADMINISTER permission', '1. Login as admin', '', 'All Asset Requests under Discovery only', 'PermissionProtectedRoute'],
  ['FE-021', 'Frontend', 'Navigation', 'Admin URL blocked for request-access', 'UI', 'Medium', 'Admin session', '1. Open /pam/request-access', '', 'Redirect away', 'workbenchRequestOnly'],
  ['FE-022', 'Frontend', 'Navigation', 'Auditor sees workbench + audit nav', 'UI', 'Medium', 'AUDIT only', '1. Login as auditor', '', 'Audit + workbench items', 'filterNavigationByPermissions'],
  ['FE-023', 'Frontend', 'Asset Permissions', 'API error message in toast on save', 'UI', 'High', 'Remove own ADMINISTER perm', '1. Save permissions', '', 'Shows Guacamole message not generic fail', 'AssetsPermission'],
  ['FE-024', 'Frontend', 'Asset Permissions', 'Fallback toast when no API message', 'UI', 'Low', 'Network error without body', '1. Save offline', '', 'Failed to save permissions', 'parseErrorMessage'],
  ['FE-025', 'Frontend', 'Asset Policies / Scripts', 'Asset dropdown uses workbench API', 'UI', 'Medium', 'Create script or ACL', '1. Load assets', '', 'GET workbench/assets', 'WORKBENCH'],
  ['FE-026', 'Frontend', 'Error Handler', 'Nested 501 message parsed', 'Unit', 'Medium', 'Mock nested message object', '1. parseErrorMessage(err)', '501 nested JSON', 'Returns inner message string', 'errorHandler.js'],
  ['FE-027', 'Frontend', 'Request Access', 'Refresh reloads data', 'UI', 'Low', 'On Request Access', '1. Click Refresh', '', 'Stats and table refetch', 'RequestAccess'],
  ['FE-028', 'Frontend', 'Role mapping', 'IAM User maps for sidebar', 'UI', 'Medium', 'iam_roles=["User"]', '1. Login', '', 'Workbench nav visible', 'normalizePamRoles'],
];

const summaryRows = [
  ['Document', 'PAM Asset Request & Workbench Assets — Test Cases'],
  ['Version', '1.0'],
  ['Date', new Date().toISOString().slice(0, 10)],
  ['Scope', 'Backend (tbpam-backend) + Frontend (cybersio-microfrontend/tb-pam-ui)'],
  ['Total Backend Cases', String(backendRows.length)],
  ['Total Frontend Cases', String(frontendRows.length)],
  ['Notes', 'Use valid access_token. Test users: admin (ADMINISTER), standard user, auditor (AUDIT).'],
];

function sheetFromRows(rows, sheetName) {
  const aoa = [columns, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((c, i) => ({
    wch: Math.min(55, Math.max(c.length + 2, ...rows.map((r) => String(r[i] ?? '').split('\n')[0].length + 2))),
  }));
  return { ws, name: sheetName };
}

const wb = XLSX.utils.book_new();
const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
summaryWs['!cols'] = [{ wch: 22 }, { wch: 75 }];
XLSX.utils.book_append_sheet(wb, summaryWs, 'Overview');
XLSX.utils.book_append_sheet(wb, sheetFromRows(backendRows).ws, 'Backend Test Cases');
XLSX.utils.book_append_sheet(wb, sheetFromRows(frontendRows).ws, 'Frontend Test Cases');
XLSX.writeFile(wb, outPath);
console.log('Written:', outPath);
