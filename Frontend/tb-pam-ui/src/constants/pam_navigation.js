import {
  User,
  Users,
  Box,
  Lock,
  KeyRound,
  Wrench,
  Gauge,
  FileLock,
  ShieldX,
  File,
  Settings,
  Cable,
  Clock,
  Command,
  Bug,
  Link,
  DiscIcon,
  Accessibility,
  Shield,
  ExternalLink,
  Mail,
  BoxIcon,
  BoxSelect,
  HistoryIcon,
  Route,
  ActivityIcon,
  Terminal,
  Settings2,
  ClipboardList,
  KeySquare,
  ListChecks,
  GitPullRequestIcon,
  LogsIcon,
  GitPullRequestArrowIcon,
  UserCheck2,
  CommandIcon,
  ShieldAlert,
  LayoutDashboard,
  ScanLine,
  FileText,
  DoorOpen,
  Monitor,
} from "lucide-react";

import { Navigate } from "react-router-dom";
import { lazy } from "react";
import { ROLE, DEFAULT_REDIRECT, ADMIN_ROLES, AUDIT_ROLES, USER_ROLES, WORKBENCH_REQUEST_ROLES, SYSTEM_PERMISSIONS, PERMISSION_TYPES, normalizePamRoles } from './constants.js';

const isWorkbenchRequestRoleGuard = (allowedRoles) =>
  Array.isArray(allowedRoles)
  && allowedRoles.length === WORKBENCH_REQUEST_ROLES.length
  && WORKBENCH_REQUEST_ROLES.every((r) => allowedRoles.includes(r));


const Dashboard = lazy(() => import('../components/Dashboard'));
const User_List = lazy(() => import('../components/Users/Users'));
const Groups = lazy(() => import('../components/Groups/Groups'));
const Assets = lazy(() => import('../components/Assets/Assets'));
const AccountsAccordion = lazy(() => import('../components/Accounts/AccountsAccordion'));
const AssetsPermission = lazy(() => import('../components/AssetPolicies/AssetsPermission'));
const AclPolicyEdit = lazy(() => import('../components/Access/AclPolicyEdit.jsx'))
const AclPolicyView = lazy(() => import('../components/Access/AclPolicyView.jsx'))
const CommandACL = lazy(() => import('../components/AssetPolicies/Command'))
const SessionList = lazy(() => import('../components/Audits/SessionAudit/SessionList'));
const AuditCommand = lazy(() => import('../components/Audits/SessionAudit/AuditCommand'));
const FileTransfer = lazy(() => import('../components/Audits/SessionAudit/FileTransfer'));
const LoginLogs = lazy(() => import('../components/Audits/LogsAudit/LoginLogs'));
const OperationLogs = lazy(() => import('../components/Audits/LogsAudit/OperationLogs'));
const PasswordUpdateLogs = lazy(() => import('../components/Audits/LogsAudit/PasswordUpdateLogs'));
const WorkbenchAssets = lazy(() => import('../components/WorkBench/WorkBenchAssets'));
const WorkflowPolicies = lazy(() => import('../components/WorkBench/WorkflowPolicies'));

