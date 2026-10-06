export const SCAN_RESULT_OPTIONS = [
  { label: 'All results', value: '' },
  { label: 'Clean', value: 'clean' },
  { label: 'Malicious', value: 'malicious' },
  { label: 'Suspicious', value: 'suspicious' },
  { label: 'Scan Error', value: 'scan_error' },
  { label: 'Not scanned', value: 'cannot_inspect' },
  { label: 'Blocked Encrypted', value: 'blocked_encrypted' },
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
  { label: 'Pending Review', value: 'pending_approval' },
  { label: 'Skipped (scan unavailable)', value: 'skipped' },
  { label: 'Rejected', value: 'rejected' },
];

export const getScanStatusMeta = (status) => {
  const map = {
    sandbox_queued: {
      label: 'Sandbox queued',
      badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
    sandbox_running: {
      label: 'Sandbox running',
      badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
    pending_review: {
      label: 'Pending review',
      badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    },
    approved: {
      label: 'Approved',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    rejected: {
      label: 'Rejected',
      badgeClass: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    },
    expired: {
      label: 'Expired',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
    allowed: {
      label: 'Allowed',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    blocked: {
      label: 'Blocked',
      badgeClass: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    },
  };
  return map[status] || { label: status || '-', badgeClass: 'bg-slate-100 text-slate-600' };
};

export const getScanResultMeta = (result) => {
  const map = {
    pending: {
      label: 'Scanning',
      dotClass: 'bg-sky-500',
      badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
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
    cannot_inspect: {
      label: 'Not scanned',
      dotClass: 'bg-slate-400',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
    blocked_encrypted: {
      label: 'Encrypted',
      dotClass: 'bg-violet-500',
      badgeClass: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    },
  };
  return map[result] || {
    label: result ? String(result).replace(/_/g, ' ') : '-',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
};

export const SCAN_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'cancelled_by_user', label: 'Cancelled by User' },
  { value: 'rejected', label: 'Rejected' },
];


export const formatDecisionReason = (reason) => {
  if (!reason) return null;
  const map = {
    download_not_scanned: 'Outbound download — scan not required',
    no_scanner_configured: 'No scanner configured',
    antimalware_not_configured: 'No antimalware for this file type',
    cancelled_by_user: 'Cancelled by user',
    transfer_failed: 'Transfer failed',
  };
  return map[reason] || reason.replace(/_/g, ' ');
};

export const formatScannerName = (scanner) => {
  if (!scanner || scanner === '-') return 'None';
  return scanner;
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
    pending_approval: {
      label: 'Pending Review',
      badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    },
    skipped: {
      label: 'Skipped',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
  };
  if (!action) {
    return {
      label: '—',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  }
  return map[action] || {
    label: String(action).replace(/_/g, ' '),
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
};

export const isSandboxPipelineInProgress = (row = {}) => {
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  return scanStatus === 'sandbox_queued' || scanStatus === 'sandbox_running';
};

const SANDBOX_PENDING_ACTION_META = {
  label: 'Awaiting sandbox',
  badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
};

export const isTransferCancelUserMessage = (message) => {
  const text = String(message ?? '').trim();
  if (!text) return false;
  return /cancelled\s+by\s+user/i.test(text);
};

export const isTransferCancelledByUser = (row = {}) => {
  const reason = String(row?.reason || '').toLowerCase();
  if (reason === 'expired') return false;
  const transfer = String(row?.transferStatus || '').toLowerCase();
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  if (transfer === 'expired' || scanStatus === 'expired') return false;
  if (reason === 'cancelled_by_user') return true;
  if (isTransferCancelUserMessage(row?.errorMessage)) return true;
  return isTransferCancelUserMessage(row?.userMessage);
};

export const isPendingAdminReview = (row) => {
  if (isTransferCancelledByUser(row)) return false;
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  const transfer = String(row?.transferStatus || '').toLowerCase();
  if (transfer === 'expired' || transfer === 'failed' || scanStatus === 'expired') return false;
  return scanStatus === 'pending_review';
};

export const getFileReviewStatusLabel = (row = {}) => {
  if (isTransferCancelledByUser(row)) return 'Cancelled by user';
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  const transfer = String(row?.transferStatus || '').toLowerCase();
  if (scanStatus === 'expired' || transfer === 'expired') return 'Session closed';
  return getScanStatusMeta(row?.scanStatus || row?.action).label;
};

export const isAdminReviewQueueRow = (row) => {
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  const transfer = String(row?.transferStatus || '').toLowerCase();
  if (isTransferCancelledByUser(row)) return false;
  if (transfer === 'failed') return false;
  return scanStatus === 'pending_review'
    || scanStatus === 'approved'
    || scanStatus === 'rejected'
    || scanStatus === 'expired'
    || isPendingAdminReview(row);
};

export const formatLogTimestamp = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
};

const TRANSFER_STATUS_LABELS = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  failed: 'Failed',
  expired: 'Expired',
};

const CANCELLED_TRANSFER_BADGE = {
  label: 'Cancelled by user',
  badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

/** User-facing transfer column: raw core status is often misleading without scan/action context. */
export const getTransferStatusLabel = (row = {}) => {
  if (row?.transferLabel) return row.transferLabel;
  if (isTransferCancelledByUser(row)) return CANCELLED_TRANSFER_BADGE.label;

  const raw = String(row?.transferStatus || 'not_started').toLowerCase();
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  const action = String(row?.action || '').toLowerCase();

  if (raw === 'completed') return TRANSFER_STATUS_LABELS.completed;
  if (raw === 'expired' || scanStatus === 'expired') return TRANSFER_STATUS_LABELS.expired;
  if (raw === 'failed') {
    return isTransferCancelUserMessage(row?.userMessage || row?.errorMessage)
      ? CANCELLED_TRANSFER_BADGE.label
      : TRANSFER_STATUS_LABELS.failed;
  }

  const scanDenied = scanStatus === 'rejected' || scanStatus === 'blocked';
  const actionDenied = action === 'blocked';
  const scanHeld = scanStatus === 'pending_review'
    || action === 'pending_approval'
    || isSandboxPipelineInProgress(row);

  if (raw === 'not_started') {
    if (scanDenied || actionDenied) return 'Blocked';
    if (scanHeld) return 'Held';
    if (scanStatus === 'approved') return 'Awaiting transfer';
  }

  if (raw === 'in_progress') {
    if (action === 'skipped' && scanStatus === 'allowed') {
      return row?.direction === 'outbound' ? TRANSFER_STATUS_LABELS.completed : 'Allowed';
    }
    if (scanStatus === 'allowed' || scanStatus === 'approved' || action === 'allowed') {
      return TRANSFER_STATUS_LABELS.completed;
    }
    return TRANSFER_STATUS_LABELS.in_progress;
  }

  return TRANSFER_STATUS_LABELS[raw] || row?.transferStatus || '-';
};

export const getFileActionDisplayMeta = (row = {}) => {
  if (isTransferCancelledByUser(row)) return CANCELLED_TRANSFER_BADGE;
  if (isSandboxPipelineInProgress(row)) return SANDBOX_PENDING_ACTION_META;
  return getActionMeta(row?.action);
};

export const getFileScanStatusDisplayMeta = (row = {}) => {
  if (isTransferCancelledByUser(row)) {
    return { ...CANCELLED_TRANSFER_BADGE, label: getFileReviewStatusLabel(row) };
  }
  return getScanStatusMeta(row?.scanStatus || row?.action);
};

export const FILE_SCAN_EXPORT_COLUMNS = [
  { key: 'timestamp', header: 'Timestamp' },
  { key: 'fileName', header: 'File' },
  // { key: 'fileSize', header: 'Size' },
  { key: 'user', header: 'User' },
  { key: 'direction', header: 'Direction' },
  { key: 'scanner', header: 'Scanner' },
  { key: 'scanResult', header: 'Result' },
  { key: 'scanStatus', header: 'Status' },
  { key: 'action', header: 'Action' },
  { key: 'transferStatus', header: 'Transfer' },
  { key: 'reason', header: 'Reason' },
];

export const toFileScanExportRow = (row = {}) => ({
  timestamp: formatLogTimestamp(row.timestamp),
  fileName: row.fileName || '-',
  // fileSize: row.fileSize && row.fileSize !== '-' ? row.fileSize : '-',
  user: row.user || '-',
  direction: row.direction === 'inbound' ? 'Inbound' : row.direction === 'outbound' ? 'Outbound' : '-',
  scanner: formatScannerName(row.scanner),
  scanResult: getScanResultMeta(row.scanResult).label,
  scanStatus: getScanStatusMeta(row.scanStatus || row.action).label,
  action: getFileActionDisplayMeta(row).label,
  transferStatus: getTransferStatusLabel(row),
  reason: formatDecisionReason(row.reason) || '-',
});
