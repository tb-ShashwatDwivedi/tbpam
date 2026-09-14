// Ported from tb-SIEM (getCornExpression.js, scheduleReportCron.js, scheduleReportAgent.js)
// so scheduled reports behave exactly like the SIEM Schedule Reports page.

export function parseCronExpression(cron) {
  const [minute, hour, dayOfMonth, month, dayOfWeek] = cron.split(' ');
  if (minute !== '*' && hour === '*' && dayOfMonth === '*' && month === '*' && dayOfWeek === '*') {
    return { frequency: 'hourly', time: `00:${minute.padStart(2, '0')}` };
  }
  if (minute !== '*' && hour !== '*' && dayOfMonth === '*' && month === '*' && dayOfWeek === '*') {
    return { frequency: 'daily', time: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}` };
  }
  if (minute !== '*' && hour !== '*' && dayOfMonth === '*' && month === '*' && dayOfWeek !== '*') {
    return { frequency: 'weekly', time: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`, dayOfWeek };
  }
  if (minute !== '*' && hour !== '*' && dayOfMonth !== '*' && month === '*' && dayOfWeek === '*') {
    return { frequency: 'monthly', time: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`, dayOfMonth };
  }
  return { frequency: 'custom', time: cron };
}

const DOW_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatHm12(hourStr, minuteStr) {
  const hour = parseInt(hourStr, 10);
  const min = parseInt(minuteStr, 10);
  if (Number.isNaN(hour) || Number.isNaN(min)) return null;
  const p = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  return `${h12}:${String(min).padStart(2, '0')} ${p}`;
}

/** Human-readable schedule label; tooltip can still show raw `cron`. */
export function formatCronScheduleDisplay(cron) {
  if (!cron || typeof cron !== 'string') return '-';
  const trimmed = cron.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length < 5) return trimmed || '-';

  const [minute, hour, dayOfMonth, , dayOfWeek] = parts;
  const parsed = parseCronExpression(trimmed);

  if (parsed.frequency === 'hourly') {
    return `Every hour at :${minute.padStart(2, '0')}`;
  }
  if (parsed.frequency === 'daily') {
    const t = formatHm12(hour, minute);
    return t ? `Daily at ${t}` : trimmed;
  }
  if (parsed.frequency === 'weekly') {
    const t = formatHm12(hour, minute);
    const n = parseInt(dayOfWeek, 10);
    const dayName = n >= 0 && n <= 6 ? DOW_LABELS[n] : `day ${dayOfWeek}`;
    return t ? `Weekly on ${dayName} at ${t}` : trimmed;
  }
  if (parsed.frequency === 'monthly') {
    const t = formatHm12(hour, minute);
    return t ? `Monthly on day ${dayOfMonth} at ${t}` : trimmed;
  }
  return trimmed;
}

/**
 * Inverse of buildCronExpression (reportsConfig): map stored cron to UI schedule fields.
 * Only recognises presets from that builder (daily / weekly Sun / monthly 1st);
 * anything else is `custom` with `customCron` set to the full expression.
 */
export function scheduleFormFromCronExpression(cronExpression) {
  const cron = String(cronExpression ?? '').trim();
  if (!cron) {
    return { frequency: 'daily', executionTime: '', customCron: '' };
  }

  const parts = cron.split(/\s+/).filter(Boolean);
  if (parts.length < 5) {
    return { frequency: 'custom', executionTime: '', customCron: cron };
  }

  const [minuteStr, hourStr, dom, month, dow] = parts;

  const minute = Number(minuteStr);
  const hour = Number(hourStr);
  const isClock =
    Number.isFinite(minute)
    && Number.isFinite(hour)
    && minute >= 0
    && minute <= 59
    && hour >= 0
    && hour <= 23
    && /^\d+$/.test(String(minuteStr))
    && /^\d+$/.test(String(hourStr));

  const executionTime = isClock
    ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    : '';

  // Daily: m H * * *
  if (isClock && dom === '*' && month === '*' && dow === '*') {
    return { frequency: 'daily', executionTime, customCron: '' };
  }
  // Weekly (Sunday only, matches buildCronExpression): m H * * 0
  if (isClock && dom === '*' && month === '*' && dow === '0') {
    return { frequency: 'weekly', executionTime, customCron: '' };
  }
  // Monthly (1st only): m H 1 * *
  if (isClock && dom === '1' && month === '*' && dow === '*') {
    return { frequency: 'monthly', executionTime, customCron: '' };
  }

  return { frequency: 'custom', executionTime: '', customCron: cron };
}

export function getExecutionTimeFromCron(cronExpression) {
  const cron = String(cronExpression || '').trim();
  const parts = cron.split(/\s+/);
  if (parts.length < 2) return '';
  const minute = Number(parts[0]);
  const hour = Number(parts[1]);
  if (!Number.isFinite(minute) || !Number.isFinite(hour)) return '';
  if (minute < 0 || minute > 59 || hour < 0 || hour > 23) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * SIEM scheduled reports often encode the agent filter only in `search`:
 *   agent.id = "002"
 * (matches the formatted query set by handleAgentIdChange.)
 */
export function parseAgentIdFromScheduleSearch(search) {
  const s = String(search ?? '').trim();
  if (!s) return '';
  const doubleQuoted = s.match(/agent\.id\s*=\s*"([^"]*)"/i);
  if (doubleQuoted) return doubleQuoted[1].trim();
  const singleQuoted = s.match(/agent\.id\s*=\s*'([^']*)'/i);
  if (singleQuoted) return singleQuoted[1].trim();
  return '';
}

/** Prefer API fields; fall back to parsing `search`. */
export function getAgentIdFromScheduleRow(row) {
  if (!row || typeof row !== 'object') return '';
  const raw = row.agent_id ?? row.agentId;
  if (raw !== null && raw !== undefined && raw !== '') return String(raw);
  return parseAgentIdFromScheduleSearch(row.search) || '';
}
