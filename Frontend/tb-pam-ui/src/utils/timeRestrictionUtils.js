export const emptyTimeRow = { day: "", start: "", end: "" };

const formatTimeDisplay = (time) => {
  const paddedTime = String(time).padStart(4, "0");
  return `${paddedTime.slice(0, 2)}:${paddedTime.slice(2)}`;
};

/** Parse Guacamole restrict-time string into UI rows (`day` holds YYYY-MM-DD). */
export const parseTimeRestrictions = (timeString) => {
  if (!timeString || timeString.trim() === "") {
    return [emptyTimeRow];
  }

  try {
    const entries = timeString.split(",").map((entry) => {
      const trimmedEntry = entry.trim();
      if (!trimmedEntry) return null;

      const match = trimmedEntry.match(/^([^:]+):(\d{4})-(\d{4})$/);
      if (!match) return null;

      const [, prefix, start, end] = match;
      const isDate = /^\d{4}-\d{2}-\d{2}$/.test(prefix);

      return {
        day: isDate ? prefix : "",
        start: formatTimeDisplay(start),
        end: formatTimeDisplay(end),
      };
    }).filter(Boolean);

    return entries.length > 0 ? entries : [emptyTimeRow];
  } catch (error) {
    console.error("Error parsing time restrictions:", error);
    return [emptyTimeRow];
  }
};

export const formatTimeForBackend = (time) => time.replace(":", "");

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

/** Same rules as inline errors in AdditionalLogRestriction — date not required for time-only errors. */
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
