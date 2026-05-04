import {
  User,
  Users,
  Box,
  Lock,
  KeyRound,
  History,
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
  LucideHistory,
  HistoryIcon,
  Route,
  ActivityIcon,
  Terminal,
  Settings2,
} from "lucide-react";

import { Navigate } from "react-router-dom";
import { lazy } from "react";
import { ROLE, DEFAULT_REDIRECT, ADMIN_ROLES, AUDIT_ROLES, USER_ROLES, SYSTEM_PERMISSIONS, PERMISSION_TYPES } from './constants.js';


const Dashboard = lazy(() => import('../components/Dashboard'));
const User_List = lazy(() => import('../components/Users/Users'));
const Groups = lazy(() => import('../components/Groups/Groups'));
const Assets = lazy(() => import('../components/Assets/Assets'));
const AccountsAccordion = lazy(() => import('../components/Accounts/AccountsAccordion'));
const AssetsPermission = lazy(() => import('../components/AssetPolicies/AssetsPermission'));
const AclPolicyEdit=lazy(()=>import('../components/Access/AclPolicyEdit.jsx'))
const AclPolicyView=lazy(()=> import ('../components/Access/AclPolicyView.jsx'))
const CommandACL = lazy(() => import('../components/AssetPolicies/Command'));
const SessionList = lazy(() => import('../components/Audits/SessionAudit/SessionList'));
const AuditCommand = lazy(() => import('../components/Audits/SessionAudit/AuditCommand'));
const FileTransfer = lazy(() => import('../components/Audits/SessionAudit/FileTransfer'));
const LoginLogs = lazy(() => import('../components/Audits/LogsAudit/LoginLogs'));
const OperationLogs = lazy(() => import('../components/Audits/LogsAudit/OperationLogs'));
const PasswordUpdateLogs = lazy(() => import('../components/Audits/LogsAudit/PasswordUpdateLogs'));
const OverviewTable = lazy(() => import('../components/WorkBench/OverviewTable'));
const WorkbenchAssets = lazy(() => import('../components/WorkBench/WorkBenchAssets'));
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
const Email = lazy(() => import('../components/Syslog/Email/Email.jsx'))
const SftpFileTransferAuditLogs = lazy(() => import('../components/Syslog/SftpFileTransferAuditLogs/SftpFileTransferAuditLogs.jsx'))
const Discover = lazy(() => import('../components/DiscoverAccounts/Discover.jsx'));
const DiscoverAccounts = lazy(() => import('../components/DiscoverAccounts/AccountDiscovery.jsx'))
const Domain = lazy(() => import('../components/Syslog/Domain.jsx'))
const UserActivity = lazy(() => import('../components/PrevUserActivity/UserActivity.jsx'))
const ScriptManager = lazy(() => import('../components/ScriptManager/ScriptManager.jsx'))
const PasswordPolicies = lazy(() => import('../components/PasswordPolicies/PasswordPolicies.jsx'))

const defaultRedirect = (userRole) => {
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
export const PermissionProtectedRoute = ({ element, permissionType }) => {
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

  if (permissionType === PERMISSION_TYPES.WORKBENCH) {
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
      {
        id: 5, name: "Accounts", href: "/pam/discover/accounts", icon: BoxIcon,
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
      { id: 4, name: "User Activity", href: "/pam/activity/logs", icon: ActivityIcon, roles: ADMIN_ROLES },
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
    id: 9,
    name: "Integration",
    href: "/pam/integration",
    icon: Cable,
    roles: ADMIN_ROLES,
    permissionType: PERMISSION_TYPES.ADMINISTER,
    childList: [
      { id: 1, name: "Syslog Configuration", href: "/pam/syslog", icon: FileLock, roles: ADMIN_ROLES },
      { id: 2, name: "Email", href: "/pam/email", icon: Mail, roles: ADMIN_ROLES },
      { id: 3, name: "Domain", href: "/pam/domain", icon: Route, roles: ADMIN_ROLES }
    ]
  },
  {
    id:10,
    name:"Password Policies",
    href:"/pam/password",
    icon: Settings2,
    roles:ADMIN_ROLES,
    permissionType:PERMISSION_TYPES.ADMINISTER,
  }
];

export const workbenchNavigation = [
  {
    id: 10,
    name: "Asset Connections",
    href: "/pam/workbench/assets",
    icon: Link,
    roles: USER_ROLES,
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
  { path: "/pam/workbench", element: <OverviewTable />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/workbench/assets", element: <WorkbenchAssets />, roles: USER_ROLES, permissionType: PERMISSION_TYPES.WORKBENCH },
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
  { path: "/pam/activity/logs", element: <UserActivity />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/script-manager", element: <ScriptManager />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
  { path: "/pam/password", element: <PasswordPolicies />, roles: ADMIN_ROLES, permissionType: PERMISSION_TYPES.ADMINISTER },
]

export const filterNavigationByPermissions = (systemPermissions = []) => {
  const hasAudit = systemPermissions.includes(SYSTEM_PERMISSIONS.AUDIT);
  const hasAdminister = systemPermissions.includes(SYSTEM_PERMISSIONS.ADMINISTER);

  if (hasAdminister) {
    return pamNavigation;
  }

  if (hasAudit) {
    const auditNav = pamNavigation.filter(
      (item) => item.permissionType === PERMISSION_TYPES.AUDIT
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
    return "/pam/audit/active-connection";
  }

  return "/pam/workbench/assets";
};

