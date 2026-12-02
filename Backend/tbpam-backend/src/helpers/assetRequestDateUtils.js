/** Calendar-day access window (no time-of-day in DB). Default TZ: Asia/Kolkata (+05:30). */
export const ACCESS_CALENDAR_TZ = process.env.PAM_ACCESS_TIMEZONE || 'Asia/Kolkata';

const PLAIN_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Leading calendar day of a plain date or an ISO-8601 timestamp. */
const LEADING_DATE_PATTERN = /^(\d{4}-\d{2}-\d{2})/;

const pad = (value, size = 2) => String(value).padStart(size, '0');

/**
 * Calendar day of a plain "YYYY-MM-DD" string — no timezone conversion whatsoever.
 */
const plainDateKey = (value) => {
    const match = String(value).trim().match(PLAIN_DATE_PATTERN);
    return match ? match[0] : null;
};

/**
 * Calendar day of a Date that Postgres materialised for a DATE column.
 *
 * The pg driver renders DATE as local midnight, so the local calendar day *is*
 * the stored day. Reading it in the access timezone instead would shift it by a
 * day whenever the server timezone is ahead of the access timezone.
 */
const localDateKey = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Resolve any client-supplied value to the calendar day it denotes.
 *
 * The access window is a calendar-day window (the DB columns are DATE), so:
 *   - "YYYY-MM-DD"              → that day, exactly
 *   - ISO-8601 timestamp        → the day in the zone the timestamp itself
 *                                 declares. A day-boundary encoding such as
 *                                 "2026-12-04T23:59:59.999Z" therefore stays on
 *                                 2026-12-04 instead of rolling into
 *                                 2026-12-05 when read in a +05:30 calendar.
 *   - Date                      → its local calendar day (Postgres DATE)
 */
export const toCalendarDateKey = (input) => {
    if (input == null || input === '') return null;

    if (input instanceof Date) {
        if (Number.isNaN(input.getTime())) return null;
        return localDateKey(input);
    }

    if (typeof input === 'string') {
        const trimmed = input.trim();
        const plain = plainDateKey(trimmed);
        if (plain) return plain;

        const withDay = trimmed.match(LEADING_DATE_PATTERN);
        if (withDay) return withDay[1];
    }

    const d = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-CA', { timeZone: ACCESS_CALENDAR_TZ }).format(d);
};

/** Today's calendar day in the access timezone. */
export const getTodayCalendarDateKey = () =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: ACCESS_CALENDAR_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

/**
 * Serialise a stored DATE column as a plain calendar day.
 *
 * The API hands the UI "YYYY-MM-DD" so the browser never re-reads a calendar
 * day as an instant (which would shift it by a day west of UTC).
 */
export const toCalendarDateString = (input) => toCalendarDateKey(input);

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
