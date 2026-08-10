const GUACAMOLE_UUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const START_MATCH_MS = 30_000;

export const isGuacamoleSessionIdentifier = (value) =>
    GUACAMOLE_UUID.test(String(value || '').trim());

const toArray = (data) => {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
        return Object.entries(data).map(([key, value]) => {
            if (value && typeof value === 'object') {
                return { identifier: value.identifier || key, ...value };
            }
            return value;
        });
    }
    return [];
};

export const normalizeActiveConnections = (data) =>
    toArray(data)
        .map((item) => ({
            identifier: item?.identifier ? String(item.identifier) : '',
            username: String(item?.username || '').trim().toLowerCase(),
            connectionId: String(item?.connectionIdentifier ?? item?.connection_id ?? '').trim(),
            remoteHost: String(item?.remoteHost ?? item?.remote_host ?? '').trim(),
            startMs: Number(item?.startDate ?? item?.start_date),
        }))
        .filter((item) => item.identifier && item.username && item.connectionId);

const startedAtMs = (row) => {
    const ts = row?.started_at ?? row?.start_date;
    if (ts == null) return NaN;
    const ms = new Date(ts).getTime();
    return Number.isFinite(ms) ? ms : NaN;
};

const isActiveRow = (row) =>
    String(row?.status || '').toLowerCase() === 'active' || row?.ended_at == null;

const pickActiveMatch = (row, unused) => {
    const username = String(row?.username || '').trim().toLowerCase();
    const connectionId = String(row?.server_id ?? row?.connection_id ?? '').trim();
    if (!username || !connectionId) return -1;

    const candidates = [];
    unused.forEach((active, index) => {
        if (active.username !== username || active.connectionId !== connectionId) return;
        candidates.push({ active, index });
    });
    if (!candidates.length) return -1;
    if (candidates.length === 1) return candidates[0].index;

    const rowHost = String(row?.source_ip || '').trim();
    const hostMatches = rowHost
        ? candidates.filter(({ active }) => !active.remoteHost || active.remoteHost === rowHost)
        : candidates;
    const pool = hostMatches.length ? hostMatches : candidates;
    if (pool.length === 1) return pool[0].index;

    const historyMs = startedAtMs(row);
    let bestIndex = -1;
    let bestDelta = Number.POSITIVE_INFINITY;
    for (const { active, index } of pool) {
        if (!Number.isFinite(historyMs) || !Number.isFinite(active.startMs)) continue;
        const delta = Math.abs(historyMs - active.startMs);
        if (delta > START_MATCH_MS || delta >= bestDelta) continue;
        bestDelta = delta;
        bestIndex = index;
    }
    return bestIndex;
};

/**
 * Overlay Guacamole live-tunnel UUIDs onto history-projected sessions so
 * PATCH /kill-connection can target the same identifier as /activeConnections.
 */
export const attachKillIdentifiers = (rows = [], activeConnections = []) => {
    const unused = [...normalizeActiveConnections(activeConnections)];

    return (Array.isArray(rows) ? rows : []).map((row) => {
        const historyId = row.history_id ?? row.id;
        const base = {
            ...row,
            history_id: historyId,
            identifier: row.identifier ?? null,
            id: historyId,
        };

        if (!isActiveRow(base)) return base;

        const matchIndex = pickActiveMatch(base, unused);
        if (matchIndex < 0) return base;

        const [matched] = unused.splice(matchIndex, 1);
        return {
            ...base,
            identifier: matched.identifier,
            id: matched.identifier,
        };
    });
};
