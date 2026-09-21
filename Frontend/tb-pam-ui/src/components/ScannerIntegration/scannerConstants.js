export const SCANNER_TYPE_OPTIONS = [
  { label: 'Antimalware', value: 'antimalware' },
  { label: 'Sandbox', value: 'sandbox' },
];

export const STATUS_OPTIONS = [
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' },
];

export const FAILURE_ACTION_OPTIONS = [
  { label: 'Block transfer', value: 'block' },
  { label: 'Hold for admin review', value: 'escalate' },
  { label: 'Allow transfer anyway', value: 'allow' },
];

export const MALWARE_ACTION_OPTIONS = [
  { label: 'Block transfer', value: 'block' },
  { label: 'Hold for admin review', value: 'review' },
  { label: 'Allow transfer anyway', value: 'allow' },
];

export const DEFAULT_SCANNER_FORM = {
  name: '',
  scannerType: 'antimalware',
  serverEndpoint: '',
  status: 'active',
  connectionTimeoutSec: '30',
  scanTimeoutSec: '300',
  maxFileSizeMb: '1024',
  failureAction: 'escalate',
  malwareAction: 'block',
};

const HOST_PORT_RE =
  /^([a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*|\d{1,3}(?:\.\d{1,3}){3}):([1-9]\d{0,4})$/;

export const validateServerEndpoint = (value) => {
  const trimmed = String(value || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'Server endpoint is required';

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (!['http:', 'https:'].includes(url.protocol)) {
        return 'URL scheme must be http or https';
      }
      if (url.pathname && url.pathname !== '/') {
        return 'Use base URL only — no path (e.g. https://192.168.0.236:8088)';
      }
      if (url.username || url.password) {
        return 'Do not include credentials in the URL';
      }
      return '';
    } catch {
      return 'Enter a valid URL (e.g. https://192.168.0.236:8088)';
    }
  }

  if (!HOST_PORT_RE.test(trimmed)) {
    return 'Enter a valid URL or host:port (e.g. https://192.168.0.236:8088)';
  }
  return '';
};

export const getScannerTypeLabel = (type) =>
  SCANNER_TYPE_OPTIONS.find((opt) => opt.value === type)?.label || type || '-';

export const getFailureActionLabel = (action) =>
  FAILURE_ACTION_OPTIONS.find((opt) => opt.value === action)?.label || action || '-';

export const getMalwareActionLabel = (action) =>
  MALWARE_ACTION_OPTIONS.find((opt) => opt.value === action)?.label || action || '-';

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

export const endpointUsesTls = (endpoint) =>
  String(endpoint || '').trim().toLowerCase().startsWith('https://');
