/** Workbench / asset list query: vault-auth SSH connections only (command + asset request flows). */
export const VAULT_SSH_WORKBENCH_PARAMS = { protocol: 'ssh', auth_mode: 'vault' };

export const isVaultSshConnection = (connection) => {
  if (!connection) return false;
  const proto = String(connection.protocol ?? '')
    .replace(/^—$/, '')
    .trim()
    .toLowerCase();
  if (proto && proto !== 'ssh') return false;
  return connection.auth_mode === 'vault';
};

export const mapWorkbenchConnectionToDeviceOption = (c) => ({
  label:
    c.name ||
    c.connection_name ||
    c.hostname ||
    `Device-${c.identifier}`,
  value: String(c.identifier),
});

export const statusLabel = (status) => {
  if (!status) return 'Not Assigned';
  const map = {
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    hold: 'On Hold',
  };
  return map[status] || status;
};

export const statusBadgeClass = (status) => {
  if (!status) {
    return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
  }
  const map = {
    pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
    approved: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    rejected: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    hold: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  };
  return map[status] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
};

export const formatRequestDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const formatRequestDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const buildRequestMapByAssetId = (requests) => {
  const map = {};
  (requests || []).forEach((r) => {
    const aid = String(r.asset_id);
    const existing = map[aid];
    if (!existing || new Date(r.created_at) > new Date(existing.created_at)) {
      map[aid] = r;
    }
  });
  return map;
};

/** Local YYYY-MM-DD for date input `min` (today — past dates not selectable) */
export const getTodayDateInputMin = () => {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const toDateInputValue = (date) => {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const validateRequestAccessDates = (start_date, end_date) => {
  const next = {};
  const todayMin = getTodayDateInputMin();

  if (!start_date) {
    next.start_date = 'Start date is required';
  } else if (start_date < todayMin) {
    next.start_date = 'Start date cannot be before today';
  }

  if (!end_date) {
    next.end_date = 'End date is required';
  } else if (end_date < todayMin) {
    next.end_date = 'End date cannot be before today';
  }

  if (
    start_date &&
    end_date &&
    !next.start_date &&
    !next.end_date &&
    end_date < start_date
  ) {
    next.end_date = 'End date cannot be before start date';
  }

  return next;
};

/** Start of selected calendar day (UTC) for API */
export const dateInputToStartISO = (dateStr) => {
  if (!dateStr) return '';
  return `${dateStr}T00:00:00.000Z`;
};

/** End of selected calendar day (UTC) for API — inclusive through that day */
export const dateInputToEndISO = (dateStr) => {
  if (!dateStr) return '';
  return `${dateStr}T23:59:59.999Z`;
};

export const hasAdministerPermission = () => {
  try {
    const stored = sessionStorage.getItem('userSystemPermissions');
    const perms = stored ? JSON.parse(stored) : [];
    return perms.includes('ADMINISTER');
  } catch {
    return false;
  }
};