const AllSecrets = lazy(() => import('../components/SecretsVault/AllSecrets.jsx'));
const Reports = lazy(() => import('../components/Reports/Reports'));
const ActiveConnections = lazy(() => import('../components/Audits/ActiveConnection/ActiveConnection'));
const HistoryConnections = lazy(() => import('../components/Audits/HistoryConnection/HistoryConnection'));
const SecretEngine = lazy(() => import('../components/SecretsVault/SecretEngine'))
const AuthenticationMethods = lazy(() => import('../components/Access/AuthenticationMethods'))
const AclPolicies = lazy(() => import('../components/Access/AclPolicies'))
const AuditLogs = lazy(() => import('../components/AuditLogs/AuditLogs.jsx'))
const Syslog = lazy(() => import('../components/Syslog/Syslog'))
const SettingsPage = lazy(() => import('../components/Settings/Settings'))
const CommandMonitoring = lazy(() => import('../components/CommandMonitoring/CommandMonitoring.jsx'))
const IpMonitoring = lazy(() => import('../components/IpMonitoring/IpMonitoring.jsx'))
const Email = lazy(() => import('../components/Syslog/Email/Email'))
const SftpFileTransferAuditLogs = lazy(() => import('../components/Syslog/SftpFileTransferAuditLogs/SftpFileTransferAuditLogs.jsx'))
const Discover = lazy(() => import('../components/DiscoverAccounts/Discover.jsx'));
const DiscoverAccounts = lazy(() => import('../components/DiscoverAccounts/AccountDiscovery.jsx'))
const Domain = lazy(() => import('../components/Syslog/Domain.jsx'))
const UserActivity = lazy(() => import('../components/PrevUserActivity/UserActivity.jsx'))
const ScriptManager = lazy(() => import('../components/ScriptManager/ScriptManager.jsx'))
// const PasswordPolicies = lazy(() => import('../components/PasswordPolicies/PasswordPolicies.jsx'))
const RequestAccess = lazy(() => import('../components/RequestAccess/RequestAccess.jsx'))
const MyAssetRequests = lazy(() => import('../components/RequestAccess/MyAssetRequests.jsx'))
const AllAssetRequests = lazy(() => import('../components/RequestAccess/AllAssetRequests.jsx'))
const CommandRequest = lazy(() => import('../components/AssetPolicies/CommandRequest/CommandRequest.jsx'));
const CommandAssetRequest = lazy(() => import('../components/AssetPolicies/CommandRequest/CommandAssetRequest.jsx'));
const CommandRequestLogs = lazy(() => import('../components/AssetPolicies/CommandRequest/CommandRequestLogs.jsx'));
const AnomalyConfiguration = lazy(() => import('../components/Anomalies/Configuration/AnomalyConfiguration.jsx'));
const AnomalyTriage = lazy(() => import('../components/Anomalies/Triage/AnomalyTriage.jsx'));
const AnomalyDetail = lazy(() => import('../components/Anomalies/Triage/AnomalyDetail.jsx'));
const ActiveSessions = lazy(() => import('../components/Anomalies/ActiveSessions/ActiveSessions.jsx'));
const PrivilegedUsers = lazy(() => import('../components/Anomalies/PrivilegedUsers/PrivilegedUsers.jsx'));
const SecurityDashboardOverview = lazy(() => import('../components/Anomalies/Overview/SecurityDashboardOverview.jsx'));
const ScannerIntegration = lazy(() => import('../components/ScannerIntegration/ScannerIntegration.jsx'));
const FileReviewQueue = lazy(() => import('../components/ScannerIntegration/FileReviewQueue.jsx'));
const FileActivityLog = lazy(() => import('../components/ScannerIntegration/FileActivityLog.jsx'));
const DirectAccessEvents = lazy(() => import('../components/DirectAccess/DirectAccessEvents.jsx'));
const DirectAccessWindowsActivity = lazy(() => import('../components/DirectAccess/DirectAccessWindowsActivity.jsx'));
const defaultRedirect = (userRole) => {
  console.log("userrole?", userRole);
  console.log("userrole?", userRole);
  if (userRole === ROLE.SUPER_ADMIN) {
    return DEFAULT_REDIRECT[ROLE.SUPER_ADMIN];
  } else if (userRole === ROLE.USER) {
    return DEFAULT_REDIRECT[ROLE.USER];
  } else if (userRole === ROLE.AUDITOR) {
    return DEFAULT_REDIRECT[ROLE.AUDITOR];
  }
}

export const ProtectedRoute = ({ element, roles, userRole }) => {
  if (!userRole.some(role => roles.includes(role))) {
    return <Navigate to={defaultRedirect(userRole)} replace />;
  }
  return element;
}

/**
 * RBAC (systemPermissions from API):
 * - ADMINISTER: full app (all routes / nav)
 * - AUDIT (no ADMINISTER): audit sections + Asset Connections only
 * - Neither: Asset Connections only
 */
const getUserPamRoles = () => {
  try {
    const raw = localStorage.getItem('user_info');
    if (!raw) return [];
    const info = JSON.parse(raw);
    const roles = info?.iam_roles?.length ? info.iam_roles : info?.roles;
    return normalizePamRoles(Array.isArray(roles) ? roles : []);
  } catch {
    return [];
  }
};

