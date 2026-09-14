export const DEFAULT_GROUP_BY = Object.freeze({
  mode: 'none',
  timeBucket: 'week',
  column: null,
});

/** Curated SIEM fields allowed for column group-by. */
export const GROUP_BY_ALLOWED_COLUMNS = Object.freeze([
  '@timestamp',
  'timestamp',
  'message',
  'full_log',
  'title',
  'type',
  'location',
  'host',
  'id',
  'agent.id',
  'agent.name',
  'agent.ip',
  'manager.name',
  'cluster.name',
  'cluster.node',
  'rule.id',
  'rule.level',
  'rule.description',
  'rule.groups',
  'rule.firedtimes',
  'rule.frequency',
  'rule.cve',
  'rule.mitre.id',
  'rule.mitre.tactic',
  'rule.mitre.technique',
  'data.process.pid',
  'data.process.ppid',
  'data.process.name',
  'data.process.cmd',
  'data.process.args',
  'data.process.euser',
  'data.process.ruser',
  'data.process.state',
  'data.uid',
  'data.gid',
  'data.srcuser',
  'data.dstuser',
  'data.audit.uid',
  'data.audit.auid',
  'data.audit.acct',
  'command',
  'data.command',
  'data.audit.command',
  'data.audit.exe',
  'data.audit.execve.a0',
  'data.audit.execve.a1',
  'data.audit.execve.a2',
  'data.audit.execve.a3',
  'data.srcip',
  'data.dstip',
  'data.srcport',
  'data.dstport',
  'data.protocol',
  'data.port.local_ip',
  'data.port.remote_ip',
  'data.port.local_port',
  'data.port.remote_port',
  'data.port.protocol',
  'data.port.process',
  'data.port.pid',
  'data.port.state',
  'data.vulnerability.cve',
  'data.vulnerability.severity',
  'data.vulnerability.title',
  'data.vulnerability.reference',
  'data.vulnerability.status',
  'data.vulnerability.published',
  'data.vulnerability.updated',
  'data.vulnerability.cvss.cvss3.base_score',
  'data.vulnerability.cvss.cvss2.base_score',
  'data.vulnerability.package.name',
  'data.vulnerability.package.version',
  'decoder.name',
  'decoder.parent',
]);

export function createDefaultGroupBy() {
  return {
    mode: 'none',
    timeBucket: 'week',
    column: null,
  };
}

/** Resolve API/query `groupBy` value: `week` | `month` | column key | null. */
export function groupByToQueryValue(groupBy) {
  const gb = groupBy && typeof groupBy === 'object' ? groupBy : createDefaultGroupBy();
  if (gb.mode === 'time') {
    return gb.timeBucket === 'month' ? 'month' : 'week';
  }
  if (gb.mode === 'column' && gb.column) {
    return String(gb.column);
  }
  return null;
}

function parseGroupByValue(raw) {
  if (raw == null || raw === '') return createDefaultGroupBy();
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const mode = String(raw.mode ?? 'none').toLowerCase();
    if (mode === 'time') {
      const bucket = String(raw.timeBucket ?? raw.time_bucket ?? 'week').toLowerCase();
      return {
        mode: 'time',
        timeBucket: bucket === 'month' ? 'month' : 'week',
        column: null,
      };
    }
    if (mode === 'column' && raw.column) {
      return {
        mode: 'column',
        timeBucket: 'week',
        column: String(raw.column),
      };
    }
    return createDefaultGroupBy();
  }

  const value = String(raw).trim();
  if (!value || value.toLowerCase() === 'none') return createDefaultGroupBy();
  if (value.toLowerCase() === 'week' || value.toLowerCase() === 'month') {
    return {
      mode: 'time',
      timeBucket: value.toLowerCase() === 'month' ? 'month' : 'week',
      column: null,
    };
  }
  return {
    mode: 'column',
    timeBucket: 'week',
    column: value,
  };
}

/** Hydrate groupBy from schedule/API row (supports string `groupBy` / `group_by` + legacy fields). */
export function hydrateGroupByFromRow(row) {
  if (!row || typeof row !== 'object') return createDefaultGroupBy();

  const rawGroupBy = row.groupBy ?? row.group_by;
  if (rawGroupBy != null && rawGroupBy !== '') {
    return parseGroupByValue(rawGroupBy);
  }

  const mode = String(row.groupByMode ?? row.group_by_mode ?? 'none').toLowerCase();
  if (mode === 'time') {
    const bucket = String(row.groupByTime ?? row.group_by_time ?? 'week').toLowerCase();
    return {
      mode: 'time',
      timeBucket: bucket === 'month' ? 'month' : 'week',
      column: null,
    };
  }
  if (mode === 'column') {
    const column = row.groupByColumn ?? row.group_by_column ?? null;
    if (column) {
      return {
        mode: 'column',
        timeBucket: 'week',
        column: String(column),
      };
    }
  }

  return createDefaultGroupBy();
}

/** Fields to merge into schedule create/update payloads. Always sends string `groupBy`. */
export function groupByToPayload(groupBy) {
  return { groupBy: groupByToQueryValue(groupBy) || '' };
}

/** Append `groupBy` query param for download endpoints. */
export function appendGroupByQueryParams(queryParams, groupBy) {
  if (!queryParams) return queryParams;
  const value = groupByToQueryValue(groupBy);
  if (value) queryParams.set('groupBy', value);
  return queryParams;
}

/** Drop column group-by if the column was removed from the selection pool. */
export function sanitizeGroupByForColumns(groupBy, columnKeys) {
  const gb = groupBy && typeof groupBy === 'object' ? groupBy : createDefaultGroupBy();
  if (gb.mode !== 'column' || !gb.column) return gb;
  const pool = Array.isArray(columnKeys) ? columnKeys : [];
  if (pool.includes(gb.column)) return gb;
  return createDefaultGroupBy();
}
