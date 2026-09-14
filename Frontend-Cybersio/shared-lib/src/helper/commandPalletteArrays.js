import {
  User,
  Box,
  SquareUser,
  KeyRound,
  ListChecks,
  Upload,
  UserCheck2Icon,
  ClipboardList,
  History,
  Eye,
  Wrench,
  Gauge
} from "lucide-react";
import { LayoutDashboard as Dashboard, Section as Security, FileWarning as Warning, Settings, Cloud, Expand as ExpandLess, Expand as ExpandMore, Shield, Bug, FileText, Lock, Globe, Github, Briefcase, Radio } from 'lucide-react';
import {
  Search,
  ArrowRight,
  Maximize,
  Minimize,
  Command,
  LayoutDashboard,
  Server,
  Users,
  Package,
  HardDrive,
  ShieldAlert,
  Crosshair,
  Hammer,
  CheckSquare,
  Rocket,
  Clock,
  BarChart3,
  Network,
  UserCheck,
  Activity,
  MonitorSpeaker,
  LayersIcon
} from 'lucide-react';
export const siemNavCommands = [
  // Navigation Commands
  { id: 'nav-dashboard', name: 'Dashboard', description: 'View system overview', icon: Dashboard, action: 'navigate', path: '/siem/Dashboard', category: 'Navigation' },
  // Discover Section
  { id: 'nav-discover', name: 'Discover', description: 'Search and analyze data', icon: Search, action: 'navigate', path: '/siem/discover', category: 'Navigation' },

  // Endpoint Security Section
  { id: 'nav-system-config', name: 'System Configuration', description: 'Configure endpoint security settings', icon: Settings, action: 'navigate', path: '/siem/systemConfiguration', category: 'Navigation' },
  { id: 'nav-malware', name: 'Malware Detection', description: 'Monitor and detect malware', icon: Bug, action: 'navigate', path: '/siem/malwareDetection', category: 'Navigation' },
  { id: 'nav-file-integrity', name: 'File Integrity', description: 'Monitor file system changes', icon: FileText, action: 'navigate', path: '/siem/fileIntegrityMonitoring', category: 'Navigation' },

  // Threat Detection Section
  { id: 'nav-security-events', name: 'Security Events', description: 'Monitor security incidents', icon: Activity, action: 'navigate', path: '/siem/securityEvents', category: 'Navigation' },
  { id: 'nav-vulnerabilities', name: 'Vulnerability Detection', description: 'Detect system vulnerabilities', icon: Bug, action: 'navigate', path: '/siem/vulnerablilityDetection', category: 'Navigation' },
  { id: 'nav-mitre', name: 'MITRE ATT&CK', description: 'Track MITRE ATT&CK framework', icon: Shield, action: 'navigate', path: '/siem/mitreAttackCorrelation', category: 'Navigation' },

  // Security Operations Section
  { id: 'nav-pci', name: 'PCI-DSS', description: 'Payment Card Industry compliance', icon: Lock, action: 'navigate', path: '/siem/PCI', category: 'Navigation' },
  { id: 'nav-nist', name: 'NIST 800-53', description: 'NIST compliance framework', icon: FileText, action: 'navigate', path: '/siem/NIST', category: 'Navigation' },
  { id: 'nav-gdpr', name: 'GDPR', description: 'General Data Protection Regulation', icon: Globe, action: 'navigate', path: '/siem/GDPR', category: 'Navigation' },
  { id: 'nav-hipaa', name: 'HIPAA', description: 'Healthcare compliance', icon: Briefcase, action: 'navigate', path: '/siem/HIPAA', category: 'Navigation' },
  { id: 'nav-tsc', name: 'TSC', description: 'Trust Services Criteria', icon: Settings, action: 'navigate', path: '/siem/TSC', category: 'Navigation' },

  // Cloud Security Section
  { id: 'nav-aws', name: 'AWS', description: 'Amazon Web Services security', icon: Server, action: 'navigate', path: '/siem/aws', category: 'Navigation' },
  { id: 'nav-gcloud', name: 'Google Cloud', description: 'Google Cloud Platform security', icon: Cloud, action: 'navigate', path: '/siem/googleCloud', category: 'Navigation' },
  { id: 'nav-docker', name: 'Docker', description: 'Container security monitoring', icon: Server, action: 'navigate', path: '/siem/docker', category: 'Navigation' },
  { id: 'nav-github', name: 'GitHub', description: 'GitHub security monitoring', icon: Github, action: 'navigate', path: '/siem/gitHub', category: 'Navigation' },
  { id: 'nav-office365', name: 'Office 365', description: 'Microsoft Office 365 security', icon: Briefcase, action: 'navigate', path: '/siem/office365', category: 'Navigation' },
  { id: 'nav-agent-summary', name: 'Agent Summary', description: 'Agent Summary', icon: MonitorSpeaker, action: 'navigate', path: '/siem/agentSummary', category: 'Navigation' },
  { id: 'nav-index-management', name: 'Index Management', description: 'Index Management', icon: LayersIcon, action: 'navigate', path: '/siem/indexManagement', category: 'Navigation' },
  { id: 'nav-reports', name: 'Generate Reports', description: 'Generate Reports', icon: FileText, action: 'navigate', path: '/siem/generateReports', category: 'Navigation' },

];
export const pamNavCommands = [
  // Navigation Commands
  { id: 'nav-dashboard', name: 'Dashboard', description: 'View PAM dashboard', icon: Gauge, action: 'navigate', path: '/pam', category: 'Navigation' },

  // Console Section - Users
  { id: 'nav-users', name: 'Users', description: 'Manage PAM users', icon: User, action: 'navigate', path: '/pam/users', category: 'Navigation' },
  { id: 'nav-groups', name: 'Groups', description: 'Manage user groups', icon: Users, action: 'navigate', path: '/pam/groups', category: 'Navigation' },
  { id: 'nav-assets', name: 'Assets', description: 'Manage system assets', icon: Box, action: 'navigate', path: '/pam/assets', category: 'Navigation' },
  { id: 'nav-accounts', name: 'Accounts', description: 'Manage user accounts', icon: SquareUser, action: 'navigate', path: '/pam/accounts', category: 'Navigation' },

  // Permissions Section
  { id: 'nav-assets-permissions', name: 'Assets Permissions', description: 'Configure asset access permissions', icon: KeyRound, action: 'navigate', path: '/pam/assets-permissions', category: 'Navigation' },
  { id: 'nav-command-acl', name: 'Command ACL', description: 'Manage command access control', icon: Command, action: 'navigate', path: '/pam/command-acl', category: 'Navigation' },

  // Audit Section - Session Audits
  { id: 'nav-session-list', name: 'Session List', description: 'View session audit logs', icon: ListChecks, action: 'navigate', path: '/pam/session-list', category: 'Navigation' },
  { id: 'nav-audit-command', name: 'Command', description: 'View command audit logs', icon: Command, action: 'navigate', path: '/pam/audit-command', category: 'Navigation' },
  { id: 'nav-file-transfer', name: 'File Transfer', description: 'View file transfer logs', icon: Upload, action: 'navigate', path: '/pam/file-transfer', category: 'Navigation' },

  // Audit Section - Logs Audits
  { id: 'nav-login-logs', name: 'Login Logs', description: 'View system login logs', icon: UserCheck2Icon, action: 'navigate', path: '/pam/login-logs', category: 'Navigation' },
  { id: 'nav-operation-logs', name: 'Operation Logs', description: 'View operation audit logs', icon: ClipboardList, action: 'navigate', path: '/pam/operation-logs', category: 'Navigation' },
  { id: 'nav-password-logs', name: 'Password Update Logs', description: 'View password change history', icon: History, action: 'navigate', path: '/pam/password-update-logs', category: 'Navigation' },

  // Workbench Section
  { id: 'nav-workbench-overview', name: 'Overview', description: 'Workbench dashboard view', icon: Eye, action: 'navigate', path: '/pam/workbench', category: 'Navigation' },
  { id: 'nav-workbench-assets', name: 'Workbench Assets', description: 'Manage workbench assets', icon: Box, action: 'navigate', path: '/pam/workbench/assets', category: 'Navigation' }
];
export const patchNavCommands = [
  // Navigation Commands
  { id: 'nav-dashboard', name: 'Dashboard', description: 'View system overview', icon: LayoutDashboard, action: 'navigate', path: '/', category: 'Navigation' },
  { id: 'nav-assets', name: 'Assets', description: 'Manage IT infrastructure assets', icon: Server, action: 'navigate', path: '/assets', category: 'Navigation' },
  { id: 'nav-groups', name: 'Maintenance Groups', description: 'Manage maintenance groups', icon: Users, action: 'navigate', path: '/groups', category: 'Navigation' },
  { id: 'nav-software', name: 'Software', description: 'Manage software inventory', icon: Package, action: 'navigate', path: '/software', category: 'Navigation' },
  { id: 'nav-patch-repo', name: 'Patch Repository', description: 'Browse patch repository', icon: HardDrive, action: 'navigate', path: '/patch-repository', category: 'Navigation' },
  { id: 'nav-vulnerabilities', name: 'Vulnerabilities', description: 'View security vulnerabilities', icon: ShieldAlert, action: 'navigate', path: '/vulnerabilities', category: 'Navigation' },
  // { id: 'nav-mitre', name: 'MITRE ATT&CK', description: 'View MITRE ATT&CK framework', icon: Crosshair, action: 'navigate', path: '/mitre-attack', category: 'Navigation' },
  { id: 'nav-policies', name: 'Automation Policies', description: 'Manage automation policies', icon: Hammer, action: 'navigate', path: '/automation', category: 'Navigation' },
  { id: 'nav-approval', name: 'Patch Approval', description: 'Review and approve patches', icon: CheckSquare, action: 'navigate', path: '/patch/approval', category: 'Navigation' },
  { id: 'nav-deployment', name: 'Deployment', description: 'Deploy patches to systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs', category: 'Navigation' },
  { id: 'nav-status', name: 'Patch Status', description: 'Monitor patch deployment status', icon: Clock, action: 'navigate', path: '/patch/status', category: 'Navigation' },
  { id: 'nav-reports', name: 'Reports', description: 'View system reports', icon: BarChart3, action: 'navigate', path: '/reports', category: 'Navigation' },
  // { id: 'nav-integrations', name: 'Integrations', description: 'Manage external integrations', icon: Network, action: 'navigate', path: '/integrations', category: 'Navigation' },
  // { id: 'nav-users', name: 'User Management', description: 'Manage system users', icon: UserCheck, action: 'navigate', path: '/user/management', category: 'Navigation' },

  // Deployment Sub-pages
  { id: 'nav-linux-deploy', name: 'Linux Deployment', description: 'Deploy patches to Linux systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs?tab=linux', category: 'Deployment' },
  { id: 'nav-windows-deploy', name: 'Windows Deployment', description: 'Deploy patches to Windows systems', icon: Rocket, action: 'navigate', path: '/deploy/tabs?tab=windows', category: 'Deployment' },

  // Quick Actions
  { id: 'action-fullscreen', name: 'Toggle Fullscreen', description: 'Enter or exit fullscreen mode', icon: Maximize, action: 'fullscreen', category: 'Actions' },
  { id: 'action-refresh', name: 'Refresh Page', description: 'Reload the current page', icon: Activity, action: 'refresh', category: 'Actions' },

  // Hidden/Commented Pages (for future use)
  // { id: 'nav-hardware', name: 'Hardware Inventory', description: 'View hardware inventory', icon: Monitor, action: 'navigate', path: '/hardware', category: 'Navigation' },
  // { id: 'nav-scenarios', name: 'Risk Scenarios', description: 'Manage risk scenarios', icon: AlertTriangle, action: 'navigate', path: '/scenarios', category: 'Navigation' },
  // { id: 'nav-plans', name: 'Patch Plans', description: 'Manage patch plans', icon: Calendar, action: 'navigate', path: '/plans', category: 'Navigation' },
  // { id: 'nav-monitoring', name: 'Monitoring', description: 'System monitoring', icon: Activity, action: 'navigate', path: '/monitoring', category: 'Navigation' },
  // { id: 'nav-audit', name: 'Audit Reports', description: 'View audit reports', icon: FileText, action: 'navigate', path: '/audit-reports', category: 'Navigation' },
];

