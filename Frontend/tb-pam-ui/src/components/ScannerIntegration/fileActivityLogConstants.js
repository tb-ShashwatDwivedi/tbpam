export const SCAN_RESULT_OPTIONS = [
  { label: 'All results', value: '' },
  { label: 'Clean', value: 'clean' },
  { label: 'Malicious', value: 'malicious' },
  { label: 'Suspicious', value: 'suspicious' },
  { label: 'Scan Error', value: 'scan_error' },
];

export const DIRECTION_OPTIONS = [
  { label: 'Both directions', value: '' },
  { label: 'Inbound', value: 'inbound' },
  { label: 'Outbound', value: 'outbound' },
];

export const ACTION_FILTER_OPTIONS = [
  { label: 'All actions', value: '' },
  { label: 'Allowed', value: 'allowed' },
  { label: 'Blocked', value: 'blocked' },
  { label: 'Quarantined', value: 'quarantined' },
];

export const FILE_ACTIVITY_STATS = {
  quarantined: 16,
  released: 4,
  deleted: 3,
};

export const getScanResultMeta = (result) => {
  const map = {
    clean: {
      label: 'Clean',
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    malicious: {
      label: 'Malicious',
      dotClass: 'bg-red-500',
      badgeClass: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    },
    suspicious: {
      label: 'Suspicious',
      dotClass: 'bg-amber-500',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
    scan_error: {
      label: 'Scan Error',
      dotClass: 'bg-orange-500',
      badgeClass: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
    },
  };
  return map[result] || map.clean;
};

export const getActionMeta = (action) => {
  const map = {
    allowed: {
      label: 'Allowed',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    blocked: {
      label: 'Blocked',
      badgeClass: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    },
    quarantined: {
      label: 'Quarantined',
      badgeClass: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    },
  };
  return map[action] || map.allowed;
};

/** Frontend-only mock data until backend is ready. */
export const MOCK_FILE_ACTIVITY_LOGS = [
  {
    id: '1',
    timestamp: '1d ago',
    fileName: 'config_update.tar.gz',
    fileSize: '4.3 MB',
    user: 'admin01',
    source: 'Jump Server-01',
    destination: 'OT-Linux-01',
    direction: 'inbound',
    scanner: 'Enterprise AV - CrowdStrike',
    scanResult: 'clean',
    action: 'allowed',
    sessionId: 'sess-a001',
    hash: 'a1b2c3d4',
  },
  {
    id: '2',
    timestamp: '1d ago',
    fileName: 'invoice_q3.pdf',
    fileSize: '1.2 MB',
    user: 'eng_smith',
    source: 'Workstation-42',
    destination: 'OT-PLC-Net-01',
    direction: 'outbound',
    scanner: 'Sandbox - FireEye AX',
    scanResult: 'malicious',
    action: 'blocked',
    sessionId: 'sess-b002',
    hash: 'e5f6g7h8',
  },
  {
    id: '3',
    timestamp: '1d ago',
    fileName: 'patch_bundle.zip',
    fileSize: '12.8 MB',
    user: 'admin01',
    source: 'Jump Server-01',
    destination: 'OT-Linux-02',
    direction: 'inbound',
    scanner: 'ICAP - Symantec Proxy',
    scanResult: 'suspicious',
    action: 'quarantined',
    sessionId: 'sess-c003',
    hash: 'i9j0k1l2',
  },
  {
    id: '4',
    timestamp: '1d ago',
    fileName: 'driver_update.exe',
    fileSize: '8.6 MB',
    user: 'ops_jones',
    source: 'Workstation-18',
    destination: 'OT-Win-03',
    direction: 'outbound',
    scanner: 'Enterprise AV - ClamAV',
    scanResult: 'scan_error',
    action: 'blocked',
    sessionId: 'sess-d004',
    hash: 'm3n4o5p6',
  },
  {
    id: '5',
    timestamp: '2d ago',
    fileName: 'logs_export.csv',
    fileSize: '640 KB',
    user: 'auditor01',
    source: 'Jump Server-02',
    destination: 'OT-Linux-01',
    direction: 'inbound',
    scanner: 'ICAP - Symantec Proxy',
    scanResult: 'clean',
    action: 'allowed',
    sessionId: 'sess-e005',
    hash: 'q7r8s9t0',
  },
  {
    id: '6',
    timestamp: '2d ago',
    fileName: 'firmware.bin',
    fileSize: '2.1 MB',
    user: 'eng_smith',
    source: 'Workstation-42',
    destination: 'OT-PLC-Net-01',
    direction: 'outbound',
    scanner: 'Sandbox - AnyRun',
    scanResult: 'malicious',
    action: 'quarantined',
    sessionId: 'sess-f006',
    hash: 'u1v2w3x4',
  },
];
