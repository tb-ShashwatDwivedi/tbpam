/** Calendar-day access window (no time-of-day in DB). Default TZ: Asia/Kolkata (+05:30). */
export const ACCESS_CALENDAR_TZ = process.env.PAM_ACCESS_TIMEZONE || 'Asia/Kolkata';

/** YYYY-MM-DD in the access calendar timezone */
export const toCalendarDateKey = (input) => {
  if (input == null || input === '') return null;
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: ACCESS_CALENDAR_TZ }).format(d);
};

export const getTodayCalendarDateKey = () => toCalendarDateKey(new Date());

/**
 * Normalize access window to inclusive calendar dates (stored as DATE in Postgres).
 * Same start/end day = access for that single day only.
 */
export const normalizeAccessDateRange = (start_date, end_date) => {
  const startKey = toCalendarDateKey(start_date);
  const endKey = toCalendarDateKey(end_date);
  if (!startKey || !endKey) {
    return { error: 'Invalid start_date or end_date' };
  }
  const todayKey = getTodayCalendarDateKey();

  if (startKey < todayKey) {
    return { error: 'start_date cannot be before today' };
  }
  if (endKey < startKey) {
    return { error: 'end_date cannot be before start_date' };
  }

  return { start: startKey, end: endKey, startKey, endKey };
};

/** SQL fragment: current calendar date in access TZ (for WHERE clauses). */
export const sqlAccessToday = `(NOW() AT TIME ZONE '${ACCESS_CALENDAR_TZ}')::date`;
