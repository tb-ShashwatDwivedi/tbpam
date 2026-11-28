import { query, queryCybersio } from '../config/db.js';
import { script } from '../constants/Scripts.js';
import { paginationHelper } from '../helpers/serviceHelper.js';
import { notificationService } from './notificationService.js';
import { getHelperFunction } from '../helpers/apiHelperFunction.js';
import { BACKEND_API } from '../constants/backend_api.js';
import {
    attachKillIdentifiers,
    isGuacamoleSessionIdentifier,
    normalizeActiveConnections,
} from '../helpers/sessionKillIdentifier.js';
import { getTodayCalendarDateKey } from '../helpers/assetRequestDateUtils.js';

/**
 * Analytics service — Privileged Session Anomaly Detection.
 *
 * Consolidates the whole module: dashboard KPIs, projected FRS entities
 * (privileged_users / target_servers / user_server_access / sessions over
 * Guacamole + enrichment tables), anomalies triage, anomaly configuration,
 * the detection engine, and the background scheduler.
 *
 * Only `anomalies` and `anomaly_config` are physical writable tables; the FRS
 * entities are projected at query time (see Scripts.js ANALYTICS_* queries).
 * MFA status comes from Cybersio API Gateway DB (`users.totp_enabled`).
 */
export const analyticsService = {};

// ── validation sets ───────────────────────────────────────────────────────────
const VALID_SEVERITY = ['low', 'medium', 'high', 'critical'];
const VALID_STATUS = ['open', 'acknowledged', 'resolved', 'action_taken'];
const VALID_ACTION = [
    'alert_only', 'require_mfa', 'block_connection',
    'terminate_session', 'suspend_account',
];
const VALID_USER_STATUS = ['active', 'suspended', 'locked'];
const HIGH_RISK_SESSION_THRESHOLD = 50;
const L4_CLEARANCE_THRESHOLD = 4;

const ok = (message, data, extra = {}) => ({ status: 200, success: true, message, data, ...extra });
const err = (status, message) => ({ status, success: false, message });

/**
 * Load MFA map from Cybersio Gateway DB: username (lowercased) → totp_enabled.
 * Returns an empty Map on failure so Guacamole projections still work.
 */
const fetchCybersioMfaByUsername = async () => {
    try {
        const res = await queryCybersio(script.CYBERSIO_MFA_BY_USERNAME);
        const map = new Map();
        for (const row of res.rows || []) {
            if (!row?.username) continue;
            map.set(String(row.username).toLowerCase(), !!row.totp_enabled);
        }
        return map;
    } catch (error) {
        console.error('[Analytics] Cybersio MFA lookup failed:', error.message);
        return new Map();
    }
};

const applyCybersioMfa = (user, mfaMap) => ({
    ...user,
    mfa_enabled: mfaMap.get(String(user?.username || '').toLowerCase()) === true,
});

const countMfaAmongUsers = (users, mfaMap) =>
    (users || []).reduce((n, u) => (
        mfaMap.get(String(u?.username || '').toLowerCase()) === true ? n + 1 : n
    ), 0);

const fetchGuacamoleActiveConnections = async (token) => {
    if (!token) return [];
    try {
        const res = await getHelperFunction({ url: BACKEND_API.ACTIVE_CONNECTIONS, token });
        if (res?.status !== 200) return [];
        return res.data;
    } catch (error) {
        console.error('[Analytics] activeConnections lookup failed:', error.message);
        return [];
    }
};

const withKillIdentifiers = async (rows, token) => {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length || !token) {
        return attachKillIdentifiers(list, []);
    }
    const hasActive = list.some((row) => (
        String(row?.status || '').toLowerCase() === 'active' || row?.ended_at == null
    ));
    if (!hasActive) return attachKillIdentifiers(list, []);
    const active = await fetchGuacamoleActiveConnections(token);
    return attachKillIdentifiers(list, active);
};

