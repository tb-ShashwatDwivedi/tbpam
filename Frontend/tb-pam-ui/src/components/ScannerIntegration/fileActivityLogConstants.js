export const SCAN_RESULT_OPTIONS = [
  { label: 'All results', value: '' },
  { label: 'Clean', value: 'clean' },
  { label: 'Malicious', value: 'malicious' },
  { label: 'Suspicious', value: 'suspicious' },
  { label: 'Scan Error', value: 'scan_error' },
  { label: 'Cannot Inspect', value: 'cannot_inspect' },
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
      label: 'Cannot Inspect',
      dotClass: 'bg-slate-400',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    },
    blocked_encrypted: {
      label: 'Encrypted',
      dotClass: 'bg-violet-500',
      badgeClass: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    },
  };
  return map[result] || map.scan_error;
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
  return map[action] || map.blocked;
};

export const isPendingAdminReview = (row) => {
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
  const transfer = String(row?.transferStatus || '').toLowerCase();
  if (transfer === 'expired' || scanStatus === 'expired') return false;
  return scanStatus === 'pending_review';
};

export const isAdminReviewQueueRow = (row) => {
  const scanStatus = String(row?.scanStatus || '').toLowerCase();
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