export const PermissionProtectedRoute = ({ element, permissionType, roles: allowedRoles, workbenchRequestOnly }) => {
  const systemPermissions = (() => {
    try {
      const stored = sessionStorage.getItem('userSystemPermissions');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  })();

  const hasAudit = systemPermissions.includes(SYSTEM_PERMISSIONS.AUDIT);
  const hasAdminister = systemPermissions.includes(SYSTEM_PERMISSIONS.ADMINISTER);
  const redirectPath = getDefaultRedirectByPermissions(systemPermissions);
  const userPamRoles = getUserPamRoles();

  if (permissionType === PERMISSION_TYPES.WORKBENCH) {
    if (workbenchRequestOnly || isWorkbenchRequestRoleGuard(allowedRoles)) {
      if (hasAdminister) {
        return <Navigate to={redirectPath} replace />;
      }
      return element;
    }
    if (allowedRoles?.length && !userPamRoles.some((r) => allowedRoles.includes(r))) {
      return <Navigate to={redirectPath} replace />;
    }
    return element;
  }

  if (permissionType === PERMISSION_TYPES.AUDIT && (hasAdminister || hasAudit)) {
    return element;
  }

  if (permissionType === PERMISSION_TYPES.ADMINISTER && hasAdminister) {
    return element;
  }

  return <Navigate to={redirectPath} replace />;
}

export const pamNavigation = [
  {
    id: 1,
    name: "Dashboard",
    href: "/pam",
    icon: Gauge,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
  },
  {
    id: 2,
    name: "User Management",
    keyparameter: "User Management",
    icon: Users,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Users", href: "/pam/users", icon: User, roles: ADMIN_ROLES },
      { id: 2, name: "User Groups", href: "/pam/groups", icon: Users, roles: ADMIN_ROLES },
    ],
  },
  {
    id: 3,
    name: "Discovery",
    keyparameter: "Discovery",
    icon: DiscIcon,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Assets", href: "/pam/assets", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Asset Permissions", href: "/pam/assets-permissions", icon: Lock, roles: ADMIN_ROLES },
      { id: 3, name: "Asset Settings", href: "/pam/asset-settings", icon: Settings, roles: ADMIN_ROLES },
      { id: 4, name: "Assets Connections", href: "/pam/workbench/assets", icon: Link, roles: ADMIN_ROLES },
      { id: 5, name: "Workflow Policies", href: "/pam/workbench/workflow-policies", icon: File, roles: ADMIN_ROLES },
      { id: 10, name: "All Asset Requests", href: "/pam/asset-requests/all", icon: ClipboardList, roles: ADMIN_ROLES },
      {
        id: 6, name: "Accounts", href: "/pam/discover/accounts", icon: BoxIcon,
        roles: ADMIN_ROLES,
      },
    ],
  },
  {
    id: 4,
    name: "Vault Credentials",
    keyparameter: "Vault Credentials",
    icon: KeyRound,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "dashboard", href: "/pam/vault/dashboard", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Secret Engines", href: "/pam/vault/secret-engine", icon: Lock, roles: ADMIN_ROLES },
    ],
  },
  {
    id: 5,
    name: "Access Control",
    keyparameter: "Access Control",
    icon: Shield,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Access", href: "/pam/access", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Acl Policies", href: "/pam/acl-policies", icon: File, roles: ADMIN_ROLES },
      { id: 3, name: "command acl", href: "/pam/command-acl", icon: Command, roles: ADMIN_ROLES },
      { id: 4, name: "Command Request Logs", href: "/pam/command-request-logs", icon: LogsIcon, roles: ADMIN_ROLES },
    ],


  },
  {
    id: 6,
    name: "Session",
    keyparameter: "Session",
    icon: Clock,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.AUDIT,
    childList: [
      { id: 1, name: "Active Connection", href: "/pam/audit/active-connection", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "History Connection", href: "/pam/audit/history-connection", icon: HistoryIcon, roles: ADMIN_ROLES },
    ]
  },
  {
    id: 7,
    name: "Threat Analysis",
    keyparameter: "Threat Analysis",
    icon: Bug,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Ip Reputation", href: "/pam/ip-reputation", icon: FileLock, roles: ADMIN_ROLES },
    ]
  },
  {
    id: 8,
    name: "Audit Logs",
    keyparameter: "Audit Logs",
    icon: KeyRound,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.AUDIT,
    childList: [
      { id: 1, name: "Audit Logs", href: "/pam/audit/logs", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Command Monitoring", href: "/pam/command-monitoring", icon: FileLock, roles: ADMIN_ROLES },
      { id: 3, name: "File Transfer", href: "/pam/sftp-file-transfer-audit-logs", icon: ExternalLink, roles: ADMIN_ROLES },
      { id: 4, name: "User Activity", href: "/pam/activity/logs", icon: ActivityIcon, roles: AUDIT_ROLES },
    ]
  },
  {
    id: 10,
    name: "Script Manager",
    href: "/pam/script-manager",
    icon: Terminal,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
  },
  {
    id: 11,
    name: "Reports",
    href: "/pam/reports",
    icon: File,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
  },
  {
    id: 13,
    name: "Scanner",
    keyparameter: "Scanner",
    icon: ScanLine,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Scanners Integration", href: "/pam/scanner/scanners", icon: ScanLine, roles: ADMIN_ROLES },
      { id: 2, name: "File Review", href: "/pam/scanner/file-review", icon: ClipboardList, roles: ADMIN_ROLES },
      { id: 3, name: "File Activity Log", href: "/pam/scanner/file-activity", icon: FileText, roles: ADMIN_ROLES },
    ],
  },
  {
    id: 14,
    name: "Direct Access",
    keyparameter: "DirectAccess",
    icon: DoorOpen,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Linux activity", href: "/pam/direct-access/linux", icon: Terminal, roles: ADMIN_ROLES },
      { id: 2, name: "Windows activity", href: "/pam/direct-access/windows", icon: Monitor, roles: ADMIN_ROLES },
    ],
  },
  {
    id: 9,
    name: "Integration",
    href: "/pam/integration",
    icon: Cable,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Syslog Configuration", href: "/pam/syslog", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Email", href: "/pam/email", icon: Mail, roles: ADMIN_ROLES },
      { id: 3, name: "Domain", href: "/pam/domain", icon: Route, roles: ADMIN_ROLES },
      // { id: 4, name: "Scanner Integration", href: "/pam/scanner-integration", icon: ScanLine, roles: ADMIN_ROLES },
    ]
  },
  {
    id: 12,
    name: "Anomalies",
    keyparameter: "Anomalies",
    icon: ShieldAlert,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Overview", href: "/pam/anomalies/overview", icon: LayoutDashboard, roles: ADMIN_ROLES },
      { id: 2, name: "Anomaly Detection", href: "/pam/anomalies/triage", icon: ListChecks, roles: ADMIN_ROLES },
      { id: 3, name: "Active Sessions", href: "/pam/anomalies/sessions", icon: ActivityIcon, roles: ADMIN_ROLES },
      { id: 4, name: "Privileged Users", href: "/pam/anomalies/privileged-users", icon: UserCheck2, roles: ADMIN_ROLES },
      { id: 5, name: "Configuration", href: "/pam/anomalies/configuration", icon: ShieldAlert, roles: ADMIN_ROLES },
    ],
  },
  // {
  //   id: 10,
  //   name: "Password Policies",
  //   href: "/pam/password",
  //   id: 10,
  //   name: "Password Policies",
  //   href: "/pam/password",
  //   icon: Settings2,
  //   roles: ADMIN_ROLES,
  //   permissionType: PERMISSION_TYPES.ADMINISTER,
  //   roles: ADMIN_ROLES,
  //   permissionType: PERMISSION_TYPES.ADMINISTER,
  // }
];