// ═══════════════════════════════════════════════════════════════════════════
// DASHBOARD / OVERVIEW (FR-DASH-01/02)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.overview = async () => {
    try {
        const [
            activeSessions, activeUsers, totalServers, totalUsers,
            avgRisk, openAnoms, criticalAnoms,
            byType, bySeverity, hourly, recent, privilegedUsers, mfaMap,
        ] = await Promise.all([
            query(script.ANALYTICS_KPI_ACTIVE_SESSIONS),
            query(script.ANALYTICS_KPI_ACTIVE_USERS),
            query(script.ANALYTICS_KPI_TOTAL_SERVERS),
            query(script.ANALYTICS_KPI_TOTAL_USERS),
            query(script.ANALYTICS_KPI_AVG_ACTIVE_RISK),
            query(script.ANALYTICS_KPI_OPEN_ANOMALIES),
            query(script.ANALYTICS_KPI_CRITICAL_ANOMALIES),
            query(script.ANALYTICS_CHART_ANOMALIES_BY_TYPE),
            query(script.ANALYTICS_CHART_ANOMALIES_BY_SEVERITY),
            query(script.ANALYTICS_CHART_SESSIONS_HOURLY_24H),
            query(script.ANALYTICS_RECENT_ANOMALIES, [5]),
            query(script.ANALYTICS_LIST_PRIVILEGED_USERS),
            fetchCybersioMfaByUsername(),
        ]);

        const totalUserCount = totalUsers.rows[0]?.count || 0;
        const mfaCount = countMfaAmongUsers(privilegedUsers.rows || [], mfaMap);
        const mfaCoverage = totalUserCount > 0 ? Math.round((mfaCount / totalUserCount) * 100) : 0;

        const toMap = (rows, key) => rows.reduce((acc, r) => { acc[r[key]] = r.count; return acc; }, {});

        const hourlyMap = (hourly.rows || []).reduce((acc, r) => {
            acc[typeof r.hour_epoch === 'number' ? r.hour_epoch : parseInt(r.hour_epoch, 10)] = r.count;
            return acc;
        }, {});
        const sessionsOverTime = [];
        const endHour = Math.floor(Date.now() / 3600000) * 3600;
        for (let h = endHour - 23 * 3600; h <= endHour; h += 3600) {
            sessionsOverTime.push({ hour: new Date(h * 1000).toISOString(), count: hourlyMap[h] || 0 });
        }

        return ok('Dashboard overview fetched successfully', {
            kpis: {
                active_sessions: activeSessions.rows[0]?.count || 0,
                open_anomalies: openAnoms.rows[0]?.count || 0,
                critical_anomalies: criticalAnoms.rows[0]?.count || 0,
                active_users: activeUsers.rows[0]?.count || 0,
                total_servers: totalServers.rows[0]?.count || 0,
                total_users: totalUserCount,
                avg_session_risk: avgRisk.rows[0]?.avg_risk || 0,
                mfa_coverage_pct: mfaCoverage,
            },
            charts: {
                anomalies_by_type: toMap(byType.rows, 'type'),
                anomalies_by_severity: toMap(bySeverity.rows, 'severity'),
                sessions_over_time: sessionsOverTime,
            },
            recent_anomalies: recent.rows || [],
        });
    } catch (error) {
        console.error('[Analytics] overview error:', error.message);
        return err(500, `Failed to fetch overview: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// PRIVILEGED USERS (FR-USER-01/02/03)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listUsers = async ({ page = 0, limit = 20, search = '', status, role } = {}) => {
    try {
        const [res, mfaMap] = await Promise.all([
            query(script.ANALYTICS_LIST_PRIVILEGED_USERS),
            fetchCybersioMfaByUsername(),
        ]);
        let rows = (res.rows || []).map((u) => applyCybersioMfa(u, mfaMap));
        if (status) rows = rows.filter((u) => u.status === status);
        if (role) rows = rows.filter((u) => (u.role || '').toLowerCase() === String(role).toLowerCase());

        const result = paginationHelper({
            data: rows, page: parseInt(page, 10) || 0, limit: parseInt(limit, 10) || 20,
            search, searchable: ['username', 'display_name', 'email'],
        });
        return ok('Privileged users fetched successfully', result.data, { pagination: result.pagination });
    } catch (error) {
        console.error('[Analytics] listUsers error:', error.message);
        return err(500, `Failed to fetch users: ${error.message}`);
    }
};

analyticsService.getUser = async (id, token) => {
    try {
        const [userRes, mfaMap] = await Promise.all([
            query(script.ANALYTICS_GET_PRIVILEGED_USER_BY_ID, [id]),
            fetchCybersioMfaByUsername(),
        ]);
        if (!userRes.rows.length) return err(404, 'User not found');

        const [access, sessions, anomalies] = await Promise.all([
            query(script.ANALYTICS_LIST_ACCESS_FOR_USER, [id]),
            query(`${script.ANALYTICS_LIST_SESSIONS} AND h.user_id = $1 ORDER BY h.start_date DESC LIMIT 50`, [id]),
            query(`SELECT * FROM anomalies WHERE user_id = $1 ORDER BY detected_at DESC LIMIT 50`, [id]),
        ]);
        return ok('User fetched successfully', {
            ...applyCybersioMfa(userRes.rows[0], mfaMap),
            assigned_servers: access.rows || [],
            sessions: await withKillIdentifiers(sessions.rows || [], token),
            anomalies: anomalies.rows || [],
        });
    } catch (error) {
        console.error('[Analytics] getUser error:', error.message);
        return err(500, `Failed to fetch user: ${error.message}`);
    }
};

analyticsService.updateUserProfile = async (id, { clearance_level, role, status } = {}) => {
    try {
        if (status && !VALID_USER_STATUS.includes(status)) {
            return err(400, `Invalid status. Allowed: ${VALID_USER_STATUS.join(', ')}`);
        }
        const res = await query(
            script.ANALYTICS_UPSERT_USER_PROFILE,
            [id, clearance_level ?? null, role ?? null, status ?? null],
            { isWrite: true }
        );
        return ok('User profile updated successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] updateUserProfile error:', error.message);
        return err(500, `Failed to update user profile: ${error.message}`);
    }
};

analyticsService.setUserStatus = async (id, status) => {
    try {
        if (!VALID_USER_STATUS.includes(status)) return err(400, 'Invalid status');
        const res = await query(script.ANALYTICS_SET_USER_STATUS, [id, status], { isWrite: true });
        return ok(`User ${status}`, res.rows[0]);
    } catch (error) {
        console.error('[Analytics] setUserStatus error:', error.message);
        return err(500, `Failed to set status: ${error.message}`);
    }
};

analyticsService.userStats = async () => {
    try {
        const [res, usersRes, mfaMap] = await Promise.all([
            query(script.ANALYTICS_USER_STATS, [L4_CLEARANCE_THRESHOLD]),
            query(script.ANALYTICS_LIST_PRIVILEGED_USERS),
            fetchCybersioMfaByUsername(),
        ]);
        const row = res.rows[0] || {};
        return ok('User stats fetched successfully', {
            total_accounts: row.total_accounts || 0,
            active_accounts: row.active_accounts || 0,
            mfa_enabled: countMfaAmongUsers(usersRes.rows || [], mfaMap),
            l4_plus_clearance: row.l4_plus_clearance || 0,
            clearance_threshold: L4_CLEARANCE_THRESHOLD,
        });
    } catch (error) {
        console.error('[Analytics] userStats error:', error.message);
        return err(500, `Failed to fetch user stats: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// TARGET SERVERS (FR-SRV-01/02)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listServers = async ({ page = 0, limit = 20, search = '', environment, criticality } = {}) => {
    try {
        const res = await query(script.ANALYTICS_LIST_TARGET_SERVERS);
        let rows = res.rows || [];
        if (environment) rows = rows.filter((s) => s.environment === environment);
        if (criticality) rows = rows.filter((s) => s.criticality === criticality);

        const result = paginationHelper({
            data: rows, page: parseInt(page, 10) || 0, limit: parseInt(limit, 10) || 20,
            search, searchable: ['hostname', 'ip_address'],
        });
        return ok('Target servers fetched successfully', result.data, { pagination: result.pagination });
    } catch (error) {
        console.error('[Analytics] listServers error:', error.message);
        return err(500, `Failed to fetch servers: ${error.message}`);
    }
};

analyticsService.getServer = async (id) => {
    try {
        const res = await query(script.ANALYTICS_GET_TARGET_SERVER_BY_ID, [id]);
        if (!res.rows.length) return err(404, 'Server not found');
        return ok('Server fetched successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] getServer error:', error.message);
        return err(500, `Failed to fetch server: ${error.message}`);
    }
};

analyticsService.updateServerProfile = async (id, { environment, criticality, os, owner_team } = {}) => {
    try {
        const res = await query(
            script.ANALYTICS_UPSERT_SERVER_PROFILE,
            [id, environment ?? null, criticality ?? null, os ?? null, owner_team ?? null],
            { isWrite: true }
        );
        return ok('Server profile updated successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] updateServerProfile error:', error.message);
        return err(500, `Failed to update server profile: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// USER–SERVER ACCESS (FR-ACC-01/04)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listAccess = async ({ page = 0, limit = 20, search = '' } = {}) => {
    try {
        const res = await query(script.ANALYTICS_LIST_USER_SERVER_ACCESS);
        const result = paginationHelper({
            data: res.rows || [], page: parseInt(page, 10) || 0, limit: parseInt(limit, 10) || 20,
            search, searchable: ['username', 'hostname'],
        });
        return ok('Access grants fetched successfully', result.data, { pagination: result.pagination });
    } catch (error) {
        console.error('[Analytics] listAccess error:', error.message);
        return err(500, `Failed to fetch access grants: ${error.message}`);
    }
};

analyticsService.listAccessForUser = async (userId) => {
    try {
        const res = await query(script.ANALYTICS_LIST_ACCESS_FOR_USER, [userId]);
        return ok('Access grants fetched successfully', res.rows || []);
    } catch (error) {
        console.error('[Analytics] listAccessForUser error:', error.message);
        return err(500, `Failed to fetch access grants: ${error.message}`);
    }
};

analyticsService.hasAccess = async (userId, connectionId) => {
    try {
        const res = await query(script.ANALYTICS_HAS_ACCESS, [userId, connectionId]);
        return res.rows.length > 0;
    } catch (error) {
        console.error('[Analytics] hasAccess error:', error.message);
        return false;
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// SESSIONS (FR-SES-04/05/06)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listSessions = async ({
    page = 0, limit = 20, status, user_id, server_id, protocol, from, to, search, token,
} = {}) => {
    try {
        const conditions = [];
        const values = [];
        let idx = 1;
        if (user_id) { conditions.push(`h.user_id = $${idx++}`); values.push(parseInt(user_id, 10)); }
        if (server_id) { conditions.push(`h.connection_id = $${idx++}`); values.push(parseInt(server_id, 10)); }
        if (protocol) { conditions.push(`gc.protocol = $${idx++}`); values.push(protocol); }
        if (status === 'active') conditions.push(`h.end_date IS NULL`);
        // UI filter chip uses `ended`; treat it like completed/terminated (closed sessions).
        if (status === 'completed' || status === 'terminated' || status === 'ended') {
            conditions.push(`h.end_date IS NOT NULL`);
        }
        if (from) { conditions.push(`h.start_date >= $${idx++}`); values.push(from); }
        if (to) { conditions.push(`h.start_date <= $${idx++}`); values.push(to); }
        if (search) {
            conditions.push(`(
                h.username ILIKE $${idx}
                OR h.connection_name ILIKE $${idx}
                OR gc.protocol ILIKE $${idx}
                OR h.remote_host ILIKE $${idx}
                OR COALESCE(sm.source_device, '') ILIKE $${idx}
                OR h.history_id::text ILIKE $${idx}

            )`);
            values.push(`%${search}%`);
            idx++;
        }

        const filterClause = conditions.length ? conditions.join(' AND ') : '';
        const listWhere = filterClause ? `AND ${filterClause}` : '';
        const countWhere = filterClause ? `WHERE ${filterClause}` : '';
        const pageNum = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 20, 100);
        const offset = pageNum * pageLimit;

        const listSql = `${script.ANALYTICS_LIST_SESSIONS} ${listWhere} ORDER BY h.start_date DESC LIMIT $${idx++} OFFSET $${idx}`;
        
        const res = await query(listSql, [...values, pageLimit, offset]);
        const countRes = await query(`${script.ANALYTICS_SESSIONS_COUNT_BASE} ${countWhere}`, values);
        const total = countRes.rows[0]?.total || 0;
        const rows = await withKillIdentifiers(res.rows || [], token);

        return ok('Sessions fetched successfully', rows, {
            pagination: {
                totalRecords: total,
                totalPages: Math.ceil(total / pageLimit),
                currentPage: pageNum,
                limit: pageLimit,
                hasNextPage: (pageNum + 1) * pageLimit < total,
                hasPreviousPage: pageNum > 0,
            },
        });
    } catch (error) {
        console.error('[Analytics] listSessions error:', error.message);
        return err(500, `Failed to fetch sessions: ${error.message}`);
    }
};

analyticsService.listActiveSessions = async (token) => {
    try {
        const res = await query(`${script.ANALYTICS_LIST_SESSIONS} AND h.end_date IS NULL ORDER BY h.start_date DESC`);
        const rows = await withKillIdentifiers(res.rows || [], token);
        return ok('Active sessions fetched successfully', rows);
    } catch (error) {
        console.error('[Analytics] listActiveSessions error:', error.message);
        return err(500, `Failed to fetch active sessions: ${error.message}`);
    }
};

analyticsService.sessionStats = async () => {
    try {
        const res = await query(script.ANALYTICS_SESSION_STATS, [HIGH_RISK_SESSION_THRESHOLD]);
        const row = res.rows[0] || {};
        return ok('Session stats fetched successfully', {
            active_sessions: row.active_sessions || 0,
            high_risk_sessions: row.high_risk_sessions || 0,
            avg_risk_score: row.avg_risk_score || 0,
            protocols: row.protocols || 0,
            high_risk_threshold: HIGH_RISK_SESSION_THRESHOLD,
        });
    } catch (error) {
        console.error('[Analytics] sessionStats error:', error.message);
        return err(500, `Failed to fetch session stats: ${error.message}`);
    }
};

analyticsService.getSession = async (id, token) => {
    try {
        if (isGuacamoleSessionIdentifier(id)) {
            const active = await fetchGuacamoleActiveConnections(token);
            const found = normalizeActiveConnections(active)
                .find((item) => item.identifier === String(id));
            if (!found) return err(404, 'Session not found');

            const connectionId = parseInt(found.connectionId, 10);
            const historyRes = Number.isFinite(connectionId)
                ? await query(
                    `${script.ANALYTICS_LIST_SESSIONS}
                     AND h.end_date IS NULL
                       AND LOWER(h.username) = $1
                       AND h.connection_id = $2
                     ORDER BY h.start_date DESC
                     LIMIT 5`,
                    [found.username, connectionId],
                )
                : { rows: [] };
            const enriched = attachKillIdentifiers(historyRes.rows || [], active);
            const row = enriched.find((item) => item.identifier === String(id)) || enriched[0];
            if (!row) {
                return ok('Session fetched successfully', {
                    id: found.identifier,
                    identifier: found.identifier,
                    history_id: null,
                    username: found.username,
                    server_id: Number(found.connectionId) || found.connectionId,
                    source_ip: found.remoteHost || null,
                    started_at: Number.isFinite(found.startMs)
                        ? new Date(found.startMs).toISOString()
                        : null,
                    ended_at: null,
                    status: 'active',
                });
            }
            return ok('Session fetched successfully', row);
        }

        const res = await query(`${script.ANALYTICS_LIST_SESSIONS} AND h.history_id = $1`, [id]);
        if (!res.rows.length) return err(404, 'Session not found');
        const [row] = await withKillIdentifiers(res.rows, token);
        return ok('Session fetched successfully', row);
    } catch (error) {
        console.error('[Analytics] getSession error:', error.message);
        return err(500, `Failed to fetch session: ${error.message}`);
    }
};

analyticsService.recordReconnect = async (sessionId) => {
    try {
        const res = await query(script.ANALYTICS_RECORD_RECONNECT, [String(sessionId)], { isWrite: true });
        return ok('Reconnect recorded', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] recordReconnect error:', error.message);
        return err(500, `Failed to record reconnect: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// ANOMALIES — SOC TRIAGE (FR-TRI-01..04)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listAnomalies = async ({
    page = 0, limit = 20, status, severity, type,
    user_id, from, to, interval, search, sort = 'detected_at', order = 'desc',
} = {}) => {
    try {
        const conditions = [];
        const values = [];
        let idx = 1;
        if (status) { conditions.push(`status = $${idx++}`); values.push(status); }
        if (severity) { conditions.push(`severity = $${idx++}`); values.push(severity); }
        if (type) { conditions.push(`type = $${idx++}`); values.push(type); }
        if (user_id) { conditions.push(`user_id = $${idx++}`); values.push(parseInt(user_id, 10)); }
        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        if (interval && intervalMap[interval]) {
            conditions.push(`detected_at >= NOW() - ($${idx++})::interval`);
            values.push(intervalMap[interval]);
        }
        if (from) { conditions.push(`detected_at >= $${idx++}`); values.push(from); }
        if (to) { conditions.push(`detected_at <= $${idx++}`); values.push(to); }
        if (search) {
            conditions.push(`(description ILIKE $${idx} OR username ILIKE $${idx} OR type ILIKE $${idx})`);
            values.push(`%${search}%`);
            idx++;
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const sortCol = ['detected_at', 'severity', 'status', 'type'].includes(sort) ? sort : 'detected_at';
        const sortDir = String(order).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

        const pageNum = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 20, 100);
        const offset = pageNum * pageLimit;

        const listSql = `SELECT * FROM anomalies ${where} ORDER BY ${sortCol} ${sortDir} LIMIT $${idx++} OFFSET $${idx}`;
        const res = await query(listSql, [...values, pageLimit, offset]);
        const countRes = await query(`SELECT COUNT(*)::int AS total FROM anomalies ${where}`, values);
        const total = countRes.rows[0]?.total || 0;

        return ok('Anomalies fetched successfully', res.rows || [], {
            pagination: {
                totalRecords: total,
                totalPages: Math.ceil(total / pageLimit),
                currentPage: pageNum,
                limit: pageLimit,
                hasNextPage: (pageNum + 1) * pageLimit < total,
                hasPreviousPage: pageNum > 0,
            },
        });
    } catch (error) {
        console.error('[Analytics] listAnomalies error:', error.message);
        return err(500, `Failed to fetch anomalies: ${error.message}`);
    }
};

analyticsService.getAnomaly = async (id) => {
    try {
        const res = await query(`SELECT * FROM anomalies WHERE id = $1`, [id]);
        if (!res.rows.length) return err(404, 'Anomaly not found');
        return ok('Anomaly fetched successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] getAnomaly error:', error.message);
        return err(500, `Failed to fetch anomaly: ${error.message}`);
    }
};

analyticsService.updateAnomalyStatus = async (id, status) => {
    try {
        if (!VALID_STATUS.includes(status)) {
            return err(400, `Invalid status. Allowed: ${VALID_STATUS.join(', ')}`);
        }
        const resolved = (status === 'resolved' || status === 'action_taken');
        const res = await query(
            `UPDATE anomalies
             SET status = $1,
                 resolved_at = CASE WHEN $2 THEN now() ELSE resolved_at END
             WHERE id = $3 RETURNING *`,
            [status, resolved, id],
            { isWrite: true }
        );
        if (!res.rows.length) return err(404, 'Anomaly not found');

        const row = res.rows[0];
        if (row.session_id) {
            await query(
                script.ANALYTICS_RECOMPUTE_SESSION_RISK,
                [row.session_id, row.connection_id, row.username],
                { isWrite: true }
            ).catch(() => {});
        }
        return ok('Anomaly status updated successfully', row);
    } catch (error) {
        console.error('[Analytics] updateAnomalyStatus error:', error.message);
        return err(500, `Failed to update anomaly: ${error.message}`);
    }
};

analyticsService.takeAnomalyAction = async (id) => {
    try {
        const found = await query(`SELECT * FROM anomalies WHERE id = $1`, [id]);
        if (!found.rows.length) return err(404, 'Anomaly not found');

        const actionResult = await analyticsService.enforceForAnomaly(found.rows[0]);
        const res = await query(
            `UPDATE anomalies
             SET status = 'action_taken',
                 action_taken = COALESCE($1, action_taken),
                 resolved_at = now()
             WHERE id = $2 RETURNING *`,
            [actionResult?.action || null, id],
            { isWrite: true }
        );
        return ok(`Action executed: ${actionResult?.message || 'done'}`, res.rows[0]);
    } catch (error) {
        console.error('[Analytics] takeAnomalyAction error:', error.message);
        return err(500, `Failed to take action: ${error.message}`);
    }
};

analyticsService.anomalyStats = async ({ interval } = {}) => {
    try {
        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        const timeFilter = interval && intervalMap[interval]
            ? `WHERE detected_at >= NOW() - INTERVAL '${intervalMap[interval]}'`
            : '';
        const openTimeFilter = interval && intervalMap[interval]
            ? `WHERE status = 'open' AND detected_at >= NOW() - INTERVAL '${intervalMap[interval]}'`
            : `WHERE status = 'open'`;

        const [byType, byStatus, bySeverity, byStatusOpenAndType] = await Promise.all([
            query(`SELECT type, COUNT(*)::int AS count FROM anomalies ${timeFilter} GROUP BY type`),
            query(`SELECT status, COUNT(*)::int AS count FROM anomalies ${timeFilter} GROUP BY status`),
            query(`SELECT severity, COUNT(*)::int AS count FROM anomalies ${timeFilter} GROUP BY severity`),
            query(`SELECT count(status), type FROM anomalies a ${openTimeFilter} GROUP BY type`),
        ]);
        const toMap = (rows, key) => rows.reduce((acc, r) => { acc[r[key]] = r.count; return acc; }, {});
        return ok('Anomaly stats fetched successfully', {
            by_type: toMap(byType.rows, 'type'),
            by_status: toMap(byStatus.rows, 'status'),
            by_severity: toMap(bySeverity.rows, 'severity'),
            by_status_open_and_type: toMap(byStatusOpenAndType.rows, 'type'),
        });
    } catch (error) {
        console.error('[Analytics] anomalyStats error:', error.message);
        return err(500, `Failed to fetch anomaly stats: ${error.message}`);
    }
};

analyticsService.exportAnomalies = async ({
    interval = '1d', status, severity, type, search,
} = {}) => {
    try {
        const conditions = [];
        const values = [];
        let idx = 1;

        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        if (interval && intervalMap[interval]) {
            conditions.push(`detected_at >= NOW() - ($${idx++})::interval`);
            values.push(intervalMap[interval]);
        }
        if (status) { conditions.push(`status = $${idx++}`); values.push(status); }
        if (severity) { conditions.push(`severity = $${idx++}`); values.push(severity); }
        if (type) { conditions.push(`type = $${idx++}`); values.push(type); }
        if (search) {
            conditions.push(`(description ILIKE $${idx} OR username ILIKE $${idx} OR type ILIKE $${idx})`);
            values.push(`%${search}%`);
            idx++;
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const res = await query(
            `SELECT id, type, severity, status, username, description, detected_at, resolved_at, action_taken
             FROM anomalies ${where} ORDER BY detected_at DESC`,
            values
        );

        return ok('Anomalies exported successfully', res.rows || []);
    } catch (error) {
        console.error('[Analytics] exportAnomalies error:', error.message);
        return err(500, `Failed to export anomalies: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// ANOMALY CONFIGURATION (FR-CFG-01/02/03)
// ═══════════════════════════════════════════════════════════════════════════
analyticsService.listConfig = async () => {
    try {
        const res = await query(`SELECT * FROM anomaly_config ORDER BY label ASC`);
        return ok('Anomaly configuration fetched successfully', res.rows || []);
    } catch (error) {
        console.error('[Analytics] listConfig error:', error.message);
        return err(500, `Failed to fetch anomaly config: ${error.message}`);
    }
};

analyticsService.getConfig = async (type) => {
    try {
        const res = await query(`SELECT * FROM anomaly_config WHERE type = $1`, [type]);
        if (!res.rows.length) return err(404, 'Anomaly config not found');
        return ok('Anomaly configuration fetched successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] getConfig error:', error.message);
        return err(500, `Failed to fetch anomaly config: ${error.message}`);
    }
};

analyticsService.updateConfig = async (type, body = {}) => {
    try {
        if (body.severity && !VALID_SEVERITY.includes(body.severity)) {
            return err(400, `Invalid severity. Allowed: ${VALID_SEVERITY.join(', ')}`);
        }
        if (body.auto_action && !VALID_ACTION.includes(body.auto_action)) {
            return err(400, `Invalid auto_action. Allowed: ${VALID_ACTION.join(', ')}`);
        }
        const fields = [];
        const values = [];
        let idx = 1;
        const allowed = {
            enabled: body.enabled,
            severity: body.severity,
            threshold_value: body.threshold_value,
            time_window_minutes: body.time_window_minutes,
            auto_action: body.auto_action,
            label: body.label,
            description: body.description,
        };
        for (const [col, val] of Object.entries(allowed)) {
            if (val !== undefined) { fields.push(`${col} = $${idx++}`); values.push(val); }
        }
        if (!fields.length) return err(400, 'No updatable fields provided');
        fields.push(`updated_at = now()`);
        values.push(type);

        const res = await query(
            `UPDATE anomaly_config SET ${fields.join(', ')} WHERE type = $${idx} RETURNING *`,
            values, { isWrite: true }
        );
        if (!res.rows.length) return err(404, 'Anomaly config not found');
        return ok('Anomaly configuration updated successfully', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] updateConfig error:', error.message);
        return err(500, `Failed to update anomaly config: ${error.message}`);
    }
};

analyticsService.resetConfig = async (type) => {
    try {
        const res = await query(
            `UPDATE anomaly_config SET
                threshold_value     = COALESCE(default_threshold, threshold_value),
                time_window_minutes = default_time_window,
                severity            = COALESCE(default_severity, severity),
                auto_action         = COALESCE(default_action, auto_action),
                enabled             = true,
                updated_at          = now()
             WHERE type = $1 RETURNING *`,
            [type], { isWrite: true }
        );
        if (!res.rows.length) return err(404, 'Anomaly config not found');
        return ok('Anomaly configuration reset to defaults', res.rows[0]);
    } catch (error) {
        console.error('[Analytics] resetConfig error:', error.message);
        return err(500, `Failed to reset anomaly config: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// DETECTION ENGINE (FR-ANOM-01..05)
// ═══════════════════════════════════════════════════════════════════════════
const RECOMMENDED_ACTION_TEXT = {
    alert_only: 'Review the session and confirm whether activity is legitimate.',
    require_mfa: 'Require the user to re-authenticate with MFA.',
    block_connection: 'Block further connection attempts to this target.',
    terminate_session: 'Terminate the active privileged session immediately.',
    suspend_account: 'Suspend the privileged account pending investigation.',
};

// Coarse hourly bucket so a detector does not re-insert every tick for the same
// ongoing condition, but does re-alert in a later window (FR-ANOM-05).
const hourBucket = () => new Date().toISOString().slice(0, 13).replace(/[-T:]/g, '');

const buildDescription = (type, ctx) => {
    switch (type) {
        case 'session_duration_exceeded':
            return `Session for ${ctx.username || 'user'} has been active ${ctx.observed} min (threshold ${ctx.threshold} min).`;
        case 'multiple_concurrent_sessions':
            return `${ctx.username || 'User'} has ${ctx.observed} concurrent active sessions (threshold ${ctx.threshold}).`;
        case 'unauthorized_server_access':
            return `${ctx.username || 'User'} accessed server ${ctx.connection_id} without an assigned grant.`;
        case 'frequent_session_reconnects':
            return `${ctx.username || 'User'} reconnected ${ctx.observed} times to server ${ctx.connection_id} within the window (threshold ${ctx.threshold}).`;
        case 'unusual_session_volume':
            return `${ctx.username || 'User'} started ${ctx.observed} sessions within the window (threshold ${ctx.threshold}).`;
        default:
            return `Anomaly detected: ${type}`;
    }
};

const emitAnomaly = async ({ cfg, ctx, fingerprint, sessionId = null }) => {
    // Ongoing conditions (e.g. unusual_session_volume over a 24h window) stay true
    // across hour-bucket fingerprint changes. Do not insert or email again while
    // an open anomaly already exists for the same type + session/user.
    const existing = await query(script.ANALYTICS_OPEN_ANOMALY_EXISTS, [
        cfg.type,
        sessionId,
        ctx.user_id ?? null,
        ctx.connection_id ?? null,
    ]).catch(() => ({ rows: [] }));
    if (existing.rows?.length) return null;

    const description = buildDescription(cfg.type, { ...ctx, threshold: cfg.threshold_value });
    const recommended = RECOMMENDED_ACTION_TEXT[cfg.auto_action] || RECOMMENDED_ACTION_TEXT.alert_only;
    const metadata = JSON.stringify({
        observed: ctx.observed ?? null,
        threshold: cfg.threshold_value,
        time_window_minutes: cfg.time_window_minutes ?? null,
        connection_id: ctx.connection_id ?? null,
    });

    const inserted = await query(
        script.ANALYTICS_INSERT_ANOMALY,
        [
            cfg.type, cfg.severity, description, recommended,
            ctx.user_id ?? null, ctx.username ?? null, sessionId,
            ctx.connection_id ?? null, metadata, fingerprint,
        ],
        { isWrite: true }
    );
    if (!inserted.rows.length) return null; // duplicate for this window
    const anomaly = inserted.rows[0];

    if (sessionId) {
        await query(
            script.ANALYTICS_RECOMPUTE_SESSION_RISK,
            [sessionId, ctx.connection_id ?? null, ctx.username ?? null],
            { isWrite: true }
        ).catch((e) => console.error('[Analytics] risk recompute failed:', e.message));
    }

    await analyticsService.executeAutoAction(anomaly, cfg.auto_action)
        .catch((e) => console.error('[Analytics] auto-action failed:', e.message));

    return anomaly;
};

/**
 * Execute the configured automated response (FR-ANOM-04). suspend_account is
 * enforced in-DB immediately; terminate/block/require_mfa alert + record intent
 * (real-time enforcement belongs to the session layer / Guacamole hook).
 */
analyticsService.executeAutoAction = async (anomaly, autoAction) => {
    const action = autoAction || 'alert_only';

    notificationService.triggerNotification('breach_attempt', {
        anomaly_id: anomaly.id,
        anomaly_type: anomaly.type,
        severity: anomaly.severity,
        username: anomaly.username,
        user_id: anomaly.user_id,
        session_id: anomaly.session_id,
        connection_id: anomaly.connection_id,
        detected_at: anomaly.detected_at,
        description: anomaly.description,
        action,
        status: anomaly.status,
        recommended_action: anomaly.recommended_action,
        metadata: anomaly.metadata,
        detail: `Anomaly ${anomaly.type} detected for ${anomaly.username || 'unknown user'}${anomaly.connection_id ? ` on connection ${anomaly.connection_id}` : ''}. ${anomaly.description || ''}`.trim(),
    }).catch(() => {});

    try {
        switch (action) {
            case 'suspend_account': {
                if (anomaly.user_id) {
                    await query(script.ANALYTICS_SET_USER_STATUS, [anomaly.user_id, 'suspended'], { isWrite: true });
                }
                await query(`UPDATE anomalies SET action_taken = 'suspend_account' WHERE id = $1`, [anomaly.id], { isWrite: true });
                return { action: 'suspend_account', ok: true, message: 'Account suspended in tbPAM profile' };
            }
            case 'terminate_session':
            case 'block_connection':
            case 'require_mfa': {
                await query(`UPDATE anomalies SET action_taken = $1 WHERE id = $2`, [action, anomaly.id], { isWrite: true });
                return { action, ok: true, message: `${action} requested (alert dispatched)` };
            }
            case 'alert_only':
            default:
                await query(`UPDATE anomalies SET action_taken = 'alert_only' WHERE id = $1`, [anomaly.id], { isWrite: true });
                return { action: 'alert_only', ok: true, message: 'Alert dispatched' };
        }
    } catch (error) {
        console.error('[Analytics] executeAutoAction error:', error.message);
        return { action, ok: false, message: error.message };
    }
};

analyticsService.enforceForAnomaly = async (anomaly) => {
    const cfgRes = await query(`SELECT auto_action FROM anomaly_config WHERE type = $1`, [anomaly.type]);
    const autoAction = cfgRes.rows[0]?.auto_action || 'alert_only';
    return analyticsService.executeAutoAction(anomaly, autoAction);
};

const detectors = {
    session_duration_exceeded: async (cfg) => {
        const res = await query(script.ANALYTICS_DET_SESSION_DURATION_EXCEEDED, [cfg.threshold_value]);
        let count = 0;
        for (const r of res.rows) {
            const a = await emitAnomaly({
                cfg,
                ctx: { user_id: r.user_id, username: r.username, connection_id: r.connection_id, observed: r.observed_minutes },
                fingerprint: `session_duration_exceeded:${r.history_id}:${hourBucket()}`,
                sessionId: String(r.history_id),
            });
            if (a) count++;
        }
        return count;
    },
    multiple_concurrent_sessions: async (cfg) => {
        const res = await query(script.ANALYTICS_DET_MULTIPLE_CONCURRENT_SESSIONS, [cfg.threshold_value]);
        let count = 0;
        for (const r of res.rows) {
            const a = await emitAnomaly({
                cfg,
                ctx: { user_id: r.user_id, username: r.username, observed: r.observed },
                fingerprint: `multiple_concurrent_sessions:${r.user_id}:${hourBucket()}`,
            });
            if (a) count++;
        }
        return count;
    },
    unauthorized_server_access: async (cfg) => {
        const accessToday = getTodayCalendarDateKey();
        const res = await query(script.ANALYTICS_DET_UNAUTHORIZED_SERVER_ACCESS, [accessToday]);
        let count = 0;
        for (const r of res.rows) {
            const a = await emitAnomaly({
                cfg,
                ctx: { user_id: r.user_id, username: r.username, connection_id: r.connection_id, observed: 1 },
                fingerprint: `unauthorized_server_access:${r.history_id}`,
                sessionId: String(r.history_id),
            });
            if (a) count++;
        }
        return count;
    },
    frequent_session_reconnects: async (cfg) => {
        const win = cfg.time_window_minutes || 30;
        const res = await query(script.ANALYTICS_DET_FREQUENT_RECONNECTS, [cfg.threshold_value, win]);
        let count = 0;
        for (const r of res.rows) {
            const a = await emitAnomaly({
                cfg,
                ctx: { user_id: r.user_id, username: r.username, connection_id: r.connection_id, observed: r.observed },
                fingerprint: `frequent_session_reconnects:${r.user_id}:${r.connection_id}:${hourBucket()}`,
            });
            if (a) count++;
        }
        return count;
    },
    unusual_session_volume: async (cfg) => {
        const win = cfg.time_window_minutes || 1440;
        const res = await query(script.ANALYTICS_DET_UNUSUAL_VOLUME, [cfg.threshold_value, win]);
        let count = 0;
        for (const r of res.rows) {
            const a = await emitAnomaly({
                cfg,
                ctx: { user_id: r.user_id, username: r.username, observed: r.observed },
                fingerprint: `unusual_session_volume:${r.user_id}:${hourBucket()}`,
            });
            if (a) count++;
        }
        return count;
    },
};

/** Run all enabled detectors (FR-ANOM-01). Returns per-detector new-anomaly counts. */
analyticsService.runDetection = async () => {
    const summary = {};
    try {
        const cfgRes = await query(`SELECT * FROM anomaly_config WHERE enabled = true`);
        for (const cfg of cfgRes.rows) {
            const detector = detectors[cfg.type];
            if (!detector) continue;
            try {
                summary[cfg.type] = await detector(cfg);
            } catch (e) {
                console.error(`[Analytics] detector ${cfg.type} failed:`, e.message);
                summary[cfg.type] = { error: e.message };
            }
        }
        return ok('Detection run complete', summary);
    } catch (error) {
        console.error('[Analytics] runDetection error:', error.message);
        return err(500, `Detection run failed: ${error.message}`);
    }
};

// ═══════════════════════════════════════════════════════════════════════════
// BACKGROUND SCHEDULER (detection loop + hourly KPI snapshots)
// ═══════════════════════════════════════════════════════════════════════════
const DETECTION_POLL_MS = Number(process.env.SECURITY_DETECTION_POLL_MS) || 60_000;
let _lastSnapshotHour = -1;

const captureSnapshotIfDue = async () => {
    const hour = new Date().getUTCHours();
    if (hour === _lastSnapshotHour) return;
    _lastSnapshotHour = hour;
    try {
        const overview = await analyticsService.overview();
        const kpis = overview?.data?.kpis;
        if (!kpis) return;
        for (const [metric, value] of Object.entries(kpis)) {
            await query(
                `INSERT INTO kpi_snapshots (metric_name, metric_value) VALUES ($1, $2)`,
                [metric, Number(value) || 0],
                { isWrite: true }
            ).catch(() => {});
        }
        console.log('[Analytics] KPI snapshot captured');
    } catch (e) {
        console.error('[Analytics] snapshot error:', e.message);
    }
};

const runSchedulerTick = async () => {
    try {
        const result = await analyticsService.runDetection();
        const created = Object.values(result?.data || {}).reduce(
            (sum, v) => sum + (typeof v === 'number' ? v : 0), 0
        );
        if (created > 0) console.log(`[Analytics] detection tick — ${created} new anomalies`);
        await captureSnapshotIfDue();
    } catch (e) {
        console.error('[Analytics] scheduler tick error:', e.message);
    }
};

export const startAnalyticsScheduler = () => {
    console.log(`[Analytics] Anomaly detection scheduler started — polling every ${DETECTION_POLL_MS} ms`);
    runSchedulerTick();
    setInterval(runSchedulerTick, DETECTION_POLL_MS);
};
