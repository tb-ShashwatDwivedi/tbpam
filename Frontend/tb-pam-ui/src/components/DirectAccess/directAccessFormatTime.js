/** Prefer server-provided log wall clock; never shift RFC3164 via browser local TZ. */
export const formatDirectAccessEventTime = (row) => {
  if (row?.event_time_display) {
    return row.event_time_display;
  }
  const t = row?.event_time;
  if (!t) return '—';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { hour12: false });
};
