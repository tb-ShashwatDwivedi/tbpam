export const emptyTimeRow = { day: "", start: "", end: "" };

export const compareTimes = (a, b) => {
  if (!a || !b) return 0;
  return a.localeCompare(b);
};

/** Earliest valid end time: one minute after start. Returns null if none same-day. */
export const getMinEndTime = (start) => {
  if (!start) return undefined;

  const [hours, minutes] = start.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + 1;
  if (totalMinutes >= 24 * 60) return null;

  const nextHours = Math.floor(totalMinutes / 60);
  const nextMinutes = totalMinutes % 60;
  return `${String(nextHours).padStart(2, "0")}:${String(nextMinutes).padStart(2, "0")}`;
};

export const isValidTimeRange = (start, end) =>
  Boolean(start && end && compareTimes(end, start) > 0);

export const sanitizeTimeRows = (rows) =>
  (Array.isArray(rows) && rows.length > 0 ? rows : [emptyTimeRow]).map((row) => {
    if (!row?.start || !row?.end) return row;
    if (compareTimes(row.end, row.start) <= 0) {
      return { ...row, end: "" };
    }
    return row;
  });

/** Same rules as inline errors in AdditionalLogRestriction — no day required. */
export const getTimeRangeError = (row = {}) => {
  if (!row?.start && row?.end) {
    return "Select a from time first.";
  }

  if (row?.start && getMinEndTime(row.start) == null) {
    return "From time is too late — no valid end time on the same day.";
  }

  if (row?.start && row?.end && compareTimes(row.end, row.start) <= 0) {
    return `End time must be later than ${row.start}.`;
  }

  return "";
};

export const hasTimeRestrictionErrors = (rows = []) =>
  (rows || []).some((row) => Boolean(getTimeRangeError(row)));

export const hasInvalidTimeRow = hasTimeRestrictionErrors;

export const filterValidTimeRows = (rows = []) =>
  rows.filter(
    (row) =>
      row?.day &&
      row?.start &&
      row?.end &&
      compareTimes(row.end, row.start) > 0
  );