export const syslogNavCommands = [
  // Navigation Commands
  // { id: 'nav-dashboard', name: 'Dashboard', description: 'View system overview', icon: LayoutDashboard, action: 'navigate', path: '/syslog/dashboard', category: 'Navigation' },
  { id: 'nav-search', name: 'Search', description: 'View system search', icon: Search, action: 'navigate', path: 'siem/syslog/search', category: 'Navigation' },
  { id: 'nav-inputs', name: 'Data Ingestion', description: 'View system inputs', icon: Radio, action: 'navigate', path: 'siem/syslog/inputs', category: 'Navigation' },
  { id: 'nav-sources', name: 'Data Sources', description: 'View system sources', icon: Globe, action: 'navigate', path: 'siem/syslog/sources', category: 'Navigation' },
  { id: 'nav-reports', name: 'Reports', description: 'View system reports', icon: LayoutDashboard, action: 'navigate', path: 'siem/generateReports', category: 'Navigation' },


  // { id: 'nav-reports', name: 'Reports', description: 'View system reports', icon: LayoutDashboard, action: 'navigate', path: '/syslog/Reports', category: 'Navigation' },
  // { id: 'nav-integrations', name: 'Integrations', description: 'View system integrations', icon: LayoutDashboard, action: 'navigate', path: '/syslog/Integrations', category: 'Navigation' },
  // { id: 'nav-users', name: 'User Management', description: 'View system users', icon: LayoutDashboard, action: 'navigate', path: '/syslog/UserManagement', category: 'Navigation' },

];

export const getCommandPaletteCommandsForSIEM = (productName) => {
  console.log('productName getCommandPaletteCommandsForSIEM',productName);
  if(productName?.includes('SIEM') && productName?.includes('Syslog')){
    return [...siemNavCommands, ...syslogNavCommands];
  } else if(productName?.includes('Syslog')){
    return syslogNavCommands;
  }else {
    return siemNavCommands;
  }
}