export const emptyTimeRow = { day: "", start: "", end: "" };

/** ISO weekday: 1 = Monday … 7 = Sunday (Guacamole restrict-time). */
export const WEEKDAY_OPTIONS = [
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
  { value: "7", label: "Sunday" },
];

export const weekdayLabel = (day) =>
  WEEKDAY_OPTIONS.find((option) => option.value === String(day))?.label ||
  `Day ${day}`;

const formatTimeDisplay = (time) => {
  const paddedTime = String(time).padStart(4, "0");
  return `${paddedTime.slice(0, 2)}:${paddedTime.slice(2)}`;
};

const splitRestrictionEntries = (timeString) =>
  String(timeString)
    .split(/[;,]/)
    .map((entry) => entry.trim())
    .filter(Boolean);

/** Parse Guacamole restrict-time string into UI rows (`day` is "1"–"7"). */
export const parseTimeRestrictions = (timeString) => {
  if (!timeString || String(timeString).trim() === "") {
    return [];
  }

  try {
    const entries = splitRestrictionEntries(timeString)
      .map((trimmedEntry) => {
        const match = trimmedEntry.match(/^([^:]+):(\d{4})-(\d{4})$/);
        if (!match) return null;

        const [, prefix, start, end] = match;
        if (!/^[1-7]$/.test(prefix)) return null;

        return {
          day: prefix,
          start: formatTimeDisplay(start),
          end: formatTimeDisplay(end),
        };
      })
      .filter(Boolean);

    return entries;
  } catch (error) {
    console.error("Error parsing time restrictions:", error);
    return [];
  }
};

export const formatTimeForBackend = (time) => {
  if (!time) return "";
  const [hours = "00", minutes = "00"] = String(time).split(":");
  return `${hours.padStart(2, "0")}${minutes.padStart(2, "0")}`;
};

export const serializeTimeRestrictions = (rows = []) => {
  const entries = filterValidTimeRows(rows).map(
    (row) =>
      `${row.day}:${formatTimeForBackend(row.start)}-${formatTimeForBackend(row.end)}`
  );
  return entries.length > 0 ? entries.join(";") : "";
};

export const formatAccessWindowForBackend = (time) => {
  if (!time) return "";
  const [hours = "00", minutes = "00", seconds = "00"] = String(time).split(":");
  return `${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

export const parseAccessWindowForInput = (time) => {
  if (!time) return "";
  return String(time).slice(0, 5);
};

export const parseDateAttribute = (dateString) => {
  if (!dateString) return "";
  const match = String(dateString).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
};

export const compareTimes = (a, b) => {
  if (!a || !b) return 0;
  return a.localeCompare(b);
};

const toMinutes = (time) => {
  const [hours, minutes] = String(time).split(":").map(Number);
  return hours * 60 + minutes;
};

export const rangesOverlap = (a, b) =>
  toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);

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
  (Array.isArray(rows) ? rows : []).map((row) => {
    if (!row?.start || !row?.end) return row;
    if (compareTimes(row.end, row.start) <= 0) {
      return { ...row, end: "" };
    }
    return row;
  });

export const isIncompleteTimeRow = (row = {}) => {
  const hasAny = Boolean(row.day || row.start || row.end);
  const hasAll = Boolean(row.day && row.start && row.end);
  return hasAny && !hasAll;
};

/** Same rules as inline errors in AdditionalLogRestriction. */
export const getTimeRangeError = (row = {}) => {
  if (!row?.day && !row?.start && !row?.end) return "";

  if (isIncompleteTimeRow(row)) {
    return "Select a day, start time, and end time.";
  }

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

export const getTimeSlotConflicts = (allowedRows = [], deniedRows = []) => {
  const messages = [];
  const allowed = filterValidTimeRows(allowedRows);
  const denied = filterValidTimeRows(deniedRows);

  const collectSelfOverlaps = (rows, kind) => {
    for (let i = 0; i < rows.length; i += 1) {
      for (let j = i + 1; j < rows.length; j += 1) {
        if (rows[i].day === rows[j].day && rangesOverlap(rows[i], rows[j])) {
          messages.push(
            `Overlapping ${kind} times on ${weekdayLabel(rows[i].day)}.`
          );
        }
      }
    }
  };

  collectSelfOverlaps(allowed, "allowed");
  collectSelfOverlaps(denied, "denied");

  allowed.forEach((allowedRow) => {
    denied.forEach((deniedRow) => {
      if (
        allowedRow.day === deniedRow.day &&
        rangesOverlap(allowedRow, deniedRow)
      ) {
        messages.push(
          `Allowed and denied times overlap on ${weekdayLabel(allowedRow.day)}.`
        );
      }
    });
  });

  return [...new Set(messages)];
};

export const getTodayDateKey = () => {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const d = String(today.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** Date input value must be >= minKey (YYYY-MM-DD); returns minKey if value is in the past. */
export const clampDateInputToMin = (value, minKey) => {
  const v = String(value || "").trim();
  const min = String(minKey || "").trim();
  if (!v) return "";
  if (!min) return v;
  return v < min ? min : v;
};

export const sanitizeAccountValidityDates = ({
  validFrom = "",
  validUntil = "",
} = {}) => {
  const today = getTodayDateKey();
  let from = String(validFrom || "").trim();
  let until = String(validUntil || "").trim();

  if (from && from < today) from = "";
  if (until && until < today) until = "";
  const disableMin = from && from > today ? from : today;
  if (until && until < disableMin) until = "";

  return { validFrom: from, validUntil: until };
};

export const getAccountValidityFieldErrors = ({
  validFrom = "",
  validUntil = "",
} = {}) => {
  const errors = {};
  const today = getTodayDateKey();
  const from = String(validFrom || "").trim();
  const until = String(validUntil || "").trim();

  if (!from) {
    errors.validFrom = "Enable account after is required";
  } else if (from < today) {
    errors.validFrom = "Enable account date cannot be before today";
  }

  if (!until) {
    errors.validUntil = "Disable account after is required";
  } else if (until < today) {
    errors.validUntil = "Disable account date cannot be before today";
  } else if (from && until < from) {
    errors.validUntil = "Disable account date must be on or after enable date";
  }

  return errors;
};

export const getAccountValidityError = (restrictions = {}) => {
  const errors = getAccountValidityFieldErrors(restrictions);
  return errors.validFrom || errors.validUntil || "";
};

export const hasTimeRestrictionErrors = (rows = []) =>
  (rows || []).some((row) => Boolean(getTimeRangeError(row)));

export const hasInvalidTimeRow = hasTimeRestrictionErrors;

export const filterValidTimeRows = (rows = []) =>
  rows.filter(
    (row) =>
      row?.day &&
      /^[1-7]$/.test(String(row.day)) &&
      row?.start &&
      row?.end &&
      compareTimes(row.end, row.start) > 0
  );
