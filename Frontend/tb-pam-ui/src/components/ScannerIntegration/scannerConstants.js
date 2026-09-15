/** Frontend-only mock endpoints — replace with backend API later. */
export const SCANNER_ENDPOINTS_BY_TYPE = {
  antivirus: [
    { label: 'av-cluster.internal.pam', value: 'av-cluster.internal.pam' },
    { label: 'clamav-primary.internal.pam', value: 'clamav-primary.internal.pam' },
    { label: 'crowdstrike-gateway.internal.pam', value: 'crowdstrike-gateway.internal.pam' },
  ],
  icap: [
    { label: 'icap-proxy.internal.pam', value: 'icap-proxy.internal.pam' },
    { label: 'squid-icap.internal.pam', value: 'squid-icap.internal.pam' },
    { label: 'c-icap.internal.pam', value: 'c-icap.internal.pam' },
  ],
  sandbox: [
    { label: 'sandbox-fireeye.internal.pam', value: 'sandbox-fireeye.internal.pam' },
    { label: 'sandbox-anyrun.internal.pam', value: 'sandbox-anyrun.internal.pam' },
    { label: 'sandbox-cuckoo.internal.pam', value: 'sandbox-cuckoo.internal.pam' },
  ],
};

export const SCANNER_TYPE_OPTIONS = [
  { label: 'Antivirus', value: 'antivirus' },
  { label: 'ICAP', value: 'icap' },
  { label: 'Sandbox', value: 'sandbox' },
];

export const AUTH_OPTIONS = [
  { label: 'API Key', value: 'api_key' },
  { label: 'Credentials', value: 'credentials' },
  { label: 'None', value: 'none' },
];

export const STATUS_OPTIONS = [
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' },
];

export const FAILURE_ACTION_OPTIONS = [
  { label: 'Block', value: 'block' },
  { label: 'Escalate', value: 'escalate' },
  { label: 'Allow', value: 'allow' },
];

export const DEFAULT_SCANNER_FORM = {
  name: '',
  scannerType: 'antivirus',
  endpoint: '',
  port: '443',
  authentication: 'api_key',
  status: 'active',
  connectionTimeoutSec: '30',
  scanTimeoutSec: '300',
  maxFileSizeMb: '1024',
  failureAction: 'block',
  tlsEnabled: true,
};

export const getScannerTypeLabel = (type) =>
  SCANNER_TYPE_OPTIONS.find((opt) => opt.value === type)?.label || type || '-';

export const getAuthLabel = (auth) =>
  AUTH_OPTIONS.find((opt) => opt.value === auth)?.label || auth || '-';

export const getFailureActionLabel = (action) =>
  FAILURE_ACTION_OPTIONS.find((opt) => opt.value === action)?.label || action || '-';

export const getHealthStatusMeta = (healthStatus) => {
  const map = {
    healthy: {
      label: 'Healthy',
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    degraded: {
      label: 'Degraded',
      dotClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
    unhealthy: {
      label: 'Unhealthy',
      dotClass: 'bg-red-500',
      badgeClass: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    },
    unknown: {
      label: 'Unknown',
      dotClass: 'bg-slate-400',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
  };
  return map[healthStatus] || map.unknown;
};

export const MOCK_SCANNERS = [
  {
    id: '1',
    name: 'Sandbox - FireEye AX',
    scannerType: 'sandbox',
    endpoint: 'sandbox-fireeye.internal.pam',
    port: 443,
    authentication: 'credentials',
    status: 'active',
    connectionTimeoutSec: 60,
    scanTimeoutSec: 600,
    maxFileSizeMb: 10240,
    failureAction: 'escalate',
    tlsEnabled: true,
    healthStatus: 'degraded',
  },
  {
    id: '2',
    name: 'Enterprise AV - CrowdStrike',
    scannerType: 'antivirus',
    endpoint: 'av-cluster.internal.pam',
    port: 443,
    authentication: 'api_key',
    status: 'active',
    connectionTimeoutSec: 45,
    scanTimeoutSec: 480,
    maxFileSizeMb: 4096,
    failureAction: 'block',
    tlsEnabled: true,
    healthStatus: 'unknown',
  },
  {
    id: '3',
    name: 'ICAP Proxy - Primary',
    scannerType: 'icap',
    endpoint: 'icap-proxy.internal.pam',
    port: 1344,
    authentication: 'none',
    status: 'active',
    connectionTimeoutSec: 30,
    scanTimeoutSec: 300,
    maxFileSizeMb: 2048,
    failureAction: 'block',
    tlsEnabled: false,
    healthStatus: 'healthy',
  },
  {
    id: '4',
    name: 'ClamAV Enterprise',
    scannerType: 'antivirus',
    endpoint: 'clamav-primary.internal.pam',
    port: 443,
    authentication: 'api_key',
    status: 'active',
    connectionTimeoutSec: 30,
    scanTimeoutSec: 300,
    maxFileSizeMb: 1024,
    failureAction: 'block',
    tlsEnabled: true,
    healthStatus: 'healthy',
  },
  {
    id: '5',
    name: 'Sandbox - AnyRun',
    scannerType: 'sandbox',
    endpoint: 'sandbox-anyrun.internal.pam',
    port: 443,
    authentication: 'api_key',
    status: 'inactive',
    connectionTimeoutSec: 60,
    scanTimeoutSec: 600,
    maxFileSizeMb: 5120,
    failureAction: 'escalate',
    tlsEnabled: true,
    healthStatus: 'unhealthy',
  },
];
