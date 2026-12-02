import { PAM_ACCESS_TIMEZONE } from '../constants/constants';

/** List assets where protocol is SSH **or** auth mode is Vault (not both required). */
export const COMMAND_ELIGIBLE_DEVICE_PARAMS = { eligibility: 'ssh_or_vault' };

/**
 * Request Access lists every asset — any protocol, any auth mode.
 *
 * The command-request pages are limited to SSH/Vault because commands only
 * run over those, but access can be requested for RDP, VNC, Telnet and any
 * other connection too.
 */
export const REQUEST_ACCESS_ASSET_PARAMS = {};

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
    revoked: 'Permission Revoked',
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
    revoked: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  };
  return map[status] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
};

/**
 * Calendar day (YYYY-MM-DD) of a value, without any timezone conversion.
 *
 * Access windows are calendar days, so a stored "2026-12-04" must stay
 * 2026-12-04. `new Date('2026-12-04')` parses as UTC midnight and renders as
 * the previous day in every timezone west of UTC — read the parts instead.
 *
 * A full timestamp is an *instant*, not a day: it is resolved in the PAM access
 * calendar timezone, the same calendar the backend stores its days in. An
 * older backend serialised a DATE column as the instant of local midnight
 * ("2026-12-03T18:30:00.000Z" for the 4th) — reading the leading date part of
 * that would show the day before.
 */
export const toCalendarDayKey = (value) => {
  if (value == null || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const plain = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (plain) return plain[1];

    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed)) {
      const instant = new Date(trimmed);
      if (Number.isNaN(instant.getTime())) return null;
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: PAM_ACCESS_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(instant);
    }
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  // A Date built locally (date picker, "today") already is a local calendar day.
  if (value instanceof Date) {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${mo}-${day}`;
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PAM_ACCESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
};

export const formatRequestDate = (value) => {
  const key = toCalendarDayKey(value);
  if (!key) return '—';
  const [y, m, d] = key.split('-').map(Number);
  // Local midnight of that calendar day — never crosses a day boundary.
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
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
export const toAccessCalendarDateKey = (value) => toCalendarDayKey(value);

/** Approved asset access whose inclusive end_date is before today — user may request again. */
export const isApprovedAssetAccessExpired = (request) => {
  if (!request || request.status !== 'approved') return false;
  const endKey = toAccessCalendarDateKey(request.end_date);
  const todayKey = getTodayDateInputMin();
  return Boolean(endKey && todayKey && endKey < todayKey);
};

/**
 * Status shown for a request in the UI.
 *
 * `revoked` means the request is approved and still inside its window, but the
 * asset permission was removed from the user — it is shown apart from a live
 * approval so the mismatch is visible.
 */
export const getRequestDisplayStatus = (request) => {
  if (!request) return null;
  const status = request.effective_status ?? request.status;
  if (status === 'approved' && isApprovedAssetAccessExpired(request)) return 'expired';
  return status ?? null;
};

/**
 * Status that stops the user from raising another request for the asset.
 *
 * `revoked` does not block: the user has no access to the asset any more, so
 * they must be able to request it again.
 */
export const getBlockingRequestStatus = (request) => {
  if (!request) return null;
  const status = request.effective_status ?? request.status;
  if (!status || status === 'rejected' || status === 'expired') return null;
  if (status === 'revoked') return null;
  if (status === 'approved' && isApprovedAssetAccessExpired(request)) return null;
  return status;
};

/** Requests worth showing: rejected and expired ones are noise. */
const isVisibleRequestStatus = (request) => {
  if (!request) return false;
  const status = request.effective_status ?? request.status;
  if (!status) return false;
  if (status === 'rejected' || status === 'expired') return false;
  return true;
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
    if (!isVisibleRequestStatus(map[aid])) {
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
  // Same calendar-day resolution as the display, so the edit form never
  // re-enters a day that is one off from the stored one.
  return toCalendarDayKey(date) || '';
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

/**
 * Calendar day for the API — plain "YYYY-MM-DD".
 *
 * The access window is stored as DATE columns and is inclusive of the end day,
 * so the day itself is the whole message. Sending an end-of-day timestamp
 * instead (e.g. "2026-12-04T23:59:59.999Z") made the backend re-read that
 * instant in its own timezone and store 2026-12-05.
 */
export const toApiCalendarDate = (dateStr) => {
  if (!dateStr) return '';
  const m = String(dateStr).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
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