export const workbenchNavigation = [
  {
    id: 10,
    name: "Asset Connections",
    href: "/pam/workbench/assets",
    icon: Link,
    permissionType: PERMISSION_TYPES.WORKBENCH,
  },
  {
    id: 11,
    name: "Request Access",
    href: "/pam/request-access",
    icon: KeySquare,
    permissionType: PERMISSION_TYPES.WORKBENCH,
  },
  {
    id: 12,
    name: "My Asset Requests",
    href: "/pam/asset-requests/my-requests",
    icon: ListChecks,
    permissionType: PERMISSION_TYPES.WORKBENCH,
  },
  {
    id: 13,
    name: "Command Request",
    href: "/pam/command-request",
    icon: GitPullRequestArrowIcon,
    permissionType: PERMISSION_TYPES.WORKBENCH,
  },
  {
    id: 14,
    name: "Command Asset Requests",
    href: "/pam/command-asset-requests",
    icon: GitPullRequestIcon,
    permissionType: PERMISSION_TYPES.WORKBENCH,
  },
];

export const pamNavigationRoutes = [
  { path: "/pam", element: <Dashboard />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/users", element: <User_List />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/groups", element: <Groups />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/assets", element: <Assets />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/accounts", element: <AccountsAccordion />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/assets-permissions", element: <AssetsPermission />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/command-acl", element: <CommandACL />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/session-list", element: <SessionList />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/audit-command", element: <AuditCommand />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/file-transfer", element: <FileTransfer />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/login-logs", element: <LoginLogs />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/operation-logs", element: <OperationLogs />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/password-update-logs", element: <PasswordUpdateLogs />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/workbench/assets", element: <WorkbenchAssets />, permissionType: PERMISSION_TYPES.WORKBENCH },
  { path: "/pam/workbench/workflow-policies", element: <WorkflowPolicies />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/request-access", element: <RequestAccess />, roles: WORKBENCH_REQUEST_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH, workbenchRequestOnly: true },
  { path: "/pam/asset-requests/my-requests", element: <MyAssetRequests />, roles: WORKBENCH_REQUEST_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH, workbenchRequestOnly: true },
  { path: "/pam/asset-requests/all", element: <AllAssetRequests />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/vault/dashboard", element: <AllSecrets />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/reports", element: <Reports />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/audit/active-connection", element: <ActiveConnections />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/audit/history-connection", element: <HistoryConnections />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/unauthorized", element: <div>Unauthorized</div>, roles: USER_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH },
  { path: "/pam/vault/secret-engine", element: <SecretEngine />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/access", element: <AuthenticationMethods />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/acl-policies", element: <AclPolicies />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/syslog", element: <Syslog />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/view/acl-policies/:policyName", element: < AclPolicyView />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/acl-policies/:policyName/edit", element: < AclPolicyEdit />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/audit/logs", element: <AuditLogs />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/command-monitoring", element: <CommandMonitoring />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/asset-settings", element: <SettingsPage />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/ip-reputation", element: <IpMonitoring />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/email", element: <Email />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/sftp-file-transfer-audit-logs", element: <SftpFileTransferAuditLogs />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/discover/accounts", element: <Discover />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/discovery", element: <DiscoverAccounts />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/domain/", element: <Domain />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/activity/logs", element: <UserActivity />, roles: AUDIT_ROLES, permissionType: PERMISSION_TYPES.AUDIT },
  { path: "/pam/script-manager", element: <ScriptManager />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  // { path: "/pam/password", element: <PasswordPolicies />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/command-request", element: <CommandRequest />, roles: WORKBENCH_REQUEST_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH, workbenchRequestOnly: true },
  { path: "/pam/command-asset-requests", element: <CommandAssetRequest />, roles: WORKBENCH_REQUEST_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH, workbenchRequestOnly: true },
  { path: "/pam/command-request-logs", element: <CommandRequestLogs />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/overview", element: <SecurityDashboardOverview />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/triage", element: <AnomalyTriage />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/triage/:id", element: <AnomalyDetail />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/sessions", element: <ActiveSessions />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/privileged-users", element: <PrivilegedUsers />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/anomalies/configuration", element: <AnomalyConfiguration />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/scanner/scanners", element: <ScannerIntegration />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/scanner/file-review", element: <FileReviewQueue />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/scanner/file-activity", element: <FileActivityLog />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/scanner-integration", element: <Navigate to="/pam/scanner/scanners" replace />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/direct-access/linux", element: <DirectAccessEvents />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/direct-access/windows", element: <DirectAccessWindowsActivity />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/direct-access/events", element: <Navigate to="/pam/direct-access/linux" replace />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/direct-access/targets", element: <Navigate to="/pam/direct-access/linux" replace />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
]



export const filterNavigationByPermissions = (systemPermissions = []) => {
  const hasAudit = systemPermissions.includes(SYSTEM_PERMISSIONS.AUDIT);
  const hasAdminister = systemPermissions.includes(SYSTEM_PERMISSIONS.ADMINISTER);

  if (hasAdminister) {
    return pamNavigation;
  }

  if (hasAudit) {
    const auditNav = pamNavigation.filter(
      (item) =>
        item.permissionType === PERMISSION_TYPES.AUDIT &&
        // Auditors: hide Session (Active/History Connection); admins see full nav above
        item.keyparameter !== 'Session'
    );
    return [...auditNav, ...workbenchNavigation];
  }

  return workbenchNavigation;
};

export const getDefaultRedirectByPermissions = (systemPermissions = []) => {
  const hasAudit = systemPermissions.includes(SYSTEM_PERMISSIONS.AUDIT);
  const hasAdminister = systemPermissions.includes(SYSTEM_PERMISSIONS.ADMINISTER);

  if (hasAdminister) {
    return "/pam";
  }

  if (hasAudit) {
    return "/pam/activity/logs";
  }

  return "/pam/workbench/assets";
};

