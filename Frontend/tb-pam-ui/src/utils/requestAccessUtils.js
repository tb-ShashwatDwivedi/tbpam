/** List assets where protocol is SSH **or** auth mode is Vault (not both required). */
export const COMMAND_ELIGIBLE_DEVICE_PARAMS = { eligibility: 'ssh_or_vault' };

/** Command request page: SSH connections the user already has Guacamole READ on. */
export const COMMAND_REQUEST_WORKBENCH_PARAMS = {
  protocol: 'ssh',
  user_scoped: true,
};

/** @deprecated use COMMAND_ELIGIBLE_DEVICE_PARAMS */
export const VAULT_SSH_WORKBENCH_PARAMS = COMMAND_ELIGIBLE_DEVICE_PARAMS;

export const isEligibleCommandDevice = (connection) => {
  if (!connection) return false;
  const proto = String(connection.protocol ?? '')
    .replace(/^—$/, '')
    .trim()
    .toLowerCase();
  if (proto === 'ssh') return true;
  return connection.auth_mode === 'vault';
};

/** @deprecated use isEligibleCommandDevice */
export const isVaultSshConnection = isEligibleCommandDevice;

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
    expired: 'Completed',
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
    expired: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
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

/** Calendar YYYY-MM-DD from API date (matches backend access window). */
export const toAccessCalendarDateKey = (value) => {
  if (value == null || value === '') return null;
  if (typeof value === 'string') {
    const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
};

/** Approved asset access whose inclusive end_date is before today — user may request again. */
export const isApprovedAssetAccessExpired = (request) => {
  if (!request || request.status !== 'approved') return false;
  const endKey = toAccessCalendarDateKey(request.end_date);
  const todayKey = getTodayDateInputMin();
  return Boolean(endKey && todayKey && endKey < todayKey);
};

export const getBlockingRequestStatus = (request) => {
  if (!request) return null;
  const status = request.effective_status ?? request.status;
  if (!status || status === 'rejected' || status === 'expired') return null;
  if (status === 'approved' && isApprovedAssetAccessExpired(request)) return null;
  return status;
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
  Object.keys(map).forEach((aid) => {
    if (!getBlockingRequestStatus(map[aid])) {
      delete map[aid];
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
