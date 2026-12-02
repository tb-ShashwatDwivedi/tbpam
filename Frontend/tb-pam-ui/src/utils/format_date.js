`import { PAM_ACCESS_TIMEZONE } from '../constants/constants';

export const formatDate = (date, convertToIST = false) => {
  if (!date) return "-";

  const iso = String(date)
    .replace(/\//g, "-")
    .replace(" ", "T")
    .replace(" +", "+");

  let dateObj = new Date(iso);
  if (isNaN(dateObj.getTime())) return "-";

  if (convertToIST) {
    // backend value is 11h behind real IST (5h30m + 5h30m)
    dateObj = new Date(dateObj.getTime() + 11 * 60 * 60 * 1000);
  }

  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC", // don't let the browser shift it again
  })
    .format(dateObj)
    .replace(",", "");
};

/**
 * Format an instant in the PAM access calendar timezone (e.g. Asia/Kolkata).
 *
 * Timestamps that arrive as true instants are shown as the wall clock of the
 * calendar the product runs in — the same clock the schedule was configured
 * with — instead of a raw UTC string.
 */
export const formatAccessDateTime = (date) => {
  if (!date) return "-";

  const iso = String(date)
    .replace(/\//g, "-")
    .replace(" ", "T")
    .replace(" +", "+");

  const dateObj = new Date(iso);
  if (isNaN(dateObj.getTime())) return "-";

  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: PAM_ACCESS_TIMEZONE,
  })
    .format(dateObj)
    .replace(",", "");
};
`