import { directAccessConfig } from '../config/directAccessConfig.js';

const RFC3164_TS = /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})/;
const ISO_TS = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/;
const RFC3164_LINE = /^[A-Z][a-z]{2}\s+\d/;

/** IST wall clock in auth.log is stored as faux UTC when offset is 0 — normalize for global sort. */
const WALL_CLOCK_SORT_OFFSET_MIN =
  directAccessConfig.logWallClockUtcOffsetMinutes === 0 ? 330 : 0;

/** Same instant space as linuxSshCollector wallSecond / loginDedupeWallSecond. */
export const sqlLinuxEventInstantForDedupe = (tableAlias = 'e') => {
  if (!WALL_CLOCK_SORT_OFFSET_MIN) {
    return `${tableAlias}.event_time`;
  }
  return `(CASE WHEN TRIM(${tableAlias}.raw_line) ~ '^[A-Z][a-z]{2}\\s'
    THEN ${tableAlias}.event_time - (${WALL_CLOCK_SORT_OFFSET_MIN} * interval '1 minute')
    ELSE ${tableAlias}.event_time END)`;
};

export const linuxWallSecondFromLine = (rawLine, eventTime) => {
  const t = eventTime instanceof Date ? eventTime : new Date(eventTime);
  if (Number.isNaN(t.getTime())) return null;
  const offsetMs = WALL_CLOCK_SORT_OFFSET_MIN * 60 * 1000;
  const ms = isRfc3164AuthLogLine(rawLine) ? t.getTime() : t.getTime() + offsetMs;
  return Math.floor(ms / 1000);
};

export const isRfc3164AuthLogLine = (rawLine) =>
  RFC3164_LINE.test(String(rawLine || '').trim());

/** SQL expression: newest-first across journal (true UTC) and auth.log (RFC3164 wall). */
export const sqlEventTimeSortExpr = (tableAlias = 'd') => {
  if (!WALL_CLOCK_SORT_OFFSET_MIN) {
    return `${tableAlias}.event_time`;
  }
  const mins = WALL_CLOCK_SORT_OFFSET_MIN;
  return `(CASE WHEN TRIM(${tableAlias}.raw_line) ~ '^[A-Z][a-z]{2}\\s'
    THEN ${tableAlias}.event_time - (${mins} * interval '1 minute')
    ELSE ${tableAlias}.event_time END)`;
};

/** Wall-clock text as printed in auth.log / journal (no browser UTC shift). */
export const extractLogTimestampDisplay = (rawLine) => {
  const line = String(rawLine || '').trim();
  const rfc = line.match(RFC3164_TS);
  if (rfc) {
    return rfc[1].replace(/\s+/g, ' ').trim();
  }
  const iso = line.match(ISO_TS);
  if (iso) {
    const full = line.match(/^(\d{4}-\d{2}-\d{2}T[^\s]+)/);
    if (full) {
      const part = full[1];
      if (/[+-]\d{2}:?\d{2}$|Z$/i.test(part)) {
        const d = new Date(part);
        if (!Number.isNaN(d.getTime())) {
          return formatInstantInLogZone(d);
        }
      }
      return iso[1].replace('T', ' ');
    }
  }
  return null;
};

export const formatInstantInLogZone = (instant) => {
  if (!instant) return null;
  const d = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(d.getTime())) return null;
  const tz = directAccessConfig.logTimezone;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().replace('T', ' ').slice(0, 19);
  }
};

export const enrichEventRowTimes = (row) => {
  if (!row) return row;
  const line = String(row.raw_line || '').trim();
  let event_time_display = extractLogTimestampDisplay(line);
  if (
    isRfc3164AuthLogLine(line) &&
    WALL_CLOCK_SORT_OFFSET_MIN &&
    row.event_time
  ) {
    const d = new Date(row.event_time);
    if (!Number.isNaN(d.getTime())) {
      event_time_display = formatInstantInLogZone(
        new Date(d.getTime() - WALL_CLOCK_SORT_OFFSET_MIN * 60 * 1000),
      );
    }
  }
  return {
    ...row,
    event_time_display:
      event_time_display || formatInstantInLogZone(row.event_time) || null,
  };
};

export const getLinuxPullParseOptions = () => ({
  wallClockUtcOffsetMinutes: directAccessConfig.logWallClockUtcOffsetMinutes,
});
