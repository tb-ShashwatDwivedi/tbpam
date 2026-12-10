import { getHelperFunction, pathcHelperFunction, vaultPostHelperFunction, vaultGetHelperFunction, vaultPutHelperFunction, vaultDeleteHelperFunction, vaultPostJsonHelperFunction, logLogout, resolvePamTokenInfo, getVaultHttpStatus, isVaultUnhealthy } from "../helpers/apiHelperFunction.js";
import { breakGlass, getLinuxCreds } from "../vault/vaultBroker.js";
import {
    getSyncedGuacamoleCredentials,
    isVaultInfrastructureError,
    logHsmGlassBreakEvent,
} from "../vault/vaultConnectionFallback.js";
import { writeHsmEscrowSnapshot } from "../vault/hsmEscrowFileStore.js";
import { queueVaultRotateOnSessionEnd, resolveVaultTargetHost } from "./vaultSessionRotateService.js";
import {
    buildEscrowListCommand,
    buildSoftHsmSlotsCommand,
    hsmCommandEnv,
    isMissingEscrowListing,
    parseEscrowDirectoryEntries,
    parseSoftHsmSlots,
    wrapTbpamCoreCommand,
} from "../vault/hsmHostCommands.js";
import { BACKEND_API, JIRA_BASE_URL, JIRA_USERNAME, JIRA_AUTH_TOKEN, JIRA_API } from "../constants/backend_api.js";
import {
    postHelperFunction,
    putHelperFunction,
    deleteHelperFunction
} from "../helpers/apiHelperFunction.js";
import { getAuthToken } from "../helpers/apiHelperFunction.js";
import { getNetDataHelperFunction } from "../helpers/netDataHelperFunction.js";
import { query, queryCybersio, queryReadPrimary } from "../config/db.js";
import {
    fetchAdLdapProfileByUsername,
    humanizeUsername,
} from "./adLdapProfileService.js";
import { script } from "../constants/Scripts.js";
import axios from "axios";
import net from "net";
import { paginationHelper } from "../helpers/serviceHelper.js";
import { Client } from "ssh2";
import { createSSHConnection, executeSSHCommand, addHostToInventory, addHostsToInventory, runDiscoverAccountPlaybook, parseDiscoverAccountOutput } from "../helpers/helpers.js";
import geoip from "geoip-lite";
import { isArray } from "util";
import { notificationService } from "./notificationService.js";
import {
    ensureConnectionGroupReadGrant,
    ensureConnectionReadGrant,
    expandConnectionPermissionOps,
    pruneOrphanConnectionPermissions,
    removeConnectionGroupPermissions,
    removeConnectionPermissions,
} from "./connectionAccessService.js";
import { listConnectionAssets, getVaultSshConnectionsByIds } from "./connectionAssetsService.js";
import { resolveCollectorCredentials } from "../directAccess/credentials/resolveCredentials.js";
import PDFDocument from "pdfkit";
import * as XLSX from "xlsx";
import { log } from "console";
import SSH from "ssh2-promise";
import { v4 as uuidv4 } from "uuid";

import {
    syncUserWithCybersio,
    reconcileEmailsWithCybersio,
    isCybersioPeerConfigured,
    provisionCybersioUserStrict,
    deleteCybersioUserStrict,
    deleteCybersioUserByUsername,
} from "./cybersioSyncService.js";
import { isPlaceholderEmail, resolveCanonicalEmail } from "./emailSync.js";
import { getAdminToken } from "./itsmService.js";
import { syncGuacamoleSystemPermissions, syncIamUsersToCore } from "./guacamoleRbacSync.js";
import { shouldListAllActiveConnections } from "../helpers/guacamoleSystemPermission.js";
import { normalizeClientIp } from "../helpers/ipUtils.js";
import {
    resolveCoreUrlByToken,
    listConfiguredCores,
    removeCoreToken,
} from "./coreTokenService.js";
import { buildCoreClientUrl, buildRecordingUrl } from "../helpers/coreUrlBuilder.js";
import { toReportFilePayload } from "../helpers/reportFilePayload.js";
import { getReportBrandImageBuffers, formatReportGeneratedOn } from "../helpers/reportBranding.js";
import { syncCommandLogs as syncCommandLogsFromService } from "./commandLogService.js";

// services
export const service = {}

service.syncCorePermissions = (username, keys) => syncGuacamoleSystemPermissions(username, keys);
service.syncIamUsersToCore = (body) => syncIamUsersToCore(body);

// Convert epoch milliseconds (e.g. 1772098616758) to ISO string for DB
const parseEpochMsToISO = (value) => {
    if (value == null || value === '') return null;
    const num = typeof value === 'string' ? parseInt(value, 10) : Number(value);
    if (!Number.isFinite(num)) return value;
    return new Date(num).toISOString();
};

const logAdminActivity = (base, snapshots = {}) => {
    notificationService.triggerNotification(
        "admin_activity",
        notificationService.buildAdminActivityContext(base, snapshots),
    ).catch(() => { });
};

/** Actor attribution for admin activity logs; `currentUser` comes from req.pam_current_user. */
const activityActor = (currentUser) => ({
    performed_by: currentUser?.username || 'unknown',
    performed_at: new Date().toISOString(),
    source_ip: currentUser?.source_ip || 'unknown',
});


// getAuthToken
service.getAuthToken = async ({ url, form_data, source_ip, extra_headers, skipCybersioSync }) => {
    source_ip = normalizeClientIp(source_ip);
    console.log("-------------source_ip--------------", source_ip);

    if (!source_ip) {
        return {
            status: 403,
            message: 'Please allow all the permissions',
            success: false,
        };
    }

    if (source_ip) {
        const threatCheck = await query(
            `SELECT id FROM ip_reputation WHERE ip = $1 AND reputation = 'malicious' LIMIT 1`,
            [source_ip]
        ).catch(() => null);

        if (threatCheck?.rows?.length > 0) {
            const blockedUser = form_data?.username || 'unknown';
            await query(
                `INSERT INTO login_logs (username, login_time, status, private_ip) VALUES ($1, $2, $3, $4)`,
                [blockedUser, new Date(), 'blocked', source_ip]
            ).catch(() => null);

            return {
                status: 404,
                message: 'Access is denied by threat intel policy',
                success: false,
            };
        }
    }

    const result = await getAuthToken({ url, form_data, source_ip, extra_headers });
    // Breach attempt: login failed (capture all auth failures, not only HTTP 401/403)
    const authFailed = !result?.authToken && result?.success === false;
    const authStatus = result?.status || result?.data?.status || null;
    if (authFailed || authStatus === 401 || authStatus === 403) {
        // notificationService.triggerNotification('breach_attempt', {
        //     username: form_data?.username || 'unknown',
        //     source_ip: source_ip || 'unknown',
        //     status: 'login_failed',
        //     severity: 'high',
        //     action: 'authentication',
        //     reason: result?.message || result?.data?.message || 'Authentication failed',
        //     detail: `Failed login attempt for user: ${form_data?.username || 'unknown'} from ${source_ip || 'unknown'}: ${result?.message || result?.data?.message || 'Authentication failed'}`,
        //     attempted_at: new Date().toISOString(),
        // }).catch(() => { });
    }

    // SSO already has a CyberSIO session. Do not log into CyberSIO again with an empty password.
    if (result?.authToken && !skipCybersioSync) {
        let cybersioSyncResult = { cybersioToken: null, cybersioUser: null, synced: false };
        try {
            const username = form_data?.username;
            let guacamoleUser = null;
            let guacamoleEmail = '';
            try {
                const detailRes = await getHelperFunction({
                    url: BACKEND_API.USER_DETAIL(username),
                    token: result.authToken,
                });
                guacamoleUser = detailRes?.data || null;
                guacamoleEmail = getUserEmailFromRecord(guacamoleUser);
            } catch (detailError) {
                console.warn('[CybersioSync] Failed to load guacamole email before sync:', detailError?.message);
            }

            cybersioSyncResult = await syncUserWithCybersio(
                username,
                form_data?.password,
                guacamoleEmail,
            );

            const canonicalEmail = cybersioSyncResult?.canonicalEmail;
            if (
                guacamoleUser &&
                canonicalEmail &&
                !isPlaceholderEmail(canonicalEmail, username) &&
                isPlaceholderEmail(guacamoleEmail, username)
            ) {
                await putHelperFunction({
                    url: BACKEND_API.UPDATE_USER(username),
                    data: {
                        ...guacamoleUser,
                        attributes: {
                            ...(guacamoleUser.attributes || {}),
                            'guac-email-address': canonicalEmail,
                        },
                    },
                    token: result.authToken,
                }).catch((persistError) => {
                    console.warn(
                        `[CybersioSync] Failed to persist canonical email for "${username}": ${persistError?.message}`,
                    );
                });
            }
        } catch (syncError) {
            console.error('[CybersioSync] Unexpected error during cybersio sync:', syncError);
        }

        if (cybersioSyncResult?.cybersioToken) {
            result.cybersioToken = cybersioSyncResult.cybersioToken;
        }
        // if (cybersioSyncResult?.cybersioUser) {
        //     result.cybersioUser = cybersioSyncResult.cybersioUser;
        // }
    }

    return result;
}


// Header session for CyberSIO SSO. Guacamole reads X-Auth-Request-User; no user password.
service.ssoSession = async ({ username, source_ip }) => {
    const name = String(username || '').trim().toLowerCase();
    if (!name) {
        return { status: 400, success: false, message: 'username is required' };
    }
    return service.getAuthToken({
        url: BACKEND_API.GET_TOKENS,
        form_data: { username: name },
        source_ip,
        extra_headers: { 'X-Auth-Request-User': name },
        skipCybersioSync: true,
    });
};

/**
 * Resolve which Guacamole core issued a session token.
 */
service.resolveCoreUrl = async (token) => {
    if (!token) {
        return {
            success: false,
            status: 400,
            message: 'Token is required',
        };
    }

    const resolved = await resolveCoreUrlByToken(token); 
    if (!resolved) {
        return {
            success: false,
            status: 404,
            message: 'No active core session found for the provided token',
        };
    }

    return {
        success: true,
        status: 200,
        coreUrl: buildCoreClientUrl(resolved.coreUrl),
        recording_url: buildRecordingUrl(resolved.coreUrl),
        coreId: resolved.coreId,
        coreBaseUrl: resolved.coreUrl,
    };
};

/**
 * List configured Guacamole core base URLs.
 */
service.listCores = async () => ({
    success: true,
    status: 200,
    cores: listConfiguredCores(),
});


service.logout = async (token) => {

    const response = await deleteHelperFunction({ url: BACKEND_API.LOG_OUT, token })

    // Log the logout in database
    if (response.status === 204 || response.status === 200) {
        await logLogout(token, 'logged_out');
        await removeCoreToken(token);
    }

    return response;
}

service.getDashboardKpi = async (token) => {
    const mergedUserData = await loadMergedUserRecords(token);
    const connectionsData = await getHelperFunction({ url: BACKEND_API.CONNECTIONS, token });
    const active_connections = await getHelperFunction({ url: BACKEND_API.ACTIVE_CONNECTIONS, token });

    // Same merged user list the Users table shows - the two "Total Users"
    // cards must not report different numbers.
    const total_users_count = mergedUserData?.users?.length ?? 0;
    let total_connections_count = 0;
    if (connectionsData.status === 200) {
        total_connections_count = Array.isArray(connectionsData?.data)
            ? connectionsData.data.length
            : Object.keys(connectionsData?.data || {}).length;
    }

    let total_active_connections = 0;
    if (active_connections.status === 200) {
        const count = Object.keys(active_connections?.data || {}).length || 0;
        total_active_connections = count;
    }

    return {
        status: 200,
        data: {
            total_users: total_users_count,
            total_connections: total_connections_count,
            total_active_connections: total_active_connections,
        }
    }
}

service.getLoginLogsDashboard = async (token) => {
    const response = await getHelperFunction({
        url: BACKEND_API.GET_LOGIN_LOGS,
        token
    });

    const loginLogs = Array.isArray(response?.data) ? response.data : [];

    const latest_logs = loginLogs.slice(0, 5);
    return {
        status: response?.status || 200,
        data: {
            latest_logs
        }
    };
};

// Combined dashboard cards API
service.getDashboardCards = async (token) => {
    try {
        // Fetch Guacamole-based data in parallel
        const [
            mergedUserData,
            connectionsData,
            activeConnectionsData,
        ] = await Promise.all([
            loadMergedUserRecords(token),
            getHelperFunction({ url: BACKEND_API.CONNECTIONS, token }),
            getHelperFunction({ url: BACKEND_API.ACTIVE_CONNECTIONS, token }),
        ]);

        const normalizeToArray = (value) => {
            if (Array.isArray(value)) return value;
            if (value && typeof value === 'object') return Object.values(value);
            return [];
        };

        // Total users and top 5 (latest) users - counted from the same merged
        // user list the Users table shows, so both numbers always agree.
        const usersList = mergedUserData?.users || [];
        const total_users = usersList.length;
        const parseDateSafe = (value) => {
            if (!value) return null;
            const d = value instanceof Date ? value : new Date(value);
            return Number.isNaN(d.getTime()) ? null : d;
        };
        const userDateValue = (u) => {
            return (
                parseDateSafe(u?.created_at) ||
                parseDateSafe(u?.createdAt) ||
                parseDateSafe(u?.createDate) ||
                parseDateSafe(u?.createdDate) ||
                parseDateSafe(u?.updated_at) ||
                parseDateSafe(u?.updatedAt) ||
                parseDateSafe(u?.lastActive) ||
                parseDateSafe(u?.last_active)
            );
        };
        const top_users = [...usersList]
            .sort((a, b) => {
                const da = userDateValue(a);
                const db = userDateValue(b);
                if (!da && !db) return 0;
                if (!da) return 1;
                if (!db) return -1;
                return db.getTime() - da.getTime();
            })
            .slice(0, 5);

        // Total connections and protocol counts
        const connectionsList = connectionsData?.status === 200
            ? normalizeToArray(connectionsData.data)
            : [];
        const total_connections = connectionsList.length;
        const protocol_counts = connectionsList.reduce((acc, conn) => {
            const protocol = conn?.protocol;
            if (!protocol) return acc;
            acc[protocol] = (acc[protocol] || 0) + 1;
            return acc;
        }, {});
        const top_protocols = Object.entries(protocol_counts)
            .map(([protocol, count]) => ({ protocol, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        let total_active_connections = 0;
        let active_rdp_sessions = 0;
        let active_ssh_sessions = 0;

        if (activeConnectionsData?.status === 200) {
            const activeList = normalizeToArray(activeConnectionsData.data);
            total_active_connections = activeList.length;
            console.log("this is activeList", activeList)
            const connectionIds = activeList
                .map(item => item.connectionIdentifier)
                .filter(Boolean);

            if (connectionIds.length) {
                const protocolQuery = `
                        SELECT
                            protocol,
                            COUNT(*) AS count
                        FROM guacamole_connection
                        WHERE connection_id = ANY($1)
                        GROUP BY protocol
                    `;

                const protocolRes = await query(protocolQuery, [connectionIds]);
                console.log("this is protocolRes", protocolRes)
                protocolRes.rows.forEach(row => {
                    if (row.protocol === "rdp") {
                        active_rdp_sessions = Number(row.count);
                    } else if (row.protocol === "ssh") {
                        active_ssh_sessions = Number(row.count);
                    }
                });
            }
        }

        // Top 5 history connections — same source/filters as /historyConnections (latest first)
        const historyConnectionsRes = await service.historyConnections({
            search_query: '',
            token,
            page: 0,
            limit: 5,
            search: '',
            interval: '100d',
        });
        const top_history_connections = (
            historyConnectionsRes?.status == null || historyConnectionsRes?.status === 200
        )
            ? (historyConnectionsRes?.data || [])
            : [];

        // Login logs statistics (total + failures, etc.)
        const loginStatsRes = await service.getLoginLogsStats({ interval: '1d' });
        const loginStats = loginStatsRes?.data || {};

        // Threat intel: total malicious IPs
        const maliciousIpQuery = `
            SELECT COUNT(*) AS count
            FROM ip_reputation
            WHERE reputation = 'malicious'
        `;
        const maliciousIpRes = await query(maliciousIpQuery, []);
        const malicious_ip_count = parseInt(maliciousIpRes.rows[0]?.count || '0', 10);

        // Command logs: top 5 latest commands
        const topCommandsQuery = `
            SELECT
                id,
                asset_ip,
                username,
                command,
                type,
                command_status,
                created_at
            FROM command_logs
            ORDER BY created_at DESC
            LIMIT 5
        `;
        const topCommandsRes = await query(topCommandsQuery, []);
        const top_commands = topCommandsRes.rows || [];

        // Command logs: counts by type (normal / dangerous / restricted)
        const commandTypeCountsQuery = `
            SELECT type, COUNT(*) AS count
            FROM command_logs
            GROUP BY type
        `;
        const commandTypeCountsRes = await query(commandTypeCountsQuery, []);
        const command_counts_by_type = commandTypeCountsRes.rows.reduce((acc, row) => {
            acc[row.type] = parseInt(row.count || '0', 10);
            return acc;
        }, {});

        // Command logs: counts by command_status (executed / blocked / etc.)
        const commandStatusCountsQuery = `
            SELECT command_status, COUNT(*) AS count
            FROM command_logs
            GROUP BY command_status
        `;
        const commandStatusCountsRes = await query(commandStatusCountsQuery, []);
        const command_counts_by_status = commandStatusCountsRes.rows.reduce((acc, row) => {
            const status = row.command_status || 'unknown';
            acc[status] = parseInt(row.count || '0', 10);
            return acc;
        }, {});

        // Session activity: last 24 hours, grouped by hour (guacamole_connection_history)
        // Use epoch-hour buckets to avoid timezone/key mismatches.
        const sessionActivityQuery = `
            SELECT
                EXTRACT(EPOCH FROM date_trunc('hour', COALESCE(start_date, end_date)))::bigint AS hour_epoch,
                COUNT(*)::int AS count
            FROM guacamole_connection_history
            WHERE COALESCE(start_date, end_date) >= NOW() - INTERVAL '24 hours'
            GROUP BY 1
            ORDER BY 1 ASC
        `;
        const sessionActivityRes = await query(sessionActivityQuery, []);
        const sessionActivityMap = (sessionActivityRes.rows || []).reduce((acc, row) => {
            const epoch = typeof row.hour_epoch === 'number'
                ? row.hour_epoch
                : parseInt(row.hour_epoch || '0', 10);
            acc[epoch] = typeof row.count === 'number' ? row.count : parseInt(row.count || '0', 10);
            return acc;
        }, {});
        const session_activity_24h = (() => {
            const buckets = [];
            const nowMs = Date.now();
            const endHourEpoch = Math.floor(nowMs / 3600000) * 3600; // seconds
            const startHourEpoch = endHourEpoch - (24 * 3600);
            for (let hourEpoch = startHourEpoch; hourEpoch <= endHourEpoch; hourEpoch += 3600) {
                buckets.push({
                    hour_epoch: hourEpoch,
                    hour: new Date(hourEpoch * 1000).toISOString(),
                    count: sessionActivityMap[hourEpoch] || 0
                });
            }
            return buckets;
        })();

        return {
            status: 200,
            success: true,
            message: "Dashboard cards data fetched successfully",
            data: {
                totals: {
                    total_users,
                    total_connections,
                    total_active_connections,
                    total_login_logs: loginStats.total_logs ?? 0,
                    successful_logins: loginStats.successful_logins ?? 0,
                    failed_logins: loginStats.rejected_logins ?? 0,
                    blocked_logins: loginStats.blocked_logins ?? 0,
                    malicious_ip_count,
                    active_rdp_sessions,
                    active_ssh_sessions,
                    command_counts_by_type,
                    command_counts_by_status,
                },
                top_users,
                protocol_counts,
                top_protocols,
                top_commands,
                top_history_connections,
                session_activity_24h,
            }
        };
    } catch (error) {
        console.error('Error fetching dashboard cards data:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch dashboard cards data: ${error.message}`
        };
    }
};



const DEFAULT_DORMANT_THRESHOLD_DAYS = 90;

service.getPamKpis = async ({ thresholdDays = DEFAULT_DORMANT_THRESHOLD_DAYS } = {}) => {
    const parsedThreshold = Number.parseInt(thresholdDays, 10);
    const dormantThresholdDays = Number.isFinite(parsedThreshold) && parsedThreshold > 0
        ? parsedThreshold
        : DEFAULT_DORMANT_THRESHOLD_DAYS;

    try {
        const [
            privilegedRes,
            approvedRes,
            deniedRes,
            recordingRes,
            dormantRes,
        ] = await Promise.all([
            query(script.PAM_KPI_TOTAL_PRIVILEGED_ACCOUNTS),
            query(script.PAM_KPI_APPROVED_REQUESTS),
            query(script.PAM_KPI_DENIED_REQUESTS),
            query(script.PAM_KPI_SESSION_RECORDING_COVERAGE),
            query(script.PAM_KPI_DORMANT_PRIVILEGED_ACCOUNTS, [dormantThresholdDays]),
        ]);

        const totalSessions = Number(recordingRes.rows[0]?.total_sessions || 0);
        const recordedSessions = Number(recordingRes.rows[0]?.recorded_sessions || 0);
        const sessionRecordingCoverage = totalSessions > 0
            ? Number(((recordedSessions / totalSessions) * 100).toFixed(2))
            : 0;

        const kpis = [
            {
                name: 'Total Privileged Accounts',
                description: 'tbPAM / Guacamole admin accounts (ADMINISTER permission)',
                data_type: 'Integer',
                formula: "COUNT(user_id WHERE system_permission='ADMINISTER')",
                value: Number(privilegedRes.rows[0]?.count || 0),
            },
            {
                name: 'Approved Requests',
                description: 'Approved privileged requests',
                data_type: 'Integer',
                formula: "COUNT(request_id WHERE status='Approved')",
                value: Number(approvedRes.rows[0]?.count || 0),
            },
            {
                name: 'Denied Requests',
                description: 'Denied privileged requests',
                data_type: 'Integer',
                formula: "COUNT(request_id WHERE status='Denied')",
                value: Number(deniedRes.rows[0]?.count || 0),
            },
            {
                name: 'Session Recording Coverage',
                description: 'Recorded sessions percentage',
                data_type: 'Decimal(5,2)',
                formula: '(Recorded Sessions / Total Sessions) × 100',
                value: sessionRecordingCoverage,
                meta: {
                    total_sessions: totalSessions,
                    recorded_sessions: recordedSessions,
                },
            },
            {
                name: 'Dormant Privileged Accounts',
                description: 'Inactive tbPAM / Guacamole admin accounts',
                data_type: 'Integer',
                formula: 'COUNT(user_id WHERE last_login > threshold_days)',
                value: Number(dormantRes.rows[0]?.count || 0),
                meta: {
                    threshold_days: dormantThresholdDays,
                },
            },
        ];

        return {
            status: 200,
            data: { kpis, threshold_days: dormantThresholdDays },
        };
    } catch (error) {
        console.error('Error fetching PAM KPIs:', error);
        return {
            status: 500,
            message: `Failed to fetch PAM KPIs: ${error.message}`,
        };
    }
};

service.getPamKpiGraphs = async () => {
    try {
        const [sessionActivityRes, accessGovernanceRes] = await Promise.all([
            query(script.PAM_GRAPH_PRIVILEGED_SESSION_ACTIVITY),
            query(script.PAM_GRAPH_ACCESS_GOVERNANCE_ANALYTICS),
        ]);

        const privilegedSessionActivity = sessionActivityRes.rows.map((row) => ({
            time: row.activity_time,
            count: Number(row.session_count || 0),
        }));

        const accessGovernanceAnalytics = accessGovernanceRes.rows.map((row) => ({
            approval_status: row.approval_status || 'unknown',
            count: Number(row.request_count || 0),
        }));

        return {
            status: 200,
            data: {
                graphs: [
                    {
                        graph_name: 'Privileged Session Activity',
                        graph_type: 'Line Chart',
                        formula: 'COUNT(session_id) grouped by time',
                        data: privilegedSessionActivity,
                    },
                    {
                        graph_name: 'Access Governance Analytics',
                        graph_type: 'Donut Chart',
                        formula: 'COUNT(request_id) grouped by approval_status',
                        data: accessGovernanceAnalytics,
                    },
                ],
            },
        };
    } catch (error) {
        console.error('Error fetching PAM KPI graphs:', error);
        return {
            status: 500,
            message: `Failed to fetch PAM KPI graphs: ${error.message}`,
        };
    }
};

service.getLoginAttemptsWeekly = async () => {
    try {
        const loginQuery = `
            WITH days AS (
                SELECT generate_series(
                    date_trunc('day', NOW() - INTERVAL '6 days'),
                    date_trunc('day', NOW()),
                    INTERVAL '1 day'
                ) AS day_start
            ),
            counts AS (
                SELECT
                    date_trunc('day', login_time) AS day_start,
                    COUNT(*) FILTER (WHERE status IN ('active', 'logged_out'))::int AS successful,
                    COUNT(*) FILTER (
                        WHERE status IN ('failed', 'invalid_credentials', 'rate_limited', 'blocked')
                    )::int AS failed
                FROM login_logs
                WHERE login_time >= date_trunc('day', NOW() - INTERVAL '6 days')
                GROUP BY 1
            )
            SELECT
                EXTRACT(EPOCH FROM d.day_start)::bigint AS day_epoch,
                TRIM(TO_CHAR(d.day_start, 'Dy')) AS day,
                TO_CHAR(d.day_start, 'YYYY-MM-DD') AS date,
                COALESCE(c.successful, 0)::int AS successful,
                COALESCE(c.failed, 0)::int AS failed
            FROM days d
            LEFT JOIN counts c ON c.day_start = d.day_start
            ORDER BY d.day_start ASC
        `;
        const res = await query(loginQuery, []);

        return {
            status: 200,
            success: true,
            message: 'Login attempts for the last 7 days fetched successfully',
            data: {
                period: '7d',
                series: (res.rows || []).map((row) => ({
                    day: row.day,
                    date: row.date,
                    day_epoch: typeof row.day_epoch === 'number'
                        ? row.day_epoch
                        : parseInt(row.day_epoch || '0', 10),
                    successful: row.successful || 0,
                    failed: row.failed || 0,
                })),
            },
        };
    } catch (error) {
        console.error('Error fetching weekly login attempts:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch weekly login attempts: ${error.message}`,
        };
    }
};

service.getConnectionTrendsByProtocol = async () => {
    try {
        const trendsQuery = `
            WITH buckets AS (
                SELECT generate_series(0, 18, 6) AS bucket_hour
            ),
            counts AS (
                SELECT
                    (FLOOR(EXTRACT(HOUR FROM h.start_date) / 6) * 6)::int AS bucket_hour,
                    LOWER(c.protocol) AS protocol,
                    COUNT(*)::int AS count
                FROM guacamole_connection_history h
                LEFT JOIN guacamole_connection c ON c.connection_id = h.connection_id
                WHERE h.start_date >= date_trunc('day', NOW())
                GROUP BY 1, 2
            )
            SELECT
                b.bucket_hour,
                LPAD(b.bucket_hour::text, 2, '0') || ':00' AS time,
                COALESCE(SUM(c.count) FILTER (WHERE c.protocol = 'ssh'), 0)::int AS ssh,
                COALESCE(SUM(c.count) FILTER (WHERE c.protocol = 'rdp'), 0)::int AS rdp,
                COALESCE(SUM(c.count), 0)::int AS total
            FROM buckets b
            LEFT JOIN counts c ON c.bucket_hour = b.bucket_hour
            GROUP BY b.bucket_hour
            ORDER BY b.bucket_hour ASC
        `;
        const res = await query(trendsQuery, []);

        return {
            status: 200,
            success: true,
            message: 'Connection trends by protocol fetched successfully',
            data: {
                period: 'today',
                series: (res.rows || []).map((row) => ({
                    time: row.time,
                    hour: typeof row.bucket_hour === 'number'
                        ? row.bucket_hour
                        : parseInt(row.bucket_hour || '0', 10),
                    ssh: row.ssh || 0,
                    rdp: row.rdp || 0,
                    total: row.total || 0,
                })),
            },
        };
    } catch (error) {
        console.error('Error fetching connection trends by protocol:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch connection trends by protocol: ${error.message}`,
        };
    }
};

service.getChartData = async (chart, after, before, points) => {
    const params = {
        chart: chart,
        after: after,
        before: before,
        points: points,
        format: "json",
    }
    return await getNetDataHelperFunction(BACKEND_API.NET_DATA_URL, params, chart);
}

// workbench assets (DB-backed; replaces /tree for UI lists)

service.workbenchAssets = ({
    page = 0,
    limit = 10,
    search = '',
    protocol = '',
    authMode = '',
    eligibility = '',
    username = '',
    userScoped = false,
    adminByRole = false,
}) => listConnectionAssets({
    page,
    limit,
    search,
    protocol,
    authMode,
    eligibility,
    username,
    userScoped,
    adminByRole,
});

// tree (legacy Guacamole proxy — prefer GET /workbench/assets)

service.tree = async ({ token, page = 0, limit = 1000, search = '' }) => {
    const treeData = await getHelperFunction({ url: BACKEND_API.GET_TREE, token });

    if (treeData.status !== 200) return treeData;

    const childConnections = treeData?.data?.childConnections || [];


    const paginatedResult = paginationHelper({
        data: childConnections,
        page: page,
        limit: limit,
        search: search,
        searchable: ['name', 'identifier', 'protocol']
    });


    return {
        status: 200,
        data: {
            name: treeData?.data?.name,
            identifier: treeData?.data?.identifier,
            type: treeData?.data?.type,
            activeConnections: treeData?.data?.activeConnections,
            childConnections: paginatedResult.data,
            pagination: paginatedResult.pagination
        }
    };
}


// activeConnections


const guacamoleActiveConnectionsArray = (payload) =>
    Array.isArray(payload?.data) ? payload.data : Object.values(payload?.data || {});

service.activeConnections = async ({ token, username, page = 0, limit = 10, search = '' }) => {
    let guacToken = token;
    if (await shouldListAllActiveConnections(username)) {
        try {
            guacToken = await getAdminToken();
        } catch (error) {
            console.warn(
                '[activeConnections] auditor needs TBPAM_CORE_API_ADMIN_* for all sessions:',
                error.message,
            );
        }
    }

    const activeConnectionsData = await getHelperFunction({
        url: BACKEND_API.ACTIVE_CONNECTIONS,
        token: guacToken,
    });

    if (activeConnectionsData.status !== 200) return activeConnectionsData;

    const connectionsArray = guacamoleActiveConnectionsArray(activeConnectionsData);

    // Filter out entries with an empty username
    const filtered = connectionsArray.filter(c => c.username && c.username.trim() !== '' && c.username.trim() !== '-');

    // Fetch connection names for all unique connectionIdentifiers
    const uniqueIds = [...new Set(filtered.map(c => c.connectionIdentifier).filter(Boolean))];
    let connectionNameMap = {};
    if (uniqueIds.length > 0) {
        const dbResult = await query(script.GET_CONNECTION_NAMES_BY_IDS(uniqueIds));
        (dbResult?.rows || []).forEach(row => {
            connectionNameMap[String(row.connection_id)] = row.connection_name;
        });
    }

    const enriched = filtered.map(c => ({
        ...c,
        connection_name: connectionNameMap[String(c.connectionIdentifier)] || null,
    }));

    return {
        status: 200,
        ...paginationHelper({
            data: enriched,
            page: page,
            limit: limit,
            search: search,
            searchable: ['username', 'identifier', 'connectionIdentifier', 'connectionName', 'startDate']
        })
    };
}

const normalizeToArray = (value) => {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return Object.values(value);
    return [];
};

// historyConnections
service.historyConnections = async ({ search_query, token, page, limit, search, interval, startDate, endDate }) => {
    const historyConnectionData = await getHelperFunction({ url: BACKEND_API.GET_HISTORY_CONNECTIONS(search_query), token });
    if (historyConnectionData.status !== 200) return historyConnectionData;

    let data = normalizeToArray(historyConnectionData?.data).filter(c => c.username && c.username.trim() !== '');

    const hasExplicitDateRange = (startDate != null && Number.isFinite(startDate)) || (endDate != null && Number.isFinite(endDate));

    if (!hasExplicitDateRange && interval) {
        const cutoff = new Date();
        const match = String(interval).match(/^(\d+)\s*(d|day|h|hour|m|minute)s?$/i);
        if (match) {
            const value = parseInt(match[1], 10);
            const unit = (match[2] || 'd').toLowerCase();
            if (unit === 'd' || unit === 'day') cutoff.setDate(cutoff.getDate() - value);
            else if (unit === 'h' || unit === 'hour') cutoff.setHours(cutoff.getHours() - value);
            else if (unit === 'm' || unit === 'minute') cutoff.setMinutes(cutoff.getMinutes() - value);
        }
        data = data.filter((item) => {
            const dateStr = item.startDate ?? item.created_at;
            if (!dateStr) return false;
            return new Date(dateStr) >= cutoff;
        });

        // console.log("------------data--------------------", data);
    }

    const getItemTimestamp = (item) => {
        const ts = item.startDate ?? item.created_at;
        if (ts == null) return null;
        if (typeof ts === 'number') return Number.isFinite(ts) ? ts : null;
        const parsed = parseInt(ts, 10);
        if (!isNaN(parsed)) return parsed;
        const d = new Date(ts);
        return isNaN(d.getTime()) ? null : d.getTime();
    };

    if (startDate != null && Number.isFinite(startDate)) {
        data = data.filter((item) => {
            const itemTime = getItemTimestamp(item);
            return itemTime != null && itemTime >= startDate;
        });
    }

    if (endDate != null && Number.isFinite(endDate)) {
        data = data.filter((item) => {
            const itemTime = getItemTimestamp(item);
            return itemTime != null && itemTime <= endDate;
        });
    }

    // Newest sessions first so page 0 / dashboard top-N match "latest" history
    data = [...data].sort((a, b) => {
        const ta = getItemTimestamp(a) ?? 0;
        const tb = getItemTimestamp(b) ?? 0;
        return tb - ta;
    });

    return paginationHelper({
        data,
        page,
        limit,
        search,
        searchable: ['username', 'connectionName', 'identifier', 'connectionIdentifier']
    });
}

// Same API as historyConnections list; after getting data, filter by interval
service.historyConnectionsExport = async ({ token, search_query = '', interval = '1d', search = '' }) => {
    try {
        const historyConnectionData = await getHelperFunction({ url: BACKEND_API.GET_HISTORY_CONNECTIONS(search_query), token });
        if (historyConnectionData.status !== 200) return historyConnectionData;

        let data = normalizeToArray(historyConnectionData?.data).filter(
            (c) => c.username && c.username.trim() !== '',
        );

        if (search) {
            data = data.filter((item) => {
                return item.username.toLowerCase().includes(search.toLowerCase()) || item.connectionName.toLowerCase().includes(search.toLowerCase()) || item.identifier.toLowerCase().includes(search.toLowerCase()) || item.connectionIdentifier.toLowerCase().includes(search.toLowerCase());
            });
        }

        if (interval) {
            const cutoff = new Date();
            const match = String(interval).match(/^(\d+)\s*(d|day|h|hour|m|minute)s?$/i);
            if (match) {
                const value = parseInt(match[1], 10);
                const unit = (match[2] || 'd').toLowerCase();
                if (unit === 'd' || unit === 'day') cutoff.setDate(cutoff.getDate() - value);
                else if (unit === 'h' || unit === 'hour') cutoff.setHours(cutoff.getHours() - value);
                else if (unit === 'm' || unit === 'minute') cutoff.setMinutes(cutoff.getMinutes() - value);
            }
            data = data.filter((item) => {
                const dateStr = item.startDate ?? item.created_at;
                if (!dateStr) return false;
                return new Date(dateStr) >= cutoff;
            });
        }

        data = data.map(
            ({
                logs,
                attributes,
                sharingProfileIdentifier,
                sharingProfileName,
                identifier,
                uuid,
                active,
                ...rest
            }) => rest,
        );

        return { status: 200, data };
    } catch (error) {
        console.error("Error fetching history connections export:", error);
        return { status: 500, message: error?.message || "Failed to export history connections" };
    }
}


const normalizeGuacamoleUsersList = (data) => {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') return Object.values(data);
    return [];
};

const buildMergedUsersMap = (postgresUsersArray = [], ldapUsersArray = []) => {
    const mergedUsersMap = new Map();

    const upsertUser = (user, datasource) => {
        if (!user || typeof user !== 'object') return;
        const username = user.username || user.name;
        if (!username) return;

        const tagged = { ...user, datasource };
        const existing = mergedUsersMap.get(username);
        if (!existing) {
            mergedUsersMap.set(username, tagged);
            return;
        }

        const mergedAttributes = {
            ...(existing.attributes || {}),
            ...(user.attributes || {}),
        };
        mergedUsersMap.set(username, {
            ...existing,
            ...user,
            datasource: existing.datasource && datasource !== existing.datasource
                ? `${existing.datasource}+${datasource}`
                : (existing.datasource || datasource),
            attributes: mergedAttributes,
        });
    };

    postgresUsersArray.forEach((user) => upsertUser(user, 'postgres'));
    ldapUsersArray.forEach((user) => upsertUser(user, 'ldap'));

    return mergedUsersMap;
};

const flattenUserListFields = (user) => ({
    ...user,
    fullname: String(user?.attributes?.['guac-full-name'] || '').trim(),
    emailAddress: getUserEmailFromRecord(user),
    organization: String(user?.attributes?.['guac-organization'] || '').trim(),
});

const enrichMergedUsersWithAdProfiles = async (mergedUsersMap) => {
    const adCache = new Map();

    for (const [username, user] of mergedUsersMap) {
        const missingName = !String(user?.attributes?.['guac-full-name'] || '').trim();
        const missingOrg = !String(user?.attributes?.['guac-organization'] || '').trim();
        const missingEmail = !getUserEmailFromRecord(user);

        let next = user;
        if (missingName || missingOrg || missingEmail) {
            const cacheKey = String(username).trim().toLowerCase();
            if (!adCache.has(cacheKey)) {
                adCache.set(cacheKey, await fetchAdLdapProfileByUsername(username));
            }
            const adProfile = adCache.get(cacheKey);
            if (adProfile && Object.keys(adProfile).length) {
                next = mergeGuacamoleUserDetail(user, { username, attributes: adProfile });
            }
        }

        next = applyGuacamoleProfileFallbacks(next);
        mergedUsersMap.set(username, flattenUserListFields(next));
    }
};

const getUserEmailFromRecord = (user) => {
    if (!user || typeof user !== 'object') return '';

    const fromAttributes = user.attributes?.['guac-email-address'];
    if (fromAttributes) return String(fromAttributes).trim();

    if (user.emailAddress) return String(user.emailAddress).trim();
    if (user.email) return String(user.email).trim();

    return '';
};

const normalizeEmailAddress = (email) => String(email || '').trim().toLowerCase();

const loadCybersioEmailsByUsername = async () => {
    try {
        const result = await queryCybersio(`
            SELECT LOWER(user_name) AS username, user_email
            FROM users
            WHERE COALESCE(is_deleted, false) = false
        `);
        const emailsByUsername = new Map();
        for (const row of result?.rows || []) {
            const username = String(row.username || '').trim().toLowerCase();
            const email = String(row.email || '').trim();
            if (username && email) emailsByUsername.set(username, email);
        }
        return emailsByUsername;
    } catch (error) {
        console.warn('[users] Failed to load Cybersio emails:', error?.message);
        return new Map();
    }
};

const applyCanonicalEmailToUser = (user, canonicalEmail) => {
    if (!user || !canonicalEmail) return user;
    return {
        ...user,
        attributes: {
            ...(user.attributes || {}),
            'guac-email-address': canonicalEmail,
        },
    };
};

/**
 * Users the session can see, across the Guacamole and the LDAP/AD datasource.
 *
 * One source of truth for "who exists for this session": the Users table and
 * the dashboard's user count both use it, so the card can never show a
 * different number than the table below it.
 */
const loadMergedUserRecords = async (token) => {
    const [usersData, ldapUsersData] = await Promise.all([
        getHelperFunction({ url: BACKEND_API.GET_USERS, token }),
        getHelperFunction({ url: BACKEND_API.GET_LDAP_USERS, token }),
    ]);

    const postgresUsersArray = usersData?.status === 200
        ? normalizeGuacamoleUsersList(usersData?.data)
        : [];
    const ldapUsersArray = ldapUsersData?.status === 200
        ? normalizeGuacamoleUsersList(ldapUsersData?.data)
        : [];

    const mergedUsersMap = buildMergedUsersMap(postgresUsersArray, ldapUsersArray);

    return {
        ok: usersData?.status === 200,
        response: usersData,
        mergedUsersMap,
        users: Array.from(mergedUsersMap.values()),
    };
};

const loadMergedUsers = async (token) => {
    const { ok, response, mergedUsersMap, users } = await loadMergedUserRecords(token);
    if (!ok) {
        return { ok: false, response };
    }

    return {
        ok: true,
        mergedUsersMap,
        users,
    };
};

const findUserByEmail = (users, email, { excludeUsername } = {}) => {
    const normalizedEmail = normalizeEmailAddress(email);
    if (!normalizedEmail) return null;

    const excludedUsername = String(excludeUsername || '').trim().toLowerCase();

    return users.find((user) => {
        const username = String(user?.username || user?.name || '').trim().toLowerCase();
        if (excludedUsername && username === excludedUsername) return false;

        const existingEmail = normalizeEmailAddress(getUserEmailFromRecord(user));
        return existingEmail === normalizedEmail;
    }) || null;
};

service.users = async ({ token, page = 0, limit = 10, search = '' }) => {
    const usersResult = await loadMergedUsers(token);
    if (!usersResult.ok) return usersResult.response;

    const { mergedUsersMap } = usersResult;

    const roleMap = new Map();
    try {
        const roleRes = await query(`
            SELECT ge.name AS username,
                   MIN(CASE
                       WHEN gsp.permission = 'ADMINISTER' THEN 'Administrator'
                       WHEN gsp.permission = 'AUDIT'      THEN 'Auditor'
                   END) AS role
            FROM guacamole_entity ge
            JOIN guacamole_system_permission gsp ON gsp.entity_id = ge.entity_id
            WHERE ge.type = 'USER'
              AND gsp.permission IN ('ADMINISTER', 'AUDIT')
            GROUP BY ge.name
        `);
        for (const row of roleRes.rows || []) {
            roleMap.set(row.username, row.role);
        }
    } catch (roleErr) {
        console.warn('[users] Failed to fetch roles:', roleErr.message);
    }

    const cybersioEmails = await loadCybersioEmailsByUsername();

    for (const [username, user] of mergedUsersMap) {
        user.role = roleMap.get(username) || 'User';
        const guacamoleEmail = getUserEmailFromRecord(user);
        const cybersioEmail = cybersioEmails.get(String(username).trim().toLowerCase()) || '';
        const canonicalEmail = resolveCanonicalEmail({
            username,
            guacamoleEmail,
            cybersioEmail,
        });
        if (canonicalEmail && canonicalEmail !== guacamoleEmail) {
            const updated = applyCanonicalEmailToUser(user, canonicalEmail);
            user.attributes = updated.attributes;
        }
    }

    await enrichMergedUsersWithAdProfiles(mergedUsersMap);

    const usersArray = Array.from(mergedUsersMap.values()).sort((a, b) =>
        String(a.username || a.name || '').localeCompare(
            String(b.username || b.name || ''),
            undefined,
            { sensitivity: 'base' }
        )
    );

    return {
        status: 200,
        ...paginationHelper({
            data: usersArray,
            page: page,
            limit: limit,
            search: search,
            searchable: ['username', 'fullname', 'emailAddress', 'organization']
        })
    };
}

// Subtracts 5 hours 30 minutes (IST offset) from a HHMM time string, wrapping around midnight
const addISTOffset = (hhmm) => {
    const h = parseInt(hhmm.slice(0, 2), 10);
    const m = parseInt(hhmm.slice(2, 4), 10);
    const totalMinutes = h * 60 + m - 330; // 330 = 5h 30m

    let dayOffset = 0;
    if (totalMinutes < 0) {
        dayOffset = -1;
    } else if (totalMinutes >= 24 * 60) {
        dayOffset = 1;
    }

    const adjustedMinutes = ((totalMinutes % (212344 * 60)) + 24 * 60) % (24 * 60); // handle negative wrap
    const newH = Math.floor(adjustedMinutes / 60);
    const newM = adjustedMinutes % 60;
    return {
        time: `${String(newH).padStart(2, '0')}${String(newM).padStart(2, '0')}`,
        dayOffset
    };
};

// Transforms "dayOfWeek:HHMM-HHMM,..." by subtracting IST offset from each time part
const addISTOffsetToTimeRestriction = (timeStr) => {
    if (!timeStr || typeof timeStr !== 'string' || !timeStr.trim()) return timeStr;
    const entries = timeStr.split(/[;,]/).map((range) => range.trim()).filter(Boolean);
    return entries.map(range => {
        const colonIdx = range.indexOf(':');
        if (colonIdx === -1) return range;

        let day = parseInt(range.slice(0, colonIdx), 10);
        const times = range.slice(colonIdx + 1).split('-');
        if (times.length !== 2) return range;

        if (isNaN(day)) {
            return `${range.slice(0, colonIdx)}:${addISTOffset(times[0]).time}-${addISTOffset(times[1]).time}`;
        }

        const startResult = addISTOffset(times[0]);
        const endResult = addISTOffset(times[1]);

        day = day + startResult.dayOffset;
        if (day < 1) day += 7;
        else if (day > 7) day -= 7;

        return `${day}:${startResult.time}-${endResult.time}`;
    }).join(';');
};
// Applies IST (-5:30) offset to guac-restrict-time fields in data.attributes
const applyTimeOffsetToParams = (data) => {
    if (!data?.attributes) return data;
    const attrs = { ...data.attributes };
    if (attrs['guac-restrict-time-allowed']) {
        attrs['guac-restrict-time-allowed'] = addISTOffsetToTimeRestriction(attrs['guac-restrict-time-allowed']);
    }
    if (attrs['guac-restrict-time-denied']) {
        attrs['guac-restrict-time-denied'] = addISTOffsetToTimeRestriction(attrs['guac-restrict-time-denied']);
    }
    return { ...data, attributes: attrs };
};

// createUser
service.createUser = async (data, token, currentUser, options = {}) => {
    console.log("createUser called with data:", data, "currentUser:", currentUser , token);

    const email = data?.attributes?.['guac-email-address'] || data?.email;
    const normalizedEmail = normalizeEmailAddress(email);

    if (normalizedEmail) {
        const usersResult = await loadMergedUsers(token);
        if (!usersResult.ok) {
            return usersResult.response;
        }

        const existingUser = findUserByEmail(usersResult.users, normalizedEmail);
        if (existingUser) {
            return {
                status: 409,
                success: false,
                message: 'A user with this email address already exists',
            };
        }
    }

    const skipPeer = options.skipCybersioSync || !isCybersioPeerConfigured();
    let createdOnCybersio = false;
    if (!skipPeer) {
        const gate = await provisionCybersioUserStrict({
            username: data?.username,
            password: data?.password,
            email: normalizedEmail || email,
            fullName: data?.attributes?.['guac-full-name'],
        });
        if (!gate.ok) {
            return {
                status: gate.status || 502,
                success: false,
                message: gate.message || 'Failed to sync user with CyberSIO',
            };
        }
        createdOnCybersio = Boolean(gate.created);
    }

    const transformedData = applyTimeOffsetToParams(data);
    const result = await postHelperFunction({ url: BACKEND_API.GET_USERS, data: transformedData, token });

    const created = result?.status === 200 || result?.status === 201;
    if (!created && createdOnCybersio) {
        await deleteCybersioUserStrict(data?.username);
    }

    if (created) {
        logAdminActivity({
            action: 'CREATE_USER',
            target: data?.username || 'unknown',
            detail: `New user created: ${data?.username}`,
            ...activityActor(currentUser)
        }, { before: null, after: transformedData });
        if (data?.username && result && typeof result === 'object') {
            result.guacamolePermissionSync = await syncGuacamoleSystemPermissions(data.username);
        }
    }
    return result;
}


// createUserWithAdminToken — service-to-service; uses TBPAM_CORE_API_ADMIN_* env credentials
service.createUserWithAdminToken = async (data, currentUser) => {
    const token = await getAdminToken();
    console.log("createUserWithAdminToken called with data:", data, "currentUser:", currentUser , token);
    return service.createUser(data, token, currentUser, { skipCybersioSync: true });
}

// Adds 5 hours 30 minutes (IST offset) to a HHMM time string, wrapping around midnight
const removeISTOffset = (hhmm) => {
    
    const h = parseInt(hhmm.slice(0, 2), 10);
    const m = parseInt(hhmm.slice(2, 4), 10);
    const totalMinutes = h * 60 + m + 330; // 330 = 5h 30m

    let dayOffset = 0;
    if (totalMinutes < 0) {
        dayOffset = -1;
    } else if (totalMinutes >= 24 * 60) {
        dayOffset = 1;
    }

    const adjustedMinutes = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60); // handle negative wrap
    const newH = Math.floor(adjustedMinutes / 60);
    const newM = adjustedMinutes % 60;
    return {
        time: `${String(newH).padStart(2, '0')}${String(newM).padStart(2, '0')}`,
        dayOffset
    };
};

// Transforms "dayOfWeek:HHMM-HHMM,..." by adding IST offset to each time part
const removeISTOffsetFromTimeRestriction = (timeStr) => {
    if (!timeStr || typeof timeStr !== 'string' || !timeStr.trim()) return timeStr;
    const entries = timeStr.split(/[;,]/).map((range) => range.trim()).filter(Boolean);
    return entries.map(range => {
        const colonIdx = range.indexOf(':');
        if (colonIdx === -1) return range;

        let day = parseInt(range.slice(0, colonIdx), 10);
        const times = range.slice(colonIdx + 1).split('-');
        if (times.length !== 2) return range;

        if (isNaN(day)) {
            return `${range.slice(0, colonIdx)}:${removeISTOffset(times[0]).time}-${removeISTOffset(times[1]).time}`;
        }

        const startResult = removeISTOffset(times[0]);
        const endResult = removeISTOffset(times[1]);

        day = day + startResult.dayOffset;
        if (day < 1) day += 7;
        else if (day > 7) day -= 7;

        return `${day}:${startResult.time}-${endResult.time}`;
    }).join(';');
};

const applyReverseTimeOffsetToParams = (data) => {
    if (!data?.attributes) return data;
    const attrs = { ...data.attributes };
    if (attrs['guac-restrict-time-allowed']) {
        attrs['guac-restrict-time-allowed'] = removeISTOffsetFromTimeRestriction(attrs['guac-restrict-time-allowed']);
    }
    if (attrs['guac-restrict-time-denied']) {
        attrs['guac-restrict-time-denied'] = removeISTOffsetFromTimeRestriction(attrs['guac-restrict-time-denied']);
    }
    return { ...data, attributes: attrs };
};

const findGuacamoleUserById = (users, id) => {
    const normalizedId = String(id ?? '').toLowerCase();
    if (!normalizedId) return null;

    return users.find((user) => {
        if (!user || typeof user !== 'object') return false;
        const candidates = [user.username, user.name, user.identifier];
        return candidates.some((value) => value != null && String(value).toLowerCase() === normalizedId);
    }) || null;
};

const GUAC_PROFILE_ATTRIBUTE_KEYS = [
    'guac-full-name',
    'guac-email-address',
    'guac-organization',
    'guac-organizational-role',
];

const mergeGuacamoleUserDetail = (primary, ldapRecord) => {
    if (!primary && ldapRecord) return ldapRecord;
    if (!ldapRecord) return primary;

    const mergedAttributes = { ...(primary?.attributes || {}) };
    const ldapAttributes = ldapRecord?.attributes || {};

    for (const [key, value] of Object.entries(ldapAttributes)) {
        const normalized = value == null ? '' : String(value).trim();
        if (normalized) {
            mergedAttributes[key] = value;
        }
    }

    for (const key of GUAC_PROFILE_ATTRIBUTE_KEYS) {
        const ldapValue = ldapAttributes[key];
        const ldapNormalized = ldapValue == null ? '' : String(ldapValue).trim();
        const existing = mergedAttributes[key];
        const existingNormalized = existing == null ? '' : String(existing).trim();
        if (ldapNormalized && !existingNormalized) {
            mergedAttributes[key] = ldapValue;
        }
    }

    return {
        ...primary,
        ...ldapRecord,
        username: primary?.username || ldapRecord?.username,
        disabled: primary?.disabled ?? ldapRecord?.disabled,
        attributes: mergedAttributes,
    };
};

const applyGuacamoleProfileFallbacks = (userDetail) => {
    if (!userDetail) return userDetail;

    const username = String(userDetail.username || '').trim();
    const attributes = { ...(userDetail.attributes || {}) };

    if (!String(attributes['guac-full-name'] || '').trim()) {
        attributes['guac-full-name'] = humanizeUsername(username) || username;
    }

    if (!String(attributes['guac-email-address'] || '').trim() && username) {
        attributes['guac-email-address'] = attributes['guac-email-address'] || '';
    }

    return { ...userDetail, attributes };
};

const enrichUserDetailFromAd = async (userDetail, username, adProfile = undefined) => {
    const profile = adProfile === undefined ? await fetchAdLdapProfileByUsername(username) : adProfile;
    if (!profile || !Object.keys(profile).length) {
        return userDetail;
    }
    return mergeGuacamoleUserDetail(userDetail, {
        username,
        attributes: profile,
    });
};

const fetchLdapUserByUsername = async (username, token) => {
    const id = String(username || '').trim();
    if (!id) return null;

    const direct = await getHelperFunction({
        url: BACKEND_API.LDAP_USER_DETAIL(id),
        token,
    }).catch(() => null);

    if (direct?.status === 200 && direct?.data) {
        return direct.data;
    }

    const list = await getHelperFunction({ url: BACKEND_API.GET_LDAP_USERS, token }).catch(() => null);
    if (list?.status === 200) {
        return findGuacamoleUserById(normalizeGuacamoleUsersList(list.data), id);
    }

    return null;
};

service.getUser = async (id, token) => {
    const tokenInfo = await resolvePamTokenInfo(token);
    const dataSource = tokenInfo?.dataSource;

    const user_detail_res = await getHelperFunction({ url: BACKEND_API.USER_DETAIL(id), token });
    const user_permissions = await getHelperFunction({ url: BACKEND_API.USER_PERMISSIONS(id), token });
    const user_user_groups = await getHelperFunction({ url: BACKEND_API.USER_USER_GROUPS(id), token });
    // const user_effective_permissions = await getHelperFunction({ url: BACKEND_API.USER_EFFECTIVE_PERMISSIONS(id), token });
    const user_effective_connections_res = await query(
        `SELECT DISTINCT
            ge.name AS username,
            gcp.connection_id,
            gc.connection_name
         FROM guacamole_entity ge
         JOIN guacamole_connection_permission gcp
            ON ge.entity_id = gcp.entity_id
         JOIN guacamole_connection gc
            ON gcp.connection_id = gc.connection_id
         WHERE ge.name = $1
           AND ge.type = 'USER'
           AND gcp.permission = 'READ'
         ORDER BY gcp.connection_id ASC`,
        [id],
    ).catch((error) => {
        console.error("Error fetching user effective connections:", error?.message || error);
        return null;
    });

    let user_detail_data = user_detail_res?.data;
    let userIdentitySource = dataSource === 'ldap' ? 'ldap' : 'postgresql';
    let adProfile;

    if (dataSource === 'ldap') {
        const ldapUsersData = await getHelperFunction({ url: BACKEND_API.GET_LDAP_USERS, token });
        if (ldapUsersData?.status === 200) {
            const ldapUser = findGuacamoleUserById(normalizeGuacamoleUsersList(ldapUsersData.data), id);
            if (ldapUser) {
                const hadJdbcDetail = Boolean(user_detail_data);
                user_detail_data = user_detail_data
                    ? { ...user_detail_data, ...ldapUser }
                    : ldapUser;
                if (hadJdbcDetail) userIdentitySource = 'ldap-postgresql';
            }
        }
    }

    /* A user created in the identity service has no Guacamole row until it
       logs in for the first time. It is listed in the Users table all the
       same, so the record has to be readable here as well - otherwise the
       edit form opens empty. */
    if (!user_detail_data) {
        const ldapUser = await fetchLdapUserByUsername(id, token);
        adProfile = await fetchAdLdapProfileByUsername(id);
        const adRecord = adProfile && Object.keys(adProfile).length
            ? { username: id, attributes: adProfile }
            : null;
        const fallback = mergeGuacamoleUserDetail(ldapUser, adRecord);
        if (fallback) {
            user_detail_data = fallback;
            userIdentitySource = 'ldap';
        }
    }

    if (user_detail_data) {
        user_detail_data = await enrichUserDetailFromAd(user_detail_data, id, adProfile);
        user_detail_data = applyGuacamoleProfileFallbacks(user_detail_data);
    }

    if (user_detail_data) {
        const guacamoleEmail = getUserEmailFromRecord(user_detail_data);
        try {
            const reconcile = await reconcileEmailsWithCybersio(id, guacamoleEmail);
            const canonicalEmail = reconcile.canonicalEmail;
            if (
                canonicalEmail &&
                canonicalEmail !== guacamoleEmail &&
                !isPlaceholderEmail(canonicalEmail, id)
            ) {
                const persistPayload = applyCanonicalEmailToUser(user_detail_data, canonicalEmail);
                await putHelperFunction({
                    url: BACKEND_API.UPDATE_USER(id),
                    data: persistPayload,
                    token,
                }).catch((persistError) => {
                    console.warn(
                        `[CybersioSync] Failed to persist canonical email for "${id}": ${persistError?.message}`,
                    );
                });
                user_detail_data = persistPayload;
            }
        } catch (reconcileError) {
            console.warn(
                `[CybersioSync] Failed to reconcile email for "${id}": ${reconcileError?.message}`,
            );
        }

        user_detail_data = flattenUserListFields(user_detail_data);
        user_detail_data = applyReverseTimeOffsetToParams(user_detail_data);
    }

    const user_effective_connections = (user_effective_connections_res?.rows || []).map((row) => ({
        connection_id: row.connection_id,
        connection_name: row.connection_name,
    }));


    return {
        status: 200,
        message: "User details fetched successfully",
        data: {
            user_detail: user_detail_data,
            userIdentitySource,
            user_permissions: user_permissions?.data,
            user_user_groups: user_user_groups?.data,
            user_effective_connections: user_effective_connections,
            dataSource: dataSource || null,
            availableDataSources: tokenInfo?.availableDataSources || null,
        }
    }
}

// updateUser
service.updateUser = async (id, data, token, currentUser, options = {}) => {
    const transformedData = options.skipTimeOffset ? data : applyTimeOffsetToParams(data);
    const beforeRes = await getHelperFunction({ url: BACKEND_API.USER_DETAIL(id), token }).catch(() => null);
    const before = beforeRes?.data ?? null;
    const username = String(data.username || before?.username || id || '').trim();
    const email = data?.attributes?.['guac-email-address']
        || getUserEmailFromRecord(transformedData)
        || getUserEmailFromRecord(before);
    const normalizedEmail = normalizeEmailAddress(email);

    if (normalizedEmail) {
        const usersResult = await loadMergedUsers(token);
        if (!usersResult.ok) {
            return usersResult.response;
        }
        const existingUser = findUserByEmail(usersResult.users, normalizedEmail, { excludeUsername: username });
        if (existingUser) {
            return {
                status: 409,
                success: false,
                message: 'A user with this email address already exists',
            };
        }
    }

    /* PAM only: the update never writes back to the identity service. Name,
       user name, email and password belong to CyberSIO - they are mirrored
       into PAM and changed there, not the other way round. */

    const result = await putHelperFunction({ url: BACKEND_API.UPDATE_USER(id), data: transformedData, token });

    /* A user created in the identity service has no Guacamole row until it
       logs in for the first time - the edit form can be opened for it, so it
       has to be savable as well. Create the account, then write the edit. */
    let updateResult = result;
    if (isGuacamoleUserNotFound(result, username)) {
        const createResult = await service.createUser(
            { username, attributes: {} },
            token,
            currentUser || { username: 'system' },
            { skipCybersioSync: true },
        );
        const userReady =
            createResult?.status === 200
            || createResult?.status === 201
            || createResult?.status === 409;

        if (!userReady) {
            return createResult;
        }

        updateResult = await putHelperFunction({ url: BACKEND_API.UPDATE_USER(id), data: transformedData, token });
    }

    if (updateResult?.status === 200 || updateResult?.status === 204) {
        const after = updateResult?.data ?? notificationService.mergeActivitySnapshot(before, transformedData);
        logAdminActivity({
            action: options.auditAction || 'UPDATE_USER',
            target: options.auditTarget || `User ID: ${id}`,
            detail: options.auditDetail || `User updated: ID ${id}`,
            ...activityActor(currentUser)
        }, { before, after });
        if (username && updateResult && typeof updateResult === 'object') {
            updateResult.guacamolePermissionSync = await syncGuacamoleSystemPermissions(username);
        }
    }
    return updateResult;
}

service.updateCybersioUserByUsername = async (payload = {}, currentUser = null) => {
    const username = String(payload?.username || '').trim();
    const password = payload?.password;
    const email = payload?.email || payload?.attributes?.['guac-email-address'];
    const hasProfileUpdate = Object.prototype.hasOwnProperty.call(payload, 'disabled')
        || Boolean(payload?.attributes && Object.keys(payload.attributes).length);

    if (!username) {
        return {
            success: false,
            status: 400,
            message: 'username is required',
        };
    }

    if (!password && !email && !hasProfileUpdate) {
        return {
            success: false,
            status: 400,
            message: 'username and at least one of password, email, disabled, or attributes are required',
        };
    }

    const token = await getAdminToken();
    const existingRes = await getHelperFunction({ url: BACKEND_API.USER_DETAIL(username), token }).catch(() => null);
    let existing = existingRes?.data ?? null;

    if (!existing) {
        if (!password) {
            return {
                success: false,
                status: 404,
                message: `User not found for username: ${username}`,
            };
        }
        const created = await service.createUser(
            {
                username,
                password,
                attributes: {
                    'guac-email-address': email || '',
                },
            },
            token,
            currentUser,
            { skipCybersioSync: true },
        );
        if (created?.status !== 200 && created?.status !== 201) {
            return created;
        }
        const createdRes = await getHelperFunction({ url: BACKEND_API.USER_DETAIL(username), token }).catch(() => null);
        existing = createdRes?.data ?? { username, attributes: { 'guac-email-address': email || '' } };
        if (!payload.disabled && !(payload.attributes && Object.keys(payload.attributes).length)) {
            return created;
        }
    }

    const updatePayload = {
        ...existing,
        username: existing.username || username,
        attributes: {
            ...(existing.attributes || {}),
            ...(payload.attributes || {}),
        },
    };

    console.log("existing>>>>>>", existing);
    console.log("payload>>>>>>", payload);

    if (Object.prototype.hasOwnProperty.call(payload, 'disabled')) {
        updatePayload.disabled = payload.disabled;
    }
    if (password) {
        updatePayload.password = password;
    }
    if (email) {
        updatePayload.attributes['guac-email-address'] = email;
    }

     console.log("updatePayload>>>>>>", updatePayload);

    delete updatePayload.email;

    const action = password && email
        ? 'UPDATE_USER_CREDENTIALS'
        : password
            ? 'UPDATE_USER_PASSWORD'
            : email
                ? 'UPDATE_USER_EMAIL'
                : 'UPDATE_USER';
    const detail = password && email
        ? `Password and email updated for user: ${username}`
        : password
            ? `Password updated for user: ${username}`
            : email
                ? `Email updated for user: ${username}`
                : `User updated from Cybersio: ${username}`;


     console.log("this is the token>>>>>>", token , currentUser , action , detail , username , updatePayload);
     const result = await service.updateUser(username, updatePayload, token, currentUser, {
        skipTimeOffset: true,
        auditAction: action,
        auditTarget: username,
        auditDetail: detail,
    });
    console.log("this is the result>>>>>>", result);
    return result;
}

// updateUserWithAdminToken — service-to-service; uses TBPAM_CORE_API_ADMIN_* env credentials
service.updateUserWithAdminToken = async (id, data, currentUser, options = {}) => {
    const token = await getAdminToken();
    return service.updateUser(id, data, token, currentUser, options);
}

// deleteUser
service.deleteUser = async (id, token, currentUser, options = {}) => {
    const beforeRes = await getHelperFunction({ url: BACKEND_API.USER_DETAIL(id), token }).catch(() => null);
    const before = beforeRes?.data ?? null;
    const username = String(before?.username || '').trim()
        || (/^\d+$/.test(String(id || '').trim()) ? '' : String(id || '').trim());

    const result = await deleteHelperFunction({ url: BACKEND_API.UPDATE_USER(id), token });
    const deleted = result?.status === 200 || result?.status === 204;
    /* A user that lives only in the identity service has no Guacamole row -
       there is nothing to delete on the PAM side, but the identity still has
       to go. */
    const missingOnPam = result?.status === 404;

    let cybersio = null;
    if (deleted || missingOnPam) {
        logAdminActivity({
            action: 'DELETE_USER',
            target: username || `User ID: ${id}`,
            detail: `User deleted: ${username || id}`,
            ...activityActor(currentUser)
        }, { before, after: null });

        /* The identity in CyberSIO has to go as well - a PAM account that is
           deleted while the identity service still holds the user can simply
           log in again. Skipped when the delete itself came from CyberSIO
           (the service-to-service path), otherwise the two services would
           call each other in a loop. */
        if (!options.skipCybersioDelete) {
            cybersio = await deleteCybersioUserByUsername({
                username,
                userBearer: options.userBearer || '',
            });
            if (!cybersio?.ok) {
                console.warn(
                    `[Users] CyberSIO delete failed for "${username}": ${cybersio?.message || 'unknown error'}`,
                );
            }
        }
    }

    if (missingOnPam && !deleted) {
        return {
            status: 200,
            success: true,
            message: 'User deleted - no PAM account existed',
            data: null,
            cybersioDelete: cybersio,
        };
    }

    if (result && typeof result === 'object' && cybersio) {
        result.cybersioDelete = cybersio;
    }
    return result;
}

service.deleteUserByUsername = async (payload = {}, currentUser = null) => {
    const username = payload?.username;

    if (!username) {
        return {
            success: false,
            status: 400,
            message: 'username is required',
        };
    }

    const token = await getAdminToken();

    /* This is the CyberSIO -> PAM delete notification: the identity service
       is the caller, so it must not be called back. */
    const result = await service.deleteUser(username, token, currentUser, { skipCybersioDelete: true });

    if (result?.status === 200 || result?.status === 204) {
        logAdminActivity({
            action: 'DELETE_USER_BY_USERNAME',
            target: username,
            detail: `User deleted by username: ${username}`,
            ...activityActor(currentUser)
        }, { before: null, after: null });
    }

    return result;
}

// groups


const enrichUserGroupsForList = async (groupsArray) => {
    if (!groupsArray?.length) return groupsArray;

    try {
        const [statsRes, permRes] = await Promise.all([
            query(`
                SELECT ge.name AS identifier,
                    COUNT(DISTINCT CASE WHEN me.type = 'USER' THEN ugm.member_entity_id END)::int AS member_user_count,
                    COUNT(DISTINCT CASE WHEN me.type = 'USER_GROUP' THEN ugm.member_entity_id END)::int AS member_group_count
                FROM guacamole_entity ge
                INNER JOIN guacamole_user_group gug ON gug.entity_id = ge.entity_id
                LEFT JOIN guacamole_user_group_member ugm ON ugm.user_group_id = gug.user_group_id
                LEFT JOIN guacamole_entity me ON me.entity_id = ugm.member_entity_id
                WHERE ge.type = 'USER_GROUP'
                GROUP BY ge.name
            `),
            query(`
                SELECT ge.name AS identifier,
                    string_agg(DISTINCT gsp.permission::text, ', ' ORDER BY gsp.permission::text) AS system_permissions
                FROM guacamole_entity ge
                INNER JOIN guacamole_system_permission gsp ON gsp.entity_id = ge.entity_id
                WHERE ge.type = 'USER_GROUP'
                GROUP BY ge.name
            `),
        ]);

        const statsByName = new Map((statsRes.rows || []).map((r) => [r.identifier, r]));
        const permsByName = new Map((permRes.rows || []).map((r) => [r.identifier, r.system_permissions]));

        return groupsArray.map((group) => {
            const id = group?.identifier;
            const stats = statsByName.get(id);
            const systemPermissions = permsByName.get(id) || '';
            return {
                ...group,
                memberUserCount: stats?.member_user_count ?? 0,
                memberGroupCount: stats?.member_group_count ?? 0,
                systemPermissions,
            };
        });
    } catch (err) {
        console.warn('[groups] list enrichment failed:', err.message);
        return groupsArray;
    }
};

service.groups = async ({ token, page = 0, limit = 10, search = '' }) => {
    const groupsData = await getHelperFunction({ url: BACKEND_API.GET_GROUPS, token });

    if (groupsData.status !== 200) return groupsData;

    // Convert object to array if needed
    const groupsArray = Array.isArray(groupsData?.data)
        ? groupsData.data
        : Object.values(groupsData?.data || {});

    const enrichedGroups = await enrichUserGroupsForList(groupsArray);

    return {
        status: 200,
        ...paginationHelper({
            data: enrichedGroups,
            page: page,
            limit: limit,
            search: search,
            searchable: ['identifier', 'systemPermissions']
        })
    };
}

// createGroup
service.createGroup = async (data, token, currentUser) => {
    const result = await postHelperFunction({ url: BACKEND_API.GET_GROUPS, data: data, token });
    if (result?.status === 200 || result?.status === 201) {
        logAdminActivity({
            action: 'CREATE_GROUP',
            target: data?.identifier || 'unknown',
            detail: `New group created: ${data?.identifier}`,
            ...activityActor(currentUser)
        }, { before: null, after: data });
    }
    return result;
}

service.updateGroup = async (id, data, token, currentUser) => {
    const beforeRes = await getHelperFunction({ url: BACKEND_API.USER_GROUP_UPDATE(id), token }).catch(() => null);
    const before = beforeRes?.data ?? null;
    const result = await putHelperFunction({ url: BACKEND_API.USER_GROUP_UPDATE(id), data, token });
    if (result?.status === 200 || result?.status === 204) {
        const after = result?.data ?? notificationService.mergeActivitySnapshot(before, data);
        logAdminActivity({
            action: 'UPDATE_GROUP',
            target: `Group ID: ${id}`,
            detail: `Group updated: ID ${id}`,
            ...activityActor(currentUser)
        }, { before, after });
    }
    return result;
}

service.groupPermission = async (id, data, token) => {
    console.log("id>>>>>>", id)
    return await pathcHelperFunction({ url: BACKEND_API.USER_GROUP_PERMISSION(id), data, token })
}

service.groupUserGroup = async (id, data, token) => {
    return await pathcHelperFunction({ url: BACKEND_API.USER_GROUPS_PATCH(id), data, token })
}

service.memberUsers = async (id, data, token) => {
    return await pathcHelperFunction({ url: BACKEND_API.USER_GROUPS_MEMBERS(id), data, token });
}

service.memberUserGroups = async (id, data, token) => {
    return await pathcHelperFunction({ url: BACKEND_API.USER_GROUP_MEMBER_GROUPS(id), data, token });
}


service.groupsDetail = async (id, token) => {
    const group_detail = await getHelperFunction({ url: BACKEND_API.USER_GROUP_UPDATE(id), token })
    const group_permission = await getHelperFunction({ url: BACKEND_API.USER_GROUP_PERMISSION(id), token })
    const group_user_groups = await getHelperFunction({ url: BACKEND_API.USER_GROUPS_PATCH(id), token })
    const group_members = await getHelperFunction({ url: BACKEND_API.USER_GROUPS_MEMBERS(id), token })
    const group_member_groups = await getHelperFunction({ url: BACKEND_API.USER_GROUP_MEMBER_GROUPS(id), token });

    return {
        status: group_detail?.status || 200,
        data: {
            group_detail: group_detail?.data,
            group_permission: group_permission?.data,
            group_user_groups: group_user_groups?.data,
            group_members: group_members?.data,
            group_member_groups: group_member_groups?.data
        }
    }
}

service.deleteGroup = async (id, token, currentUser) => {
    const beforeRes = await getHelperFunction({ url: BACKEND_API.USER_GROUP_UPDATE(id), token }).catch(() => null);
    const before = beforeRes?.data ?? null;
    const result = await deleteHelperFunction({ url: BACKEND_API.USER_GROUP_UPDATE(id), token });
    if (result?.status === 200 || result?.status === 204) {
        logAdminActivity({
            action: 'DELETE_GROUP',
            target: `Group ID: ${id}`,
            detail: `Group deleted: ID ${id}`,
            ...activityActor(currentUser)
        }, { before, after: null });
    }
    return result;
}

// connections


service.connections = async ({ token, page = 0, limit = 10, search = '' }) => {
    const connectionsData = await getHelperFunction({ url: BACKEND_API.CONNECTIONS, token });

    if (connectionsData.status !== 200) return connectionsData;

    // Convert object to array if needed
    const connectionsArray = Array.isArray(connectionsData?.data)
        ? connectionsData.data
        : Object.values(connectionsData?.data || {});

    const paginatedConnections = paginationHelper({
        data: connectionsArray,
        page: page,
        limit: limit,
        search: search,
        searchable: ['name', 'identifier', 'protocol']
    });

    const ipByConnectionId = new Map();

    // Fetch connection parameters from Guacamole (same source as Edit Asset) so ip always matches parameters.hostname
    await Promise.all(
        paginatedConnections.data.map(async (item) => {
            const id = String(item?.identifier || '').trim();
            if (!id) return;
            try {
                const paramsRes = await getHelperFunction({
                    url: BACKEND_API.CONNECTION_ID_PARAMETERS(id),
                    token,
                });
                if (paramsRes?.status === 200) {
                    const hostname = String(paramsRes?.data?.hostname || '').trim();
                    if (hostname) ipByConnectionId.set(id, hostname);
                }
            } catch {
                // Fall back to DB lookup below if Guacamole parameters call fails
            }
        })
    );

    const missingIds = paginatedConnections.data
        .map((item) => String(item?.identifier || '').trim())
        .filter((id) => id && !ipByConnectionId.has(id))
        .map(Number)
        .filter(Number.isInteger);

    if (missingIds.length > 0) {
        const connectionIpResult = await query(script.GET_CONNECTION_IPS_BY_IDS, [missingIds]);
        connectionIpResult.rows.forEach((row) => {
            ipByConnectionId.set(String(row.connection_id), row.hostname || null);
        });
    }

    return {
        status: 200,
        ...paginatedConnections,
        data: paginatedConnections.data.map((item) => ({
            ...item,
            ip: ipByConnectionId.get(String(item?.identifier)) ?? null
        }))
    };
}
// createConnection
service.createConnection = async (data, token, currentUser) => {
    const transformedData = applyTimeOffsetToParams(data);
    console.log("------------transformedData:--------------------", transformedData);
    const result = await postHelperFunction({ url: BACKEND_API.CONNECTIONS, data: transformedData, token });
    if (result?.status === 200 || result?.status === 201) {
        const parentGroupId = Number.isFinite(Number(data?.parentIdentifier))
            ? Number(data.parentIdentifier)
            : null;
        logAdminActivity({
            action: 'CREATE_CONNECTION',
            target: data?.name || 'unknown',
            protocol: data?.protocol || 'unknown',
            detail: `New connection created: ${data?.name} (${data?.protocol})`,
            ...activityActor(currentUser)
        }, { before: null, after: transformedData });
    }
    return result;
}

service.killConnection = async (data, token, username) => {
    let guacToken = token;
    if (await shouldListAllActiveConnections(username)) {
        try {
            guacToken = await getAdminToken();
        } catch {
            /* fall back to user token */
        }
    }
    return await pathcHelperFunction({ url: BACKEND_API.ACTIVE_CONNECTIONS, data, token: guacToken });
};
// createConnectionGroup
service.createConnectionGroup = async (data, token) => {
    const result = await postHelperFunction({ url: BACKEND_API.CONNECTION_GROUPS, data: data, token });
    if (result?.status === 200 || result?.status === 201) {
    }
    return result;
}

// updateConnection
service.updateConnection = async (id, data, token, currentUser) => {
    const guacToken = await getAdminToken().catch(() => token);
    const transformedData = applyTimeOffsetToParams(data);
    const beforeSnapshot = await service.getConnection(id, guacToken).catch(() => null);
    const before = beforeSnapshot?.data?.connection ?? beforeSnapshot?.data ?? null;
    const result = await putHelperFunction({ url: BACKEND_API.CONNECTION_ID(id), data: transformedData, token: guacToken });
    if (result?.status === 200 || result?.status === 204) {
        const after = result?.data ?? notificationService.mergeActivitySnapshot(before, transformedData);
        logAdminActivity({
            action: 'UPDATE_CONNECTION',
            target: data?.name || `Connection ID: ${id}`,
            detail: `Connection updated: ${data?.name || id}`,
            ...activityActor(currentUser)
        }, { before, after });
    }
    return result;
}

// asset account discovery

const SERVICE_ACCOUNT_USER = process.env.SERVICE_ACCOUNT_USER || 'root';
const SERVICE_ACCOUNT_PASSWORD = process.env.SERVICE_ACCOUNT_PASSWORD || '';

service.assetAccountDiscovery = async (data, token) => {
    if (data?.protocol === 'ssh') {
        await addHostToInventory(SERVICE_ACCOUNT_USER, SERVICE_ACCOUNT_PASSWORD, data?.hostname);
    } else if (data?.protocol === 'rdp') {
        return {
            status: 400,
            message: "Asset account discovery is not supported for RDP protocol",
            success: false
        };
    }
};

/**
 * Resolve Guacamole connection names (asset names) to hostname parameter values (IPs).
 * @param {string|string[]} names - guacamole_connection.connection_name values
 * @returns {Promise<string[]>} - hostname values in the same order as names
 */
service.resolveAssetNamesToHostIps = async (names) => {
    const list = Array.isArray(names) ? names : [names];
    const trimmed = list.map((n) => String(n).trim()).filter(Boolean);
    if (trimmed.length === 0) return [];
    const res = await query(script.GET_HOSTNAMES_BY_CONNECTION_NAMES, [trimmed]);
    const byName = new Map(res.rows.map((r) => [r.connection_name, r.hostname]));
    const missingConn = trimmed.filter((n) => !byName.has(n));
    if (missingConn.length > 0) {
        const err = new Error(
            `No Guacamole connection found for asset name(s): ${missingConn.join(', ')}`,
        );
        err.statusCode = 404;
        throw err;
    }
    const missingHost = trimmed.filter((n) => {
        const h = byName.get(n);
        return !h || !String(h).trim();
    });
    if (missingHost.length > 0) {
        const err = new Error(
            `No hostname parameter configured for asset name(s): ${missingHost.join(', ')}`,
        );
        err.statusCode = 400;
        throw err;
    }
    return trimmed.map((n) => String(byName.get(n)).trim());
};

/**
 * Resolve account discovery targets from DB (no frontend-supplied IPs).
 * @param {string} [requestType] - account_discovery | all → all Guacamole hostnames; else single-asset mode
 * @param {string} [assetName] - guacamole_connection.connection_name (required unless bulk)
 * @returns {Promise<string[]>} - IPs/hostnames for ansible inventory + limits
 */
service.resolveAccountDiscoveryIpTargets = async ({ requestType, assetName }) => {
    const rt = String(requestType || '').trim().toLowerCase();
    if (rt === 'account_discovery' || rt === 'all') {
        const res = await query(script.GET_ALL_HOSTIPS_FROM_GUACAMOLE);
        const ips = [
            ...new Set(
                res.rows
                    .map((r) => (r.hostname ? String(r.hostname).trim() : ''))
                    .filter(Boolean),
            ),
        ];
        if (ips.length === 0) {
            const err = new Error(
                'No host IPs found in Guacamole (hostname parameters missing or empty)',
            );
            err.statusCode = 404;
            throw err;
        }
        return ips;
    }
    const name = String(assetName || '').trim();
    if (!name) {
        const err = new Error(
            'asset_name is required when request_type is not account_discovery or all',
        );
        err.statusCode = 400;
        throw err;
    }
    const res = await query(script.GET_HOSTNAMES_BY_CONNECTION_NAMES, [[name]]);
    const row = res.rows.find((r) => r.connection_name === name);
    if (!row) {
        const err = new Error(`No Guacamole connection found for asset name: ${name}`);
        err.statusCode = 404;
        throw err;
    }
    const ip = row.hostname && String(row.hostname).trim();
    if (!ip) {
        const err = new Error(`No hostname parameter configured for asset: ${name}`);
        err.statusCode = 400;
        throw err;
    }
    return [ip];
};

/**
 * Ensure given IPs/hosts exist in ansible inventory before running discovery.
 * Skips when ips is 'account_discovery' or 'all' (run against entire group).
 */
service.ensureHostsInInventory = async (ips) => {
    if (ips === 'account_discovery' || ips === 'all') return;
    const list = Array.isArray(ips) ? ips : (typeof ips === 'string' && ips.trim() ? [ips.trim()] : []);
    if (list.length > 0) {
        await addHostsToInventory(SERVICE_ACCOUNT_USER, SERVICE_ACCOUNT_PASSWORD, list);
    }
};

/**
 * Parse ansible output and store in account_discovery. Data stored by asset_ip (or hostname when not an IP).
 */
service.storeDiscoveredAccounts = async (output, discoveryRunId) => {
    const parsed = parseDiscoverAccountOutput(output);
    const runId = discoveryRunId || `run_${Date.now()}`;
    let inserted = 0;
    for (const { hostname, records } of parsed) {
        const assetIp = hostname;

        for (const rec of records) {
            try {
                await query(
                    `INSERT INTO account_discovery (
                        asset_hostname, asset_ip, username,
                        last_login, last_login_ip, last_login_time, passwd_change_date, passwd_expiry,
                        user_groups, sudoers, authorized_keys, discovery_run_id
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                    ON CONFLICT (asset_ip, username) DO UPDATE SET
                        asset_hostname = EXCLUDED.asset_hostname,
                        last_login = EXCLUDED.last_login,
                        last_login_ip = EXCLUDED.last_login_ip,
                        last_login_time = EXCLUDED.last_login_time,
                        passwd_change_date = EXCLUDED.passwd_change_date,
                        passwd_expiry = EXCLUDED.passwd_expiry,
                        user_groups = EXCLUDED.user_groups,
                        sudoers = EXCLUDED.sudoers,
                        authorized_keys = EXCLUDED.authorized_keys,
                        discovery_run_id = EXCLUDED.discovery_run_id,
                        discovered_at = CURRENT_TIMESTAMP`,
                    [
                        hostname, assetIp, rec.username,
                        rec.last_login, rec.last_login_ip, rec.last_login_time,
                        rec.passwd_change_date, rec.passwd_expiry,
                        rec.user_groups, rec.sudoers, rec.authorized_keys, runId
                    ],
                    { isWrite: true }
                );
                inserted++;
            } catch (err) {
                console.error(`[account_discovery] Failed to upsert ${hostname}/${rec.username}:`, err.message);
            }
        }
    }
    return { inserted, hosts: parsed.length };
};

/**
 * Store account discovery execution history with raw playbook output.
 */
service.storeAccountDiscoveryExecutionHistory = async ({
    task,
    trigger_mode,
    date_start,
    date_finished,
    status,
    login_state,
    playbook_response,
    discovery_run_id,
    request_type,
    asset_name,
    resolved_hosts,
    exit_code,
    hosts_processed,
    accounts_stored,
    error_message,
} = {}) => {
    const resolvedHostsJson = Array.isArray(resolved_hosts)
        ? resolved_hosts
        : resolved_hosts != null
            ? [resolved_hosts]
            : [];

    const result = await query(
        `INSERT INTO account_discovery_execution_history (
            task, trigger_mode, date_start, date_finished, status, login_state,
            playbook_response, discovery_run_id, request_type, asset_name,
            resolved_hosts, exit_code, hosts_processed, accounts_stored, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15)
        RETURNING id, task, trigger_mode, date_start, date_finished, status, login_state,
                  discovery_run_id, request_type, asset_name, resolved_hosts,
                  exit_code, hosts_processed, accounts_stored, error_message, created_at`,
        [
            task || 'Account Discovery',
            trigger_mode || null,
            date_start || new Date(),
            date_finished || null,
            status || 'Running',
            login_state || null,
            playbook_response != null ? String(playbook_response) : null,
            discovery_run_id || null,
            request_type || null,
            asset_name || null,
            JSON.stringify(resolvedHostsJson),
            exit_code != null ? parseInt(exit_code, 10) : null,
            hosts_processed != null ? parseInt(hosts_processed, 10) : 0,
            accounts_stored != null ? parseInt(accounts_stored, 10) : 0,
            error_message || null,
        ],
        { isWrite: true },
    );

    return {
        status: 201,
        success: true,
        message: 'Execution history stored',
        data: result.rows[0],
    };
};

/**
 * Paginated account discovery execution history (playbook_response omitted in list).
 */
service.getAccountDiscoveryExecutionHistory = async ({
    page = 0,
    limit = 50,
    search = '',
    status,
    discovery_run_id,
} = {}) => {
    const currentPage = parseInt(page, 10) || 0;
    const pageLimit = Math.min(parseInt(limit, 10) || 50, 100);
    const offset = currentPage * pageLimit;

    const conditions = [];
    const params = [];
    let idx = 1;

    const searchTerm = search !== undefined && search !== null ? String(search).trim() : '';
    if (searchTerm !== '') {
        conditions.push(
            `(task ILIKE $${idx} OR trigger_mode ILIKE $${idx} OR COALESCE(asset_name, '') ILIKE $${idx} OR COALESCE(request_type, '') ILIKE $${idx} OR COALESCE(login_state, '') ILIKE $${idx} OR COALESCE(discovery_run_id, '') ILIKE $${idx})`,
        );
        params.push(`%${searchTerm}%`);
        idx++;
    }
    if (status) {
        conditions.push(`status = $${idx++}`);
        params.push(status);
    }
    if (discovery_run_id) {
        conditions.push(`discovery_run_id = $${idx++}`);
        params.push(discovery_run_id);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await query(
        `SELECT COUNT(*) FROM account_discovery_execution_history ${whereClause}`,
        params,
    );
    const totalRecords = parseInt(countRes?.rows?.[0]?.count || 0, 10);
    const totalPages = Math.ceil(totalRecords / pageLimit) || 0;

    const dataRes = await query(
        `SELECT id, task, trigger_mode, date_start, date_finished, status, login_state,
                discovery_run_id, request_type, asset_name, resolved_hosts,playbook_response,
                exit_code, hosts_processed, accounts_stored, error_message, created_at
         FROM account_discovery_execution_history
         ${whereClause}
         ORDER BY date_start DESC
         LIMIT $${idx} OFFSET $${idx + 1}`,
        [...params, pageLimit, offset],
    );

    return {
        status: 200,
        success: true,
        data: dataRes.rows,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit: pageLimit,
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0,
        },
    };
};

/**
 * Single execution history record including playbook_response (report/logs).
 */
service.getAccountDiscoveryExecutionHistoryById = async (id) => {
    const historyId = parseInt(id, 10);
    if (!historyId) {
        return { status: 400, success: false, message: 'Invalid execution history id' };
    }

    const result = await query(
        `SELECT id, task, trigger_mode, date_start, date_finished, status, login_state,
                playbook_response, discovery_run_id, request_type, asset_name, resolved_hosts,
                exit_code, hosts_processed, accounts_stored, error_message, created_at
         FROM account_discovery_execution_history
         WHERE id = $1`,
        [historyId],
    );

    if (!result.rows.length) {
        return { status: 404, success: false, message: 'Execution history not found' };
    }

    return {
        status: 200,
        success: true,
        data: result.rows[0],
    };
};

/**
 * Get discovered accounts (by asset_name → resolved IP, asset_hostname, discovery_run_id, and optional search text).
 */
service.getDiscoveredAccounts = async ({
    asset_ip,
    asset_hostname,
    discovery_run_id,
    asset_name,
    search = '',
    page = 0,
    limit = 50,
}) => {
    let filterByIp = asset_ip;
    if (asset_name !== undefined && asset_name !== null && String(asset_name).trim() !== '') {
        const name = String(asset_name).trim();
        const res = await query(script.GET_HOSTNAMES_BY_CONNECTION_NAMES, [[name]]);
        const row = res.rows.find((r) => r.connection_name === name);
        if (!row) {
            return {
                status: 404,
                success: false,
                message: `No Guacamole connection found for asset name: ${name}`,
            };
        }
        const ip = row.hostname && String(row.hostname).trim();
        if (!ip) {
            return {
                status: 400,
                success: false,
                message: `No hostname parameter configured for asset: ${name}`,
            };
        }
        filterByIp = ip;
    } else if (asset_name !== undefined && asset_name !== null && String(asset_name).trim() === '') {
        return {
            status: 400,
            success: false,
            message: 'asset_name cannot be empty',
        };
    }

    const conditions = [];
    const params = [];
    let idx = 1;

    if (filterByIp) {
        conditions.push(`asset_ip = $${idx++}`);
        params.push(filterByIp);
    }
    if (asset_hostname) {
        conditions.push(`asset_hostname ILIKE $${idx++}`);
        params.push(`%${asset_hostname}%`);
    }
    if (discovery_run_id) {
        conditions.push(`discovery_run_id = $${idx++}`);
        params.push(discovery_run_id);
    }
    const searchTerm = search !== undefined && search !== null ? String(search).trim() : '';
    if (searchTerm !== '') {
        conditions.push(
            `(username ILIKE $${idx} OR asset_hostname ILIKE $${idx} OR asset_ip ILIKE $${idx} OR last_login_ip ILIKE $${idx} OR COALESCE(last_login, '') ILIKE $${idx})`
        );
        params.push(`%${searchTerm}%`);
        idx++;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = page * limit;
    params.push(limit, offset);

    const dataRes = await query(
        `SELECT id, asset_hostname, asset_ip, username,
                last_login, last_login_ip, last_login_time, passwd_change_date, passwd_expiry,
                user_groups, sudoers, authorized_keys, discovered_at
         FROM account_discovery ${whereClause}
         ORDER BY asset_hostname, username
         LIMIT $${idx} OFFSET $${idx + 1}`,
        params
    );
    const countRes = await query(
        `SELECT COUNT(*) FROM account_discovery ${whereClause}`,
        params.slice(0, -2)
    );
    const totalRecords = parseInt(countRes?.rows?.[0]?.count || 0, 10);
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = parseInt(page, 10);

    return {
        status: 200,
        success: true,
        data: dataRes.rows,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit: parseInt(limit),
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0
        }
    };
};


// getConnection
service.getConnection = async (id, token) => {
    const guacToken = await getAdminToken().catch(() => token);

    const connection_res = await getHelperFunction({ url: BACKEND_API.CONNECTION_ID(id), token: guacToken });
    const parameters = await getHelperFunction({ url: BACKEND_API.CONNECTION_ID_PARAMETERS(id), token: guacToken });
    const history = await getHelperFunction({ url: BACKEND_API.CONNECTION_ID_HISTORY(id), token: guacToken });

    let connection_data = connection_res?.data;
    if (connection_data) {
        connection_data = applyReverseTimeOffsetToParams(connection_data);
    }

    return {
        status: connection_res?.status || 200,
        data: {
            connection: connection_data,
            parameters: parameters?.data,
            history: history?.data,
        }
    }
}

// deleteConnection
service.deleteConnection = async (id, token, currentUser) => {
    const guacToken = await getAdminToken().catch(() => token);
    const beforeSnapshot = await service.getConnection(id, guacToken).catch(() => null);
    const before = beforeSnapshot?.data?.connection ?? beforeSnapshot?.data ?? null;
    const result = await deleteHelperFunction({ url: BACKEND_API.CONNECTION_ID(id), token: guacToken });
    if (result?.status === 200 || result?.status === 204) {
        await query(script.REMOVE_CONNECTION_FROM_ACL_POLICIES(id), [], { isWrite: true }).catch(err => {
            console.error(`Failed to remove connection ${id} from acl_policy:`, err);
        });
        logAdminActivity({
            action: 'DELETE_CONNECTION',
            target: `Connection ID: ${id}`,
            detail: `Connection deleted: ID ${id}`,
            ...activityActor(currentUser)
        }, { before, after: null });
    }
    return result;
}

// vault
service.getConnectionVault = async (id, protocol, token, currentUser) => {

   
    if (!protocol || protocol === '') {
        
        return {
            status: 400,
            message: "Protocol is required",
            success: false
        }
    }

    const connectionId = Number.parseInt(String(id), 10);
    if (!Number.isFinite(connectionId)) {
        return {
            status: 400,
            message: 'Connection id must be a numeric Guacamole connection_id',
            success: false,
        };
    }

    const connectionParams = await getHelperFunction({
        url: BACKEND_API.CONNECTION_ID_PARAMETERS(id),
        token
    }).catch(() => null);

    if (connectionParams?.status === 200 && connectionParams?.data) {
        const paramUser = String(connectionParams.data.username || '').trim();
        const paramPass = String(connectionParams.data.password || '').trim();
        const isVaultPlaceholder =
            /^\$\{\s*tbpam_username\s*\}/i.test(paramUser) ||
            /^\$\{\s*tbpam_password\s*\}/i.test(paramPass);
        if (!isVaultPlaceholder) {
            const modeRes = await query(
                "SELECT attribute_value FROM guacamole_connection_attribute WHERE connection_id = $1 AND attribute_name = 'tbpam-auth-mode' LIMIT 1",
                [connectionId]
            ).catch(() => null);
            const persistedMode = String(modeRes?.rows?.[0]?.attribute_value || '').trim().toLowerCase();
            if (persistedMode !== 'vault') {
                return {
                    status: 200,
                    success: true,
                    message: 'Non-vault connection ready',
                    data: null,
                };
            }
        }
    }

    let connection_ip = String(connectionParams?.data?.hostname || '').trim();
    if (!connection_ip) {
        const connectionIpRow = await query(script.GET_CONNECTION_IP, [connectionId]);
        if (connectionIpRow?.rows?.length === 0) {
            return {
                status: 404,
                message: "Connection ip not found",
                data: null,
                success: false
            };
        }
        connection_ip = connectionIpRow.rows[0].parameter_value;
    }
  const vaultKeyHost = await resolveVaultTargetHost(connection_ip);
    if (!vaultKeyHost || net.isIP(vaultKeyHost) === 0) {
        return {
            status: 400,
            message: 'Connection hostname must resolve to an IPv4 address for Vault (secret/linux/<IP>)',
            success: false,
        };
    }
    connection_ip = vaultKeyHost;

    const toVaultResponse = (creds) => ({
        status: 200,
        data: creds,
        success: true,
    });

    const fromBrokerError = (error) => ({
        status: error.statusCode || 500,
        success: false,
        message: error.message,
        data: null,
    });

    let vault_data;
    if (protocol.toLowerCase() === 'rdp') {
        const connectionParams = await getHelperFunction({
            url: BACKEND_API.CONNECTION_ID_PARAMETERS(id),
            token
        });

        if (connectionParams?.status === 200 && connectionParams?.data?.domain) {
            vault_data = await vaultPostHelperFunction({
                url: BACKEND_API.CONNECTION_VAULT_RDP_DOMAIN(connection_ip),
                data: {},
                token: token
            });
        } else {
            try {
                vault_data = toVaultResponse(await getLinuxCreds(connection_ip));
            } catch (error) {
                vault_data = fromBrokerError(error);
            }
        }
    } else {
        let vaultUnavailable = false;
        let usedGlassBreak = false;
        try {
            vault_data = toVaultResponse(await getLinuxCreds(connection_ip));
        } catch (error) {
            vaultUnavailable = isVaultInfrastructureError(error);
            if (!vaultUnavailable) {
                try {
                    const escrow = await breakGlass(connection_ip);
                    vault_data = toVaultResponse({
                        username: escrow.username,
                        password: escrow.password,
                        port: escrow.port || 22,
                        ttl: 3600,
                    });
                    usedGlassBreak = true;
                } catch {
                    vault_data = fromBrokerError(error);
                }
            }
            if (vault_data?.status !== 200 && vaultUnavailable) {
                const synced = await getSyncedGuacamoleCredentials(connectionId);
                if (synced) {
                    vault_data = toVaultResponse(synced);
                    usedGlassBreak = true;
                    await logHsmGlassBreakEvent({
                        ip: connection_ip,
                        connectionId,
                        source: 'vault_container_down',
                        detail: `last-synced Guacamole credentials for connection ${connectionId}`,
                    });
                } else {
                    vault_data = fromBrokerError(error);
                }
            } else if (vault_data?.status !== 200) {
                vault_data = fromBrokerError(error);
            }
        }

        if (usedGlassBreak && vault_data?.status === 200 && !vaultUnavailable) {
            await logHsmGlassBreakEvent({
                ip: connection_ip,
                connectionId,
                source: 'escrow_transit',
            });
        }

        if (vault_data.status !== 200) {
            notificationService.triggerNotification('vault_out_of_sync', {
                action: 'VAULT_SYNC_FAILED',
                asset_ip: connection_ip,
                status: `HTTP ${vault_data.status}`,
                detail: `Vault password sync failed for connection ID ${id} (${connection_ip})`
            }).catch(() => { });
            return vault_data;
        }

        await query(script.SET_CONNECTION_VAULT_PASSWORD, [id, vault_data?.data?.password || ''], { isWrite: true });
        await query(script.SET_CONNECTION_VAULT_USERNAME, [id, vault_data?.data?.username || ''], { isWrite: true });
        await query(
            "INSERT INTO guacamole_connection_attribute (connection_id, attribute_name, attribute_value) VALUES ($1, 'tbpam-auth-mode', 'vault') ON CONFLICT (connection_id, attribute_name) DO UPDATE SET attribute_value = EXCLUDED.attribute_value",
            [connectionId],
            { isWrite: true }
        ).catch(() => {});
        await writeHsmEscrowSnapshot(
            connection_ip,
            vault_data?.data?.username,
            vault_data?.data?.password,
        );

        if (!vaultUnavailable) {
            queueVaultRotateOnSessionEnd(connectionId, connection_ip, protocol);
        }

        return {
            status: 200,
            message: usedGlassBreak
                ? 'Vault unavailable; session opened using break-glass credentials'
                : 'Vault generated successfully',
            success: true,
            break_glass: usedGlassBreak,
        };
    }

    if (vault_data.status !== 200) {
        notificationService.triggerNotification('vault_out_of_sync', {
            action: 'VAULT_SYNC_FAILED',
            asset_ip: connection_ip,
            status: `HTTP ${vault_data.status}`,
            detail: `Vault password sync failed for connection ID ${id} (${connection_ip})`
        }).catch(() => { });
        return vault_data;
    }

    await query(script.SET_CONNECTION_VAULT_PASSWORD, [id, vault_data?.data?.password || ''], { isWrite: true });
    await query(script.SET_CONNECTION_VAULT_USERNAME, [id, vault_data?.data?.username || ''], { isWrite: true });
    await writeHsmEscrowSnapshot(
        connection_ip,
        vault_data?.data?.username,
        vault_data?.data?.password,
    );

    queueVaultRotateOnSessionEnd(connectionId, connection_ip, protocol);

    return {
        status: 200,
        message: "Vault generated successfully",
        success: true,
    }
}

service.getUserPermissions = async (id, token) => {
    const response = await getHelperFunction({ url: BACKEND_API.USER_PERMISSIONS(id), token });
    return {
        status: response?.status || 200,
        success: response?.status === 200,
        data: response?.data,
    };
};

service.getUserEffectivePermissions = async (id, token) => {
    const response = await getHelperFunction({ url: BACKEND_API.USER_EFFECTIVE_PERMISSIONS(id), token });
    return {
        status: response?.status || 200,
        success: response?.status === 200,
        data: response?.data,
    };
};

/** Guacamole PATCH permissions returns 404 when the target user entity is missing. */
export const isGuacamoleUserNotFound = (response, username) => {
    if (response?.status !== 404) return false;
    const safe = String(username || '').trim();
    if (!safe) return false;
    const body = response?.message;
    const text = typeof body === 'string' ? body : body?.message || '';
    return text.includes(`Not found: "${safe}"`);
};

// assignConnectionToUser — auto-creates missing Guacamole user, then retries permission PATCH
service.assignConnectionToUser = async (userId, connectionData, token, currentUser = null) => {
    const username = String(userId || '').trim();
    if (!username) {
        return { status: 400, success: false, message: 'Username is required', data: null };
    }

    /* A revoke must clear every permission type of that pair (READ plus the
       owner types), a grant must end up as a READ grant on the user. */
    const patchOps = expandConnectionPermissionOps(connectionData);

    const url = BACKEND_API.ASSIGN_CONNECTION_TO_USER(username);
    let result = await pathcHelperFunction({ url, data: patchOps, token });

    if (isGuacamoleUserNotFound(result, username)) {
        const createResult = await service.createUser(
            { username, attributes: {} },
            token,
            currentUser || { username: 'system' },
            { skipCybersioSync: true },
        );

        const userReady =
            createResult?.status === 200
            || createResult?.status === 201
            || createResult?.status === 409;

        if (!userReady) {
            return createResult;
        }

        result = await pathcHelperFunction({ url, data: patchOps, token });
    }

    if (result?.status !== 200 && result?.status !== 204) {
        return result;
    }

    return await verifyConnectionPermissionState(username, patchOps);
};

/**
 * Confirm the requested permission state really landed on the user's entity.
 *
 * Guacamole answers 2xx even when the grant ends up on a different entity
 * (duplicate identities) or when only part of the permission set is stored.
 * The asset then stays invisible for the user while the admin UI claims it
 * was assigned, so the rows are reconciled here.
 */
export const verifyConnectionPermissionState = async (username, patchOps) => {
    const ops = Array.isArray(patchOps) ? patchOps : [];
    const repaired = [];
    const handled = new Set();

    for (const op of ops) {
        const match = /^\/(connectionPermissions|connectionGroupPermissions)\/([^/]+)$/.exec(
            String(op?.path || ''),
        );
        if (!match) continue;
        const scope = match[1];
        const identifier = match[2];
        const isRevoke = String(op?.op || '').toLowerCase() === 'remove';
        const key = `${scope}:${identifier}:${isRevoke ? 'revoke' : 'grant'}`;
        if (handled.has(key)) continue;
        handled.add(key);

        if (isRevoke) {
            const cleanup = scope === 'connectionPermissions'
                ? await removeConnectionPermissions(username, identifier)
                : await removeConnectionGroupPermissions(username, identifier);
            if (cleanup?.removed) {
                repaired.push({ scope, identifier, action: 'removed-leftovers', removed: cleanup.removed });
            }
            continue;
        }

        const grant = scope === 'connectionPermissions'
            ? await ensureConnectionReadGrant(username, identifier)
            : await ensureConnectionGroupReadGrant(username, identifier);
        if (grant?.repaired) {
            repaired.push({ scope, identifier, action: 'granted-read' });
        }
    }

    const pruned = await pruneOrphanConnectionPermissions(username);
    if (pruned?.connections || pruned?.groups) {
        repaired.push({
            scope: 'user',
            identifier: username,
            action: 'pruned-orphans',
            connections: pruned.connections,
            groups: pruned.groups,
        });
    }

    return {
        status: 200,
        success: true,
        message: 'Permissions saved successfully',
        data: { repaired },
    };
};

service.assignGroupToUser = async (userId, groupData, token) => {
    return await pathcHelperFunction({ url: BACKEND_API.ASSIGN_USER_GROUPS(userId), data: groupData, token });
}

// Sharing Profiles
service.createSharingProfile = async (data, token) => {
    return await postHelperFunction({ url: BACKEND_API.SHARING_PROFILES, data, token });
}

service.getSharingProfiles = async (token) => {
    return await getHelperFunction({ url: BACKEND_API.SHARING_PROFILES, token });
}

service.getSharingProfile = async (id, token) => {
    return await getHelperFunction({ url: BACKEND_API.SHARING_PROFILE_ID(id), token });
}

service.updateSharingProfile = async (id, data, token) => {
    return await putHelperFunction({ url: BACKEND_API.SHARING_PROFILE_ID(id), data, token });
}

service.deleteSharingProfile = async (id, token) => {
    return await deleteHelperFunction({ url: BACKEND_API.SHARING_PROFILE_ID(id), token });
}

// Get Live Monitoring Key (internal function - generates key from Guacamole)
service.getLiveMonitoringKey = async (sessionId, token) => {
    try {
        // Step 1: Get sharing profiles for the active connection
        const sharingProfilesUrl = BACKEND_API.ACTIVE_CONNECTION_SHARING_PROFILES(sessionId);
        console.log("------------Sharing profiles url:--------------------", sharingProfilesUrl);
        const sharingProfilesResponse = await getHelperFunction({
            url: sharingProfilesUrl,
            url: sharingProfilesUrl,
            token
        });
        console.log("------------Sharing profiles response:--------------------", sharingProfilesResponse);
        // Check if the request was successful
        if (sharingProfilesResponse.status !== 200 || !sharingProfilesResponse.data) {
            return {
                status: sharingProfilesResponse.status || 404,
                success: false,
                message: sharingProfilesResponse.message || 'Failed to fetch sharing profiles for the active connection',
                data: {
                    errhor: sharingProfilesResponse.message,
                    sessionId: sessionId,
                    url: sharingProfilesUrl
                }
            };
        }

        // Step 2: Extract the first identifier from the response
        const sharingProfiles = sharingProfilesResponse.data;
        const profileKeys = Object.keys(sharingProfiles);

        if (profileKeys.length === 0) {
            return {
                status: 404,
                success: false,
                message: 'No sharing profiles found for this active connection',
                data: {
                    sessionId: sessionId,
                    hint: 'Make sure the connection has sharing profiles configured'
                }
            };
        }

        // Get the identifier of the first profile
        const firstProfileKey = profileKeys[0];
        const firstProfileIdentifier = sharingProfiles[firstProfileKey].identifier;

        // Step 3: Get sharing credentials using the identifier
        const sharingCredentialsUrl = BACKEND_API.ACTIVE_CONNECTION_SHARING_CREDENTIALS(sessionId, firstProfileIdentifier);
        const sharingCredentialsResponse = await getHelperFunction({
            url: sharingCredentialsUrl,
            token
        });

        // Check if the credentials request was successful
        if (sharingCredentialsResponse.status !== 200 || !sharingCredentialsResponse.data) {
            return {
                status: sharingCredentialsResponse.status || 404,
                success: false,
                message: sharingCredentialsResponse.message || 'Failed to fetch sharing credentials',
                data: {
                    error: sharingCredentialsResponse.message,
                    sessionId: sessionId,
                    sharingProfileIdentifier: firstProfileIdentifier,
                    url: sharingCredentialsUrl
                }
            };
        }

        // Step 4: Extract and return the key
        const key = sharingCredentialsResponse.data?.values?.key;

        if (!key) {
            return {
                status: 404,
                success: false,
                message: 'Monitoring key not found in the response',
                data: {
                    sessionId: sessionId,
                    sharingProfileIdentifier: firstProfileIdentifier,
                    responseData: sharingCredentialsResponse.data
                }
            };
        }

        return {
            status: 200,
            success: true,
            message: 'Live monitoring key retrieved successfully',
            data: {
                key: key,
                sessionId: sessionId,
                sharingProfileIdentifier: firstProfileIdentifier,
                sharingProfileName: sharingProfiles[firstProfileKey].name
            }
        };

    } catch (error) {
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve live monitoring key: ${error.message}`,
            data: {
                error: error.message,
                stack: error.stack
            }
        };
    }
}

service.getConnectionInfo = async (username, connectionId, token) => {
    try {
        // console.log(`------------Getting connection info for username: ${username}, connectionId: ${connectionId}--------------------`);
        console.log("monitoring key api is called")

        // Get active connections
        const activeConnectionsResponse = await getHelperFunction({
            url: BACKEND_API.ACTIVE_CONNECTIONS,
            url: BACKEND_API.ACTIVE_CONNECTIONS,
            token
        });

        if (activeConnectionsResponse.status !== 200 || !activeConnectionsResponse.data) {
            return {
                status: activeConnectionsResponse.status || 404,
                success: false,
                message: 'Failed to fetch active connections',
                data: {
                    error: activeConnectionsResponse.message
                }
            };
        }

        // console.log(`------------Active connections response:--------------------`, activeConnectionsResponse.data);

        // Collect ALL sessions matching username + connectionId
        const activeConnections = activeConnectionsResponse.data;
        const matchedSessions = [];

        console.log("active connection list", activeConnections);
        for (const [sessionId, connection] of Object.entries(activeConnections)) {
            if (
                connection.username === username &&
                connection.connectionIdentifier === connectionId
            ) {
                matchedSessions.push({ sessionId, connection });
            }
        }

        if (matchedSessions.length === 0) {
            return {
                status: 404,
                success: false,
                message: 'No active connection found for the provided username and connection ID',
                data: {
                    username: username,
                    connectionId: connectionId,
                    hint: 'Make sure the connection is active and credentials are correct'
                }
            };
        }

        console.log(`------------Found matching session(s)--------------------`, matchedSessions);

        // Generate and store a monitoring key for every matched session
        const results = await Promise.all(
            matchedSessions.map(async ({ sessionId, connection }) => {
                const keyResult = await service.generateAndStoreMonitoringKey(sessionId, token);
                // console.log(`------------Monitoring key result for session ${sessionId}:--------------------`, keyResult);
                return {
                    sessionId,
                    connectionIdentifier: connection.connectionIdentifier,
                    username: connection.username,
                    remoteHost: connection.remoteHost,
                    startDate: connection.startDate,
                    success: keyResult.success,
                    monitoringKey: keyResult.success ? keyResult.data.monitoringKey : null,
                    sharingProfileId: keyResult.success ? keyResult.data.sharingProfileId : null,
                    sharingProfileName: keyResult.success ? keyResult.data.sharingProfileName : null,
                    expiresAt: keyResult.success ? keyResult.data.expiresAt : null,
                    error: keyResult.success ? null : keyResult.message
                };
            })
        );

        return {
            status: 200,
            success: true,
            message: `Monitoring keys generated for ${results.length} session(s)`,
            data: results
        };

    } catch (error) {
        console.error('------------Error getting connection info:--------------------', error);
        return {
            status: 500,
            success: false,
            message: `Failed to get connection info: ${error.message}`,
            data: {
                error: error.message
            }
        };
    }
}

// Generate and Store Live Monitoring Key
service.generateAndStoreMonitoringKey = async (sessionId, token) => {
    try {
        console.log(`------------Generating monitoring key for session: ${sessionId}--------------------`);


        // Generate the monitoring key using the provided token
        const keyResult = await service.getLiveMonitoringKey(sessionId, token);


        if (!keyResult.success || !keyResult.data || !keyResult.data.key) {
            return keyResult; // Return the error from key generation
        }


        // Store the generated key in database — upsert so each session always has the latest key
        const insertKeyQuery = `
            INSERT INTO live_monitoring_keys 
            (session_id, monitoring_key, sharing_profile_id, sharing_profile_name, created_at, expires_at, is_active)
            VALUES ($1, $2, $3, $4, NOW(), NOW() + INTERVAL '24 hours', true)
            ON CONFLICT (session_id) DO UPDATE SET
                monitoring_key       = EXCLUDED.monitoring_key,
                sharing_profile_id   = EXCLUDED.sharing_profile_id,
                sharing_profile_name = EXCLUDED.sharing_profile_name,
                created_at           = NOW(),
                expires_at           = NOW() + INTERVAL '24 hours',
                is_active            = true
            RETURNING id, session_id, monitoring_key, sharing_profile_id, sharing_profile_name, created_at, expires_at
        `;


        const storeResult = await query(
            insertKeyQuery,
            [
                sessionId,
                keyResult.data.key,
                keyResult.data.sharingProfileIdentifier,
                keyResult.data.sharingProfileName
            ],
            { isWrite: true }
        );


        console.log(`------------Monitoring key stored successfully for session: ${sessionId}--------------------`);


        return {
            status: 200,
            success: true,
            message: 'Live monitoring key generated and stored successfully',
            data: {
                id: storeResult.rows[0].id,
                sessionId: storeResult.rows[0].session_id,
                monitoringKey: storeResult.rows[0].monitoring_key,
                sharingProfileId: storeResult.rows[0].sharing_profile_id,
                sharingProfileName: storeResult.rows[0].sharing_profile_name,
                createdAt: storeResult.rows[0].created_at,
                expiresAt: storeResult.rows[0].expires_at
            }
        };


    } catch (error) {
        console.error('------------Error generating monitoring key:--------------------', error);
        return {
            status: 500,
            success: false,
            message: `Failed to generate live monitoring key: ${error.message}`,
            data: {
                error: error.message
            }
        };
    }
}

// Get Stored Live Monitoring Key
service.getStoredMonitoringKey = async (sessionId) => {
    try {
        const selectQuery = `
            SELECT 
                id,
                session_id,
                monitoring_key,
                sharing_profile_id,
                sharing_profile_name,
                created_at,
                expires_at,
                is_active
            FROM live_monitoring_keys
            WHERE session_id = $1 
              AND is_active = true 
              AND expires_at > NOW()
            ORDER BY created_at DESC
            LIMIT 1
        `;


        const result = await query(selectQuery, [sessionId]);


        if (result.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: 'No active monitoring key found for this session ID',
                data: {
                    sessionId: sessionId,
                    hint: 'Generate a new key using POST /generate-monitoring-key'
                }
            };
        }


        return {
            status: 200,
            success: true,
            message: 'Monitoring key retrieved successfully',
            data: result.rows[0]
        };
    } catch (error) {
        console.error('------------Error retrieving stored monitoring key:--------------------', error);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve monitoring key: ${error.message}`,
            data: null
        };
    }
}

// Clean up expired session keys
service.cleanupExpiredMonitoringKeys = async () => {
    try {
        // Mark expired keys as inactive
        const deactivateQuery = `
            UPDATE live_monitoring_keys 
            SET is_active = false 
            WHERE expires_at < NOW() AND is_active = true
            RETURNING session_id
        `;


        const result = await query(deactivateQuery, [], { isWrite: true });


        // Delete keys older than 7 days
        const deleteQuery = `
            DELETE FROM live_monitoring_keys 
            WHERE expires_at < NOW() - INTERVAL '7 days'
            RETURNING session_id
        `;


        const deleteResult = await query(deleteQuery, [], { isWrite: true });


        console.log(`------------Cleanup completed: ${result.rowCount} keys deactivated, ${deleteResult.rowCount} keys deleted--------------------`);


        return {
            status: 200,
            success: true,
            message: 'Cleanup completed successfully',
            data: {
                deactivatedKeys: result.rowCount,
                deletedKeys: deleteResult.rowCount
            }
        };
    } catch (error) {
        console.error('------------Error during cleanup:--------------------', error);
        return {
            status: 500,
            success: false,
            message: `Cleanup failed: ${error.message}`
        };
    }
}

service.test = async () => {
    try {
        // const response = await getHelperFunction({ url: "https://192.168.0.183:8443/tbPAM/#/client/MTUAYwBwb3N0Z3Jlc3Fs?token=CC3A4A381C0263D9998E7369C8E149EE34B4B2156594A5CD04FE93FEF17A4C76"});
        const res = await axios.get("https://192.168.0.183:8443/tbPAM/#/client/NzIAYwBwb3N0Z3Jlc3Fs?token=CC3A4A381C0263D9998E7369C8E149EE34B4B2156594A5CD04FE93FEF17A4C76")

        console.log("------------Response headers:--------------------", res.status);
        if (res.status === 200) console.log("--time--", Date.now())
        return {
            status: 200,
            success: true,
            message: 'Test completed successfully',
            data: {
                message: 'Test completed successfully'
            }
        }
    } catch (error) {
        console.error('------------Error during test:--------------------', error);
        return {
            status: error.status || 500,
            success: false,
            message: error.message || 'Failed to retrieve test data'
        };
    }

}

const VAULT_RESPONSE_META_KEYS = new Set([
    'request_id',
    'lease_id',
    'renewable',
    'lease_duration',
    'data',
    'wrap_info',
    'warnings',
    'auth',
    'mount_type',
]);

const collectSecretEngineMounts = (secretEnginePayload = {}) => {
    const merged = { ...secretEnginePayload };
    if (secretEnginePayload?.data && typeof secretEnginePayload.data === 'object') {
        for (const [key, value] of Object.entries(secretEnginePayload.data)) {
            if (!merged[key]) merged[key] = value;
        }
    }
    return merged;
};

const extractKvMountNames = (secretEngineResponse) => {
    const payload = secretEngineResponse?.data || {};
    const mounts = collectSecretEngineMounts(payload);
    const kvMounts = [];

    for (const [mountPath, config] of Object.entries(mounts)) {
        if (VAULT_RESPONSE_META_KEYS.has(mountPath)) continue;
        if (!mountPath.endsWith('/')) continue;
        if (mountPath === 'sys/' || mountPath === 'identity/') continue;
        if (config?.type !== 'kv') continue;
        kvMounts.push(mountPath.replace(/\/$/, ''));
    }

    return kvMounts;
};

const extractVaultListKeys = (listResponse) => {
    const keys = listResponse?.data?.data?.keys;
    return Array.isArray(keys) ? keys : [];
};

const listKvKeysAtPath = async (mount, path = '') => {
    const response = path
        ? await service.listSecretsByPath(mount, path)
        : await service.listSecretsRoot(mount);

    if (!response || response.status !== 200) {
        return { folders: [], secrets: [] };
    }

    const folders = [];
    const secrets = [];

    for (const key of extractVaultListKeys(response)) {
        if (key.endsWith('/')) {
            folders.push(key.slice(0, -1));
        } else {
            secrets.push(key);
        }
    }

    return { folders, secrets };
};

const countKvSecretsRecursive = async (mount, path = '') => {
    const { folders, secrets } = await listKvKeysAtPath(mount, path);
    let count = secrets.length;

    for (const folder of folders) {
        const nextPath = path ? `${path}/${folder}` : folder;
        count += await countKvSecretsRecursive(mount, nextPath);
    }

    return count;
};

const getVaultVmSshConfig = () => {
    const host = process.env.VAULT_VM_HOST;
    const username = process.env.VAULT_VM_USERNAME;
    const password = process.env.VAULT_VM_PASSWORD;

    if (!host || !username || !password) {
        throw new Error(
            'VAULT_VM_HOST, VAULT_VM_USERNAME, and VAULT_VM_PASSWORD must be configured',
        );
    }

    return {
        host,
        port: Number(process.env.VAULT_VM_PORT) || 22,
        username,
        password,
        readyTimeout: 20000,
    };
};

const runVaultVmCommand = async (command) => {
    const conn = await createSSHConnection(getVaultVmSshConfig());

    try {
        const result = await executeSSHCommand(conn, command);
        return result;
    } finally {
        conn.end();
    }
};


service.getTotalManagedCredentials = async () => {
    try {
        const secretEnginesResponse = await service.getSecretEngine();
        if (secretEnginesResponse?.status !== 200) {
            return {
                status: 200,
                success: true,
                message: 'Vault unavailable; managed credential count omitted',
                data: {
                    total_managed_credentials: 0,
                    by_mount: {},
                    kv_mounts: [],
                    vault_unavailable: true,
                },
            };
        }

        const kvMounts = extractKvMountNames(secretEnginesResponse);
        const byMount = {};
        let total = 0;

        await Promise.all(kvMounts.map(async (mount) => {
            const count = await countKvSecretsRecursive(mount);
            byMount[mount] = count;
            total += count;
        }));

        return {
            status: 200,
            success: true,
            message: 'Total managed credentials counted successfully',
            data: {
                total_managed_credentials: total,
                kv_mounts: kvMounts,
                by_mount: byMount,
            },
        };
    } catch (error) {
        console.error('Error counting managed credentials:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to count managed credentials: ${error.message}`,
        };
    }
};

service.getRotationToday = async () => {
    try {
        const rotationQuery = `
        SELECT
            COUNT(*)::int AS rotation_count,
            COUNT(*) FILTER (
                WHERE message ILIKE '%successful%'
                   OR message ILIKE '%success%'
                   OR message ILIKE '%rotated%'
            )::int AS successful,
            COUNT(*) FILTER (
                WHERE message ILIKE '%failure%'
                   OR message ILIKE '%fail%'
                   OR message ILIKE '%failed%'
            )::int AS failed
        FROM notification_events
        WHERE event_type = 'hsm_events'
          AND (
                message ILIKE '%Password rotation%'
             OR message ILIKE '%Password rotated%'
          )
          AND created_at >= date_trunc('day', NOW())
    `;
        const res = await queryReadPrimary(rotationQuery, []);

        const row = res.rows[0] || {};

        return {
            status: 200,
            success: true,
            message: 'Rotation events for today fetched successfully',
            data: {
                rotation_today: row.rotation_count || 0,
                successful: row.successful || 0,
                failed: row.failed || 0,
                period: 'today',
            },
        };
    } catch (error) {
        console.error('Error fetching rotation today:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch rotation today: ${error.message}`,
        };
    }
};

service.getEscrowEntries = async () => {
    try {
        const { container, escrowDir } = hsmCommandEnv();
        const { code, stdout, stderr } = await runVaultVmCommand(
            buildEscrowListCommand({ container, escrowDir }),
        );
        const listingOutput = `${stdout || ''}\n${stderr || ''}`;

        if (isMissingEscrowListing(listingOutput, code)) {
            return {
                status: 200,
                success: true,
                message: 'Escrow entries in HSM counted successfully',
                data: {
                    escrow_entries: 0,
                    entries: [],
                    by_entry: {},
                    by_mount: {},
                },
            };
        }

        if (code !== 0) {
            const detail = (stderr || stdout || '').trim();
            return {
                status: 500,
                success: false,
                message: detail
                    ? `Failed to list escrow directory: ${detail}`
                    : 'Failed to list escrow directory on vault VM',
                data: null,
            };
        }

        const entries = parseEscrowDirectoryEntries(stdout);
        const byEntry = {};
        for (const entry of entries) {
            byEntry[entry] = 1;
        }

        return {
            status: 200,
            success: true,
            message: 'Escrow entries in HSM counted successfully',
            data: {
                escrow_entries: entries.length,
                entries,
                by_entry: byEntry,
                // Keep legacy key for existing dashboard consumers.
                by_mount: byEntry,
            },
        };
    } catch (error) {
        console.error('Error counting escrow entries:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to count escrow entries: ${error.message}`,
        };
    }
};

service.getBreakGlassReadiness = async () => {
    try {
        const [softHsmResult, eventsRes] = await Promise.all([
            runVaultVmCommand(buildSoftHsmSlotsCommand({ container: hsmCommandEnv().container })),
            queryReadPrimary(
                `
                SELECT COUNT(*)::int AS events_today
                FROM notification_events
                WHERE event_type = 'hsm_events'
                  AND message ILIKE '%glass break%'
                  AND created_at >= date_trunc('day', NOW())
                `,
                [],
            ),
        ]);

        if (softHsmResult.code !== 0) {
            const detail = (softHsmResult.stderr || softHsmResult.stdout || '').trim();
            return {
                status: 500,
                success: false,
                message: detail
                    ? `Failed to query SoftHSM slots: ${detail}`
                    : 'Failed to query SoftHSM slots on vault VM',
                data: null,
            };
        }

        const slots = parseSoftHsmSlots(softHsmResult.stdout);
        const tokenPresentSlots = slots.filter((slot) => slot.token_present);
        const bySlot = {};
        for (const slot of tokenPresentSlots) {
            const key = slot.label || `slot_${slot.slot_id || 'unknown'}`;
            bySlot[key] = (bySlot[key] || 0) + 1;
        }

        const eventsToday = eventsRes.rows[0]?.events_today || 0;
        const breakGlassCredentials = tokenPresentSlots.length;

        return {
            status: 200,
            success: true,
            message: 'Break-glass readiness fetched successfully',
            data: {
                break_glass_credentials: breakGlassCredentials,
                break_glass_events_today: eventsToday,
                ready: breakGlassCredentials > 0,
                slots,
                token_present_slots: breakGlassCredentials,
                by_slot: bySlot,
                // Keep legacy key for existing dashboard consumers.
                by_mount: bySlot,
            },
        };
    } catch (error) {
        console.error('Error fetching break-glass readiness:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch break-glass readiness: ${error.message}`,
        };
    }
};

service.getHsmDashboardMetrics = async () => {
    try {
        const [
            managedCredentials,
            rotationToday,
            escrowEntries,
            breakGlassReadiness,
        ] = await Promise.all([
            service.getTotalManagedCredentials(),
            service.getRotationToday(),
            service.getEscrowEntries(),
            service.getBreakGlassReadiness(),
        ]);

        const vaultUnavailable = Boolean(managedCredentials?.data?.vault_unavailable);
        const pick = (res, defaults) => (res?.status === 200 && res?.data ? res.data : defaults);

        const managedDefaults = {
            total_managed_credentials: 0,
            by_mount: {},
            vault_unavailable: vaultUnavailable,
        };
        const rotationDefaults = { rotation_today: 0, successful: 0, failed: 0 };
        const escrowDefaults = { escrow_entries: 0, by_entry: {}, by_mount: {} };
        const breakGlassDefaults = {
            break_glass_credentials: 0,
            break_glass_events_today: 0,
            ready: false,
            by_slot: {},
            by_mount: {},
        };

        const managed = pick(managedCredentials, managedDefaults);
        const rotation = pick(rotationToday, rotationDefaults);
        const escrow = pick(escrowEntries, escrowDefaults);
        const breakGlass = pick(breakGlassReadiness, breakGlassDefaults);

        const partialFailures = [
            managedCredentials,
            rotationToday,
            escrowEntries,
            breakGlassReadiness,
        ].filter((res) => res?.status !== 200 && !res?.data?.vault_unavailable);

        return {
            status: 200,
            success: true,
            message: partialFailures.length
                ? 'HSM dashboard metrics loaded with partial data'
                : vaultUnavailable
                    ? 'HSM dashboard metrics loaded (Vault offline)'
                    : 'HSM dashboard metrics fetched successfully',
            data: {
                vault_unavailable: vaultUnavailable,
                total_managed_credentials: managed.total_managed_credentials ?? 0,
                total_managed_credentials_by_mount: managed.by_mount ?? {},
                rotation_today: rotation.rotation_today ?? 0,
                rotation_today_breakdown: {
                    successful: rotation.successful ?? 0,
                    failed: rotation.failed ?? 0,
                },
                escrow_entries: escrow.escrow_entries ?? 0,
                escrow_entries_by_mount: escrow.by_entry || escrow.by_mount || {},
                break_glass_credentials: breakGlass.break_glass_credentials ?? 0,
                break_glass_events_today: breakGlass.break_glass_events_today ?? 0,
                break_glass_ready:
                    (breakGlass.ready ?? false) || (escrow.escrow_entries ?? 0) > 0,
                break_glass_by_mount: breakGlass.by_slot || breakGlass.by_mount || {},
            },
        };
    } catch (error) {
        console.error('Error fetching HSM dashboard metrics:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch HSM dashboard metrics: ${error.message}`,
        };
    }
};

//vault services
service.getHaStatus = async () => {
    const response_ha = await vaultGetHelperFunction({ url: BACKEND_API.GET_HA_STATUS });
    return response_ha?.data?.ha_enabled || false;

}

service.getDashboardData = async () => {



    const response_sec_engines = await vaultGetHelperFunction({ url: BACKEND_API.GET_SECRET_ENGINE });
    const response_auth_methods = await vaultGetHelperFunction({ url: BACKEND_API.GET_AUTHENTICATION_METHOD });
    const response_acl_policies = await vaultGetHelperFunction({ url: BACKEND_API.GET_ACL_POLICIES });

    // Count secret engines (excluding metadata fields)

    const secEnginesCount = response_sec_engines?.data?.data
        ? Object.keys(response_sec_engines.data.data).length
        : 0;

    // Count authentication methods

    const authMethodsCount = response_auth_methods?.data?.data?.auth
        ? Object.keys(response_auth_methods.data.data.auth).length
        : 0;

    // Count ACL policies

    const aclPoliciesCount = response_acl_policies?.data?.data?.keys
        ? response_acl_policies.data.data.keys.length
        : 0;

    return {
        status: 200,
        data: {
            sec_engines_count: secEnginesCount,
            auth_methods_count: authMethodsCount,
            acl_policies_count: aclPoliciesCount,
            // sec_engines: response_sec_engines?.data,
            // auth_methods: response_auth_methods?.data,
            // acl_policies: response_acl_policies?.data
        }
    }




}

service.getHealthStatus = async () => {
    const response = await vaultGetHelperFunction({ url: BACKEND_API.GET_HEALTH_STATUS });
    const vaultStatus = getVaultHttpStatus(response);
    // Vault is sealed (503) or uninitialized (501)
    if (isVaultUnhealthy(response)) {
        notificationService.triggerNotification('vault_failure', {
            action: 'VAULT_UNHEALTHY',
            status: `HTTP ${vaultStatus}`,
            detail: vaultStatus === 503
                ? 'Vault is sealed — secrets are inaccessible'
                : 'Vault is uninitialized'
        }).catch(() => { });
    }
    return response;
}


service.getSecretEngine = async () => {
    const response = await vaultGetHelperFunction({ url: BACKEND_API.GET_SECRET_ENGINE });

    if (response?.status && response.status >= 400) {
        return {
            status: response.status,
            success: false,
            message: response?.message || 'Failed to fetch secret engines from Vault',
            data: response?.data || null,
        };
    }

    if (response?.data?.data) {
        const filteredData = { ...response.data };
        const filteredNestedData = {};

        // Filter out sys/ and identity/ from nested data object
        for (const key in response.data.data) {
            if (key !== 'sys/' && key !== 'identity/') {
                filteredNestedData[key] = response.data.data[key];
            }
        }

        filteredData.data = filteredNestedData;

        // Also filter from top level if exists
        const topLevelFiltered = {};
        for (const key in filteredData) {
            if (key !== 'sys/' && key !== 'identity/') {
                topLevelFiltered[key] = filteredData[key];
            }
        }

        const engineCount = Object.keys(filteredNestedData).length;
        if (engineCount === 0) {
            return {
                status: 200,
                success: true,
                message: 'No secret engines found. Create a secret engine in Vault to get started.',
                data: topLevelFiltered,
            };
        }

        return {
            ...response,
            status: response?.status || 200,
            success: true,
            message: 'Secret engines fetched successfully',
            data: topLevelFiltered,
        };
    }

    return {
        status: 200,
        success: true,
        message: 'No secret engines found. Create a secret engine in Vault to get started.',
        data: response?.data || { data: {} },
    };
}

service.createSecretEngine = async (path, secretEngineData) => {
    return await vaultPostJsonHelperFunction({
        url: BACKEND_API.CREATE_SECRET_ENGINE(path),
        data: secretEngineData
    });
}

service.deleteSecretEngine = async (path) => {
    return await vaultDeleteHelperFunction({
        url: BACKEND_API.DELETE_SECRET_ENGINE(path)
    });
}

service.getAuthenticationMethod = async () => {
    return await vaultGetHelperFunction({ url: BACKEND_API.GET_AUTHENTICATION_METHOD });
}

service.getAclPolicies = async (policyName) => {
    return await vaultGetHelperFunction({ url: BACKEND_API.GET_ACL_POLICIES });
}
service.getAclPolicy = async (policyName) => {
    return await vaultGetHelperFunction({ url: BACKEND_API.GET_ACL_POLICY(policyName) });
}

service.createAclPolicy = async (policyName, policyData) => {
    return await vaultPutHelperFunction({
        url: BACKEND_API.CREATE_ACL_POLICY(policyName),
        data: policyData
    });
}

service.deleteAclPolicy = async (policyName) => {
    return await vaultDeleteHelperFunction({
        url: BACKEND_API.DELETE_ACL_POLICY(policyName)
    });
}

service.enableAuthMethod = async (path, authData, currentUser) => {
    const result = await vaultPostJsonHelperFunction({
        url: BACKEND_API.ENABLE_AUTH_METHOD(path),
        data: authData
    });
    if (result?.status === 200 || result?.status === 204) {
        logAdminActivity({
            action: 'ENABLE_AUTH_METHOD',
            target: path,
            detail: `Authentication method enabled at path: ${path}`,
            ...activityActor(currentUser)
        }, { before: null, after: { path, ...(authData || {}) } });
    }
    return result;
}

service.disableAuthMethod = async (path, currentUser) => {
    const result = await vaultDeleteHelperFunction({
        url: BACKEND_API.DISABLE_AUTH_METHOD(path)
    });
    if (result?.status === 200 || result?.status === 204) {
        logAdminActivity({
            action: 'DISABLE_AUTH_METHOD',
            target: path,
            detail: `Authentication method disabled at path: ${path}`,
            ...activityActor(currentUser)
        }, { before: { path }, after: null });
    }
    return result;
}

service.tuneAuthMethod = async (path, tuneData) => {
    return await vaultPostJsonHelperFunction({
        url: BACKEND_API.TUNE_AUTH_METHOD(path),
        data: tuneData
    });
}

// Vault Secret Metadata Services
service.listSecretsRoot = async (secret) => {
    return await vaultGetHelperFunction({
        url: BACKEND_API.LIST_SECRETS_ROOT(secret)
    });
}

service.listSecretsByPath = async (secret, path) => {


    const response = await vaultGetHelperFunction({
        url: BACKEND_API.LIST_SECRETS_BY_PATH(secret, path)
    });


    return response;
}

service.getSecretMetadata = async (secret, path, secretPath) => {
    return await vaultGetHelperFunction({
        url: BACKEND_API.GET_SECRET_METADATA(secret, path, secretPath)
    });
}

service.getSecretMetadataKeys = async (secret, path, secretPath) => {
    if (secretPath) {
        return await vaultGetHelperFunction({
            url: BACKEND_API.GET_SECRET_METADATA_KEYS_BY_PATH(secret, path, secretPath)
        });
    } else {
        return await vaultGetHelperFunction({
            url: BACKEND_API.GET_SECRET_METADATA_KEYS(secret, path)
        });
    }
}

// Combined API: Get both metadata and data keys by path
service.getCombinedSecretByPath = async (secret, path) => {
    try {
        const [metadataResponse, dataResponse] = await Promise.all([
            vaultGetHelperFunction({
                url: BACKEND_API.GET_COMBINED_SECRET_BY_PATH.METADATA(secret, path)
            }),
            vaultGetHelperFunction({
                url: BACKEND_API.GET_COMBINED_SECRET_BY_PATH.DATA(secret, path)
            })
        ]);

        return {
            status: 200,
            success: true,
            data: {
                metadata: metadataResponse?.data || null,
                keys: dataResponse?.data || null
            }
        };
    } catch (error) {
        console.error('Error getting combined secret by path:', error);
        return {
            status: error.status || 500,
            success: false,
            message: error.message || 'Failed to retrieve combined secret data'
        };
    }
}

// Combined API: Get both metadata and data keys by secret path
service.getCombinedSecretBySecretPath = async (secret, path, secretPath) => {
    try {
        const [metadataResponse, dataResponse] = await Promise.all([
            vaultGetHelperFunction({
                url: BACKEND_API.GET_COMBINED_SECRET_BY_SECRET_PATH.METADATA(secret, path, secretPath)
            }),
            vaultGetHelperFunction({
                url: BACKEND_API.GET_COMBINED_SECRET_BY_SECRET_PATH.DATA(secret, path, secretPath)
            })
        ]);

        return {
            status: 200,
            success: true,
            data: {
                metadata: metadataResponse?.data || null,
                keys: dataResponse?.data || null
            }
        };
    } catch (error) {
        console.error('Error getting combined secret by secret path:', error);
        return {
            status: error.status || 500,
            success: false,
            message: error.message || 'Failed to retrieve combined secret data'
        };
    }
}

service.createSecret = async (secret, path, secretData, currentUser) => {
    const result = await vaultPostJsonHelperFunction({
        url: BACKEND_API.CREATE_SECRET(secret, path),
        data: secretData
    });
    if (result?.status === 200 || result?.status === 201 || result?.status === 204) {
        logAdminActivity({
            action: 'CREATE_SECRET',
            target: `${secret}/${path}`,
            detail: `New secret created at: ${secret}/${path}`,
            ...activityActor(currentUser)
        }, {
            before: null,
            after: {
                secret,
                path,
                keys: secretData && typeof secretData === "object" ? Object.keys(secretData) : [],
            },
        });
    }
    return result;
}

service.deleteSecretMetadata = async (secret, path, currentUser) => {
    const result = await vaultDeleteHelperFunction({
        url: BACKEND_API.DELETE_SECRET_METADATA(secret, path)
    });
    if (result?.status === 200 || result?.status === 204) {
        logAdminActivity({
            action: 'DELETE_SECRET',
            target: `${secret}/${path}`,
            detail: `Secret deleted at: ${secret}/${path}`,
            ...activityActor(currentUser)
        }, { before: { secret, path }, after: null });
    }
    return result;
}

function updatePasswordPolicy(content, policies) {
    const lines = content.split("\n");

    const map = {
        "postgresql-user-password-history-size": policies.password.historySize,
        "postgresql-user-password-min-length": policies.password.minLength,
        "postgresql-user-password-require-digit": policies.password.requireDigit,
        "postgresql-user-password-max-age": policies.password.maxAge,
        "postgresql-user-password-min-age": policies.password.minAge,
        "postgresql-user-password-prohibit-username": policies.password.prohibitUsername,
        "postgresql-user-password-require-symbol": policies.password.requireSymbol,
        "postgresql-user-password-require-multiple-case": policies.password.requireMultipleCase,

        "ban-max-invalid-attempts": policies.ban.maxInvalidAttempts,
        "ban-address-duration": policies.ban.banDurationMinutes,
        "ban-max-addresses": policies.ban.maxTrackedAddresses
    };

    const updatedKeys = new Set();

    const newLines = lines.map(line => {
        if (!line || line.trim().startsWith("#")) return line;

        const [rawKey] = line.split("=");
        const key = rawKey?.trim();

        if (map.hasOwnProperty(key)) {
            updatedKeys.add(key);
            return `${key}=${map[key]}`;
        }

        return line;
    });

    // Add missing keys
    Object.keys(map).forEach(key => {
        if (!updatedKeys.has(key)) {
            newLines.push(`${key}=${map[key]}`);
        }
    });

    return newLines.join("\n");
}

function parsePolicy(content) {
    const result = {};

    content.split("\n").forEach(line => {
        if (!line || line.trim().startsWith("#")) return;

        const [key, value] = line.split("=");
        if (key && value !== undefined) {
            result[key.trim()] = value.trim();
        }
    });

    return result;
}

service.configurePasswordPolicy = async ({ policies, remoteServer }) => {

    if (!policies?.password || !policies?.ban) {
        return {
            status: 400,
            success: false,
            message: "Missing password or ban policies"
        };
    }

    if (!remoteServer?.ip || !remoteServer?.username || !remoteServer?.password) {
        return {
            status: 400,
            success: false,
            message: "Missing remote server credentials"
        };
    }

    const FILE_PATH =
        process.env.TBPAM_CORE_PROPERTIES_PATH ||
        "/etc/guacamole/guacamole.properties";

    return new Promise((resolve) => {
        const conn = new Client();
        let errorOccurred = false;

        const timeoutHandler = setTimeout(() => {
            if (!errorOccurred) {
                errorOccurred = true;
                conn.end();
                resolve({
                    status: 504,
                    success: false,
                    message: "SSH connection timeout"
                });
            }
        }, 30000);

        conn.on("ready", () => {
            clearTimeout(timeoutHandler);

            // 📥 Step 1: Read file
            conn.exec(`cat ${FILE_PATH} 2>/dev/null || echo ""`, (err, stream) => {
                if (err) {
                    conn.end();
                    return resolve({
                        status: 500,
                        success: false,
                        message: `Failed to read file: ${err.message}`
                    });
                }

                let fileContent = "";

                stream.on("data", d => fileContent += d.toString());

                stream.on("close", () => {

                    // 🧠 Update content
                    const updatedContent = updatePasswordPolicy(fileContent, policies);

                    const tempFile = "/tmp/policy_temp.conf";
                    const base64 = Buffer.from(updatedContent).toString("base64");

                    // 📤 Step 2: Write file
                    const writeCmd = `
                        echo "${base64}" | base64 -d > ${tempFile} &&
                        mv ${tempFile} ${FILE_PATH} &&
                        echo "SUCCESS" || echo "FAILED"
                    `;

                    conn.exec(writeCmd, (writeErr, writeStream) => {
                        if (writeErr) {
                            conn.end();
                            return resolve({
                                status: 500,
                                success: false,
                                message: `Write failed: ${writeErr.message}`
                            });
                        }

                        let output = "";
                        let stderr = "";

                        writeStream.on("data", d => output += d.toString());
                        writeStream.stderr.on("data", d => stderr += d.toString());

                        writeStream.on("close", (code) => {

                            if (code !== 0 || !output.includes("SUCCESS")) {
                                conn.end();
                                return resolve({
                                    status: 500,
                                    success: false,
                                    message: `Write failed: ${stderr || "Unknown error"}`
                                });
                            }

                            // 🔁 Step 3: Restart services
                            const restartCmd = `
                                sudo systemctl restart guacd.service && 
                                sudo systemctl restart tomcat.service && 
                                echo "RESTART_SUCCESS" || echo "RESTART_FAILED"
                            `;

                            conn.exec(restartCmd, (restartErr, restartStream) => {
                                if (restartErr) {
                                    conn.end();
                                    return resolve({
                                        status: 500,
                                        success: false,
                                        message: `Updated but restart failed: ${restartErr.message}`
                                    });
                                }

                                let restartOut = "";
                                let restartErrOut = "";

                                restartStream.on("data", d => restartOut += d.toString());
                                restartStream.stderr.on("data", d => restartErrOut += d.toString());

                                restartStream.on("close", (restartCode) => {
                                    conn.end();

                                    // 🧪 Debug logs (very useful)
                                    console.log("Restart STDOUT:", restartOut);
                                    console.log("Restart STDERR:", restartErrOut);

                                    if (restartCode !== 0 || !restartOut.includes("RESTART_SUCCESS")) {
                                        return resolve({
                                            status: 207,
                                            success: true,
                                            message: "Policy updated but restart failed",
                                            warning: restartErrOut || "Restart manually required"
                                        });
                                    }

                                    return resolve({
                                        status: 200,
                                        success: true,
                                        message: "Password policy updated and services restarted successfully"
                                    });
                                });
                            });
                        });
                    });
                });
            });
        });

        conn.on("error", (err) => {
            clearTimeout(timeoutHandler);
            if (!errorOccurred) {
                errorOccurred = true;

                let message = "SSH connection failed";
                let status = 500;

                if (err.message.includes("ENOTFOUND") || err.message.includes("ECONNREFUSED")) {
                    message = `Cannot reach remote server ${remoteServer.ip}`;
                    status = 503;
                } else if (err.message.includes("authentication")) {
                    message = "Authentication failed";
                    status = 401;
                } else if (err.message.includes("ETIMEDOUT")) {
                    message = "Connection timeout";
                    status = 504;
                }

                resolve({
                    status,
                    success: false,
                    message: `${message}: ${err.message}`
                });
            }
        });

        conn.connect({
            host: remoteServer.ip,
            port: remoteServer.port || 22,
            username: remoteServer.username,
            password: remoteServer.password,
            readyTimeout: 20000
        });
    });
};

service.getPasswordPolicy = async (remoteServer) => {

    const FILE_PATH =
        process.env.TBPAM_CORE_PROPERTIES_PATH ||
        "/etc/guacamole/guacamole.properties";

    return new Promise((resolve) => {
        const conn = new Client();

        conn.on("ready", () => {

            conn.exec(`cat ${FILE_PATH} 2>/dev/null || echo ""`, (err, stream) => {
                if (err) {
                    conn.end();
                    return resolve({
                        status: 500,
                        success: false,
                        message: err.message
                    });
                }

                let data = "";

                stream.on("data", d => data += d.toString());

                stream.on("close", () => {
                    conn.end();

                    const parsed = parsePolicy(data);

                    resolve({
                        status: 200,
                        success: true,
                        data: parsed
                    });
                });
            });
        });

        conn.on("error", (err) => {
            resolve({
                status: 500,
                success: false,
                message: err.message
            });
        });

        conn.connect({
            host: remoteServer.ip,
            port: remoteServer.port || 22,
            username: remoteServer.username,
            password: remoteServer.password
        });
    });
};

service.getCommandMonitoringData = async ({ connection_id, page = 0, limit = 10, search = '' }) => {
    try {
        // Validate connection_id
        if (!connection_id) {
            return {
                status: 400,
                success: false,
                message: "Connection ID is required"
            };
        }

        // Get SSH configuration from environment variables
        const host = process.env.TBPAM_CORE_HOST;
        const username = process.env.TBPAM_CORE_USERNAME;
        const password = process.env.TBPAM_CORE_PASSWORD;
        const port = parseInt(process.env.TBPAM_CORE_SSH_PORT) || 22;
        const monitoringPath = process.env.TBPAM_CORE_COMMAND_MONITORING_PATH || "/var/lib/guacamole/typescripts";

        // Validate required configuration
        if (!host || !username || !password) {
            return {
                status: 500,
                success: false,
                message: "Missing required SSH configuration in environment variables"
            };
        }

        // Create SSH connection
        const conn = await createSSHConnection({
            host,
            port,
            username,
            password,
            readyTimeout: 20000
        });

        try {
            // Construct log file path
            const logFilePath = `${monitoringPath}/${connection_id}.log`;

            // Read log file content
            const readCommand = wrapTbpamCoreCommand(`cat ${logFilePath} 2>/dev/null || echo "FILE_NOT_FOUND"`);
            const result = await executeSSHCommand(conn, readCommand);

            // Close SSH connection
            conn.end();

            // Check if file was found
            if (result.stdout.includes("FILE_NOT_FOUND") || result.code !== 0) {
                return {
                    status: 404,
                    success: false,
                    message: `Log file not found for connection ID: ${connection_id}`
                };
            }

            // Parse commands from log content
            const commands = parseCommandsFromLog(result.stdout);

            // Apply pagination and search
            const paginatedResult = paginationHelper({
                data: commands,
                page: page,
                limit: limit,
                search: search,
                searchable: ['command', 'user', 'host', 'path', 'prompt']
            });

            return {
                status: 200,
                success: true,
                message: "Command monitoring data fetched successfully",
                data: {
                    connection_id,
                    commands: paginatedResult.data,
                    total_commands: paginatedResult.pagination.totalRecords
                },
                pagination: paginatedResult.pagination
            };

        } catch (error) {
            // Close connection on error
            conn.end();
            throw error;
        }

    } catch (error) {
        console.error("Error fetching command monitoring data:", error);


        return {
            status: 500,
            success: false,
            message: `Failed to fetch command monitoring data: ${error.message}`
        };
    }
}


/**
 * Parses commands from Guacamole typescript log content
 * @param {string} logContent - Raw log file content
 * @returns {Array} - Array of command objects with timestamp and command
 */
// Helper function to clean ANSI escape codes and control characters
function cleanTerminalString(str) {
    if (!str) return '';


    // Remove ANSI escape codes (CSI sequences like \x1b[?2004h, \x1b[K, etc.)
    let cleaned = str.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');


    // Remove other ANSI escape sequences
    cleaned = cleaned.replace(/\x1b[=>]/g, '');


    // Remove bell character (\x07 or \u0007)
    cleaned = cleaned.replace(/\x07/g, '');


    // Process backspace characters (\x08 or \b) - remove the character before backspace and the backspace itself
    // Use a safe loop with a maximum iteration limit to prevent infinite loops
    let maxIterations = 100;
    let iteration = 0;
    while (cleaned.includes('\b') && iteration < maxIterations) {
        const beforeLength = cleaned.length;
        cleaned = cleaned.replace(/.\b/g, '');
        // If length didn't change, break to avoid infinite loop (e.g., backspace at start)
        if (cleaned.length === beforeLength) {
            // Just remove remaining backspaces
            cleaned = cleaned.replace(/\b/g, '');
            break;
        }
        iteration++;
    }


    // Remove other control characters except space, tab, and newline
    cleaned = cleaned.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');


    return cleaned.trim();
}

function parseCommandsFromLog(logContent) {
    const commands = [];


    // Split content into lines
    const lines = logContent.split('\n');


    // Regular expression to match command prompts
    // Matches patterns like: root@hostname:~#, user@host:/path$, etc.
    const promptRegex = /^(.+?)[@](.+?)[:](.*?)[#$]\s*(.*)$/;


    for (const line of lines) {
        // Clean the line first to remove ANSI codes
        const cleanedLine = cleanTerminalString(line);
        const trimmedLine = cleanedLine.trim();


        // Skip empty lines and typescript markers

        if (!trimmedLine ||
            trimmedLine === '[BEGIN TYPESCRIPT]' ||
            trimmedLine === '[END TYPESCRIPT]') {
            continue;
        }


        // Match command prompt pattern
        const match = trimmedLine.match(promptRegex);


        if (match) {
            const command = cleanTerminalString(match[4]);
            const user = cleanTerminalString(match[1]);
            const host = cleanTerminalString(match[2]);
            const path = cleanTerminalString(match[3]);


            // Only add if there's an actual command (not just prompt)
            if (command) {
                commands.push({
                    command: command,
                    prompt: `${user}@${host}:${path}`,
                    user: user,
                    host: host,
                    path: path
                });
            }
        }
    }


    return commands;
}

// ACL Policy Services
service.getCommonAclPolicies = async ({ page = 0, limit = 10, search = '' }) => {
    const offset = page * limit;
    let text = `SELECT * FROM acl_policy`;
    const values = [];
    const conditions = [];


    // Add search condition
    if (search) {
        conditions.push(`(policy_name ILIKE $${values.length + 1} OR description ILIKE $${values.length + 1})`);
        values.push(`%${search}%`);
    }


    // Combine conditions with WHERE
    if (conditions.length > 0) {
        text += ` WHERE ${conditions.join(' AND ')}`;
    }


    text += ` ORDER BY priority ASC, created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);


    const res = await query(text, values);

    // Fetch connection_id and connection_name from guacamole_connection for all device IDs
    const deviceIds = [...new Set((res.rows || []).flatMap(row => (row.devices || []).filter(Boolean)))];
    let connectionMap = {};
    if (deviceIds.length > 0) {
        try {
            const idsAsInts = deviceIds.map(id => parseInt(id, 10)).filter(n => !Number.isNaN(n));
            if (idsAsInts.length > 0) {
                const connRes = await query(
                    'SELECT connection_id, connection_name FROM guacamole_connection WHERE connection_id = ANY($1)',
                    [idsAsInts]
                );
                connRes.rows.forEach(row => {
                    connectionMap[String(row.connection_id)] = {
                        connection_id: row.connection_id,
                        connection_name: row.connection_name ?? null
                    };
                });
            }
        } catch (err) {
            console.error('Error fetching device names from guacamole_connection:', err.message);
        }
    }
    const data = res.rows.map(row => {
        const devices = (row.devices || []).map(deviceId => {
            const key = String(deviceId);
            return connectionMap[key] ?? { connection_id: deviceId, connection_name: null };
        });
        return { ...row, devices };
    });

    // Get total count for pagination with same conditions
    let countText = `SELECT COUNT(*) FROM acl_policy`;
    let countValues = [];
    const countConditions = [];


    if (search) {
        countConditions.push(`(policy_name ILIKE $${countValues.length + 1} OR description ILIKE $${countValues.length + 1})`);
        countValues.push(`%${search}%`);
    }


    if (countConditions.length > 0) {
        countText += ` WHERE ${countConditions.join(' AND ')}`;
    }


    const countRes = await query(countText, countValues);
    const totalRecords = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = parseInt(page);

    return {
        status: 200,
        success: true,
        message: "ACL policies fetched successfully",
        data,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit: parseInt(limit),
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0
        }
    };
}

service.getCommandAclPolicy = async (id) => {
    try {
        const text = `SELECT * FROM acl_policy WHERE id = $1`;
        const values = [id];
        const res = await query(text, values);


        if (res.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "ACL policy not found"
            };
        }


        return {
            status: 200,
            success: true,
            message: "ACL policy fetched successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error fetching ACL policy:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch ACL policy: ${error.message}`
        };
    }
}

service.createCommandAclPolicy = async (data, performed_by) => {
    try {
        const {
            policy_name,
            description,
            protocol,
            priority,
            default_action,
            status,
            stop_evaluation_on_match,
            custom_deny_message,
            blocked_message,
            users,
            devices,
            command_groups
        } = data;

        // Validate required fields
        if (!policy_name) {
            return {
                status: 400,
                success: false,
                message: "Policy name is required"
            };
        }

        // Check if policy with same name already exists
        const checkText = `SELECT id FROM acl_policy WHERE policy_name = $1`;
        const checkRes = await query(checkText, [policy_name]);


        if (checkRes.rows.length > 0) {
            return {
                status: 409,
                success: false,
                message: "ACL policy with this name already exists"
            };
        }

        const deviceList = normalizeDeviceIdsForQuery(devices);
        const usersArr = normalizeJsonArrayInput(users)
            .map((u) => String(u).trim())
            .filter(Boolean);
        const commandGroupsArr = normalizeCommandGroupNames(command_groups);

        if (!deviceList.length) {
            return {
                status: 400,
                success: false,
                message: 'At least one device (Guacamole connection ID) is required',
            };
        }
        if (!usersArr.length) {
            return {
                status: 400,
                success: false,
                message: 'At least one user is required',
            };
        }
        if (!commandGroupsArr.length) {
            return {
                status: 400,
                success: false,
                message: 'At least one command group is required',
            };
        }

        const connectionIps = await service.resolveOrderedConnectionIps(deviceList);

        const text = `INSERT INTO acl_policy 
            (policy_name, description, protocol, priority, default_action, status, 
             stop_evaluation_on_match, custom_deny_message, blocked_message, users, devices, command_groups, connection_ips) 
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) 
            RETURNING *`;

        const msg = blocked_message != null ? blocked_message : custom_deny_message;
        const values = [
            policy_name,
            description || null,
            protocol || 'SSH',
            priority || 1,
            default_action || 'deny',
            status !== undefined ? status : true,
            stop_evaluation_on_match || false,
            custom_deny_message || null,
            msg || null,
            JSON.stringify(usersArr),
            JSON.stringify(deviceList),
            JSON.stringify(commandGroupsArr),
            JSON.stringify(connectionIps)
        ];


        const res = await query(text, values, { isWrite: true });

        try {
            await service.invalidateApprovedGrantsForPolicyScope(res.rows[0]);
            await service.updateAclConfigFile();
        } catch (syncError) {
            console.error('ACL policy saved but file sync failed:', syncError.message);
            return {
                status: 500,
                success: false,
                message: `ACL policy created in database but failed to sync command-acl.conf: ${syncError.message}`,
                data: res.rows[0],
            };
        }

        logAdminActivity({
            action: 'CREATE_ACL_POLICY',
            target: policy_name,
            protocol: protocol || 'SSH',
            detail: `ACL policy created: ${policy_name} (protocol: ${protocol || 'SSH'})`,
            performed_by: performed_by,
        }, { before: null, after: res.rows[0] });

        return {
            status: 201,
            success: true,
            message: "ACL policy created successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error creating ACL policy:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to create ACL policy: ${error.message}`
        };
    }
}

service.updateCommandAclPolicy = async (id, data, performed_by) => {
    try {
        // Check if policy exists
        const checkText = `SELECT * FROM acl_policy WHERE id = $1`;
        const checkRes = await query(checkText, [id]);
        const beforePolicy = checkRes.rows[0] ?? null;


        if (checkRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "ACL policy not found"
            };
        }

        const {
            policy_name,
            description,
            protocol,
            priority,
            default_action,
            status,
            stop_evaluation_on_match,
            custom_deny_message,
            blocked_message,
            users,
            devices,
            command_groups
        } = data;

        // Check if new policy_name conflicts with existing policy (excluding current policy)
        if (policy_name) {
            const nameCheckText = `SELECT id FROM acl_policy WHERE policy_name = $1 AND id != $2`;
            const nameCheckRes = await query(nameCheckText, [policy_name, id]);


            if (nameCheckRes.rows.length > 0) {
                return {
                    status: 409,
                    success: false,
                    message: "ACL policy with this name already exists"
                };
            }
        }

        // Build dynamic update query
        const updates = [];
        const values = [];
        let paramIndex = 1;

        if (policy_name !== undefined) {
            updates.push(`policy_name = $${paramIndex++}`);
            values.push(policy_name);
        }
        if (description !== undefined) {
            updates.push(`description = $${paramIndex++}`);
            values.push(description);
        }
        if (protocol !== undefined) {
            updates.push(`protocol = $${paramIndex++}`);
            values.push(protocol);
        }
        if (priority !== undefined) {
            updates.push(`priority = $${paramIndex++}`);
            values.push(priority);
        }
        if (default_action !== undefined) {
            updates.push(`default_action = $${paramIndex++}`);
            values.push(default_action);
        }
        if (status !== undefined) {
            updates.push(`status = $${paramIndex++}`);
            values.push(status);
        }
        if (stop_evaluation_on_match !== undefined) {
            updates.push(`stop_evaluation_on_match = $${paramIndex++}`);
            values.push(stop_evaluation_on_match);
        }
        if (custom_deny_message !== undefined) {
            updates.push(`custom_deny_message = $${paramIndex++}`);
            values.push(custom_deny_message);
        }
        if (blocked_message !== undefined) {
            updates.push(`blocked_message = $${paramIndex++}`);
            values.push(blocked_message);
        }
        if (devices !== undefined) {
            const deviceList = normalizeDeviceIdsForQuery(devices);
            if (!deviceList.length) {
                return {
                    status: 400,
                    success: false,
                    message: 'At least one device (Guacamole connection ID) is required',
                };
            }
            updates.push(`devices = $${paramIndex++}`);
            values.push(JSON.stringify(deviceList));
            const connectionIps = await service.resolveOrderedConnectionIps(deviceList);
            updates.push(`connection_ips = $${paramIndex++}`);
            values.push(JSON.stringify(connectionIps));
        }
        if (users !== undefined) {
            const usersArr = normalizeJsonArrayInput(users)
                .map((u) => String(u).trim())
                .filter(Boolean);
            if (!usersArr.length) {
                return {
                    status: 400,
                    success: false,
                    message: 'At least one user is required',
                };
            }
            updates.push(`users = $${paramIndex++}`);
            values.push(JSON.stringify(usersArr));

            if (devices === undefined && beforePolicy) {
                const deviceList = normalizeDeviceIdsForQuery(beforePolicy.devices);
                if (deviceList.length > 0) {
                    const connectionIps = await service.resolveOrderedConnectionIps(deviceList);
                    updates.push(`connection_ips = $${paramIndex++}`);
                    values.push(JSON.stringify(connectionIps));
                }
            }
        }
        if (command_groups !== undefined) {
            const commandGroupsArr = normalizeCommandGroupNames(command_groups);
            if (!commandGroupsArr.length) {
                return {
                    status: 400,
                    success: false,
                    message: 'At least one command group is required',
                };
            }
            updates.push(`command_groups = $${paramIndex++}`);
            values.push(JSON.stringify(commandGroupsArr));

            if (devices === undefined && beforePolicy) {
                const deviceList = normalizeDeviceIdsForQuery(beforePolicy.devices);
                if (deviceList.length > 0) {
                    const connectionIps = await service.resolveOrderedConnectionIps(deviceList);
                    updates.push(`connection_ips = $${paramIndex++}`);
                    values.push(JSON.stringify(connectionIps));
                }
            }
        }

        // Always update updated_at
        updates.push(`updated_at = CURRENT_TIMESTAMP`);

        if (updates.length === 1) { // Only updated_at, no actual changes
            return {
                status: 400,
                success: false,
                message: "No fields to update"
            };
        }

        values.push(id);
        const text = `UPDATE acl_policy SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;


        const res = await query(text, values, { isWrite: true });
        const savedPolicy = res.rows[0];

        try {
            await service.invalidateApprovedGrantsForPolicyScope(savedPolicy);
            await service.updateAclConfigFile();
        } catch (syncError) {
            console.error('ACL policy saved but file sync failed:', syncError.message);
            return {
                status: 500,
                success: false,
                message: `ACL policy updated in database but failed to sync command-acl.conf: ${syncError.message}`,
                data: res.rows[0],
            };
        }

        logAdminActivity({
            action: 'UPDATE_ACL_POLICY',
            target: `Policy ID: ${id}`,
            detail: `ACL policy updated: ID ${id}`,
            performed_by: performed_by,
        }, { before: beforePolicy, after: res.rows[0] });

        return {
            status: 200,
            success: true,
            message: "ACL policy updated successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error updating ACL policy:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to update ACL policy: ${error.message}`
        };
    }
}

const appendCommandLogTypeFilter = (type, conditions, params, nextParamIndex) => {
    if (!type) return nextParamIndex;
    if (String(type).toLowerCase() === 'audit') {
        conditions.push(`type IN ('restricted', 'dangerous')`);
        return nextParamIndex;
    }
    conditions.push(`type = $${nextParamIndex}`);
    params.push(type);
    return nextParamIndex + 1;
};

service.getCommandLogs = async ({
    page = 0,
    limit = 10,
    type,
    username,
    asset_ip,
    search,
    start_date,
    end_date,
    interval
}) => {
    try {

        const currentPage = parseInt(page);
        const pageLimit = parseInt(limit);
        const offset = currentPage * pageLimit;

        let paramIndex = 1;
        const conditions = [];
        const params = [];

        paramIndex = appendCommandLogTypeFilter(type, conditions, params, paramIndex);

        if (username) {
            conditions.push(`username ILIKE $${paramIndex++}`);
            params.push(`%${username}%`);
        }

        if (asset_ip) {
            conditions.push(`asset_ip = $${paramIndex++}`);
            params.push(asset_ip);
        }

        if (search) {
            conditions.push(`(
                username ILIKE $${paramIndex} OR
                asset_ip ILIKE $${paramIndex} OR
                command ILIKE $${paramIndex}
            )`);
            params.push(`%${search}%`);
            paramIndex++;
        }

        if (start_date) {
            conditions.push(`timestamp >= $${paramIndex++}`);
            params.push(parseEpochMsToISO(start_date) ?? start_date);
        }

        if (end_date) {
            conditions.push(`timestamp <= $${paramIndex++}`);
            params.push(parseEpochMsToISO(end_date) ?? end_date);
        }


        const intervalMap = {
            '1d': '1 day',
            '7d': '7 days',
            '30d': '30 days'
        };

        if (interval && intervalMap[interval]) {
            conditions.push(`timestamp >= NOW() - ($${paramIndex++})::interval`);
            params.push(intervalMap[interval]);
        }

        const whereClause = conditions.length > 0
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const countQuery = `
            SELECT COUNT(*) 
            FROM command_logs
            ${whereClause}
        `;

        const countResult = await query(countQuery, params);
        const totalRecords = parseInt(countResult.rows[0].count);
        const totalPages = Math.ceil(totalRecords / pageLimit);

        const dataQuery = `
            SELECT 
                id,
                timestamp,
                asset_ip,
                connection_session_id,
                session_id,
                username,
                execution_path,
                command,
                type,
                command_status,
                exit_code,
                created_at,
                updated_at,
                asset_username
            FROM command_logs
            ${whereClause}
            ORDER BY timestamp DESC
            LIMIT $${paramIndex++}
            OFFSET $${paramIndex}
        `;

        const dataParams = [...params, pageLimit, offset];

        const result = await query(dataQuery, dataParams);


        return {
            status: 200,
            success: true,
            data: {
                logs: result.rows,
                pagination: {
                    totalRecords,
                    totalPages,
                    currentPage,
                    limit: pageLimit,
                    hasNextPage: currentPage + 1 < totalPages,
                    hasPreviousPage: currentPage > 0
                }
            }
        };

    } catch (error) {
        console.error("Error fetching command logs:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch command logs: ${error.message}`
        };
    }
};

service.exportCommandLogs = async ({
    type,
    username,
    asset_ip,
    search,
    start_date,
    end_date,
    interval
}) => {
    try {
        let paramIndex = 1;
        const conditions = [];
        const params = [];

        paramIndex = appendCommandLogTypeFilter(type, conditions, params, paramIndex);

        if (username) {
            conditions.push(`username ILIKE $${paramIndex++}`);
            params.push(`%${username}%`);
        }

        if (asset_ip) {
            conditions.push(`asset_ip = $${paramIndex++}`);
            params.push(asset_ip);
        }

        if (search) {
            conditions.push(`(
                username ILIKE $${paramIndex} OR
                asset_ip ILIKE $${paramIndex} OR
                command ILIKE $${paramIndex}
            )`);
            params.push(`%${search}%`);
            paramIndex++;
        }

        if (start_date) {
            conditions.push(`timestamp >= $${paramIndex++}`);
            params.push(parseEpochMsToISO(start_date) ?? start_date);
        }

        if (end_date) {
            conditions.push(`timestamp <= $${paramIndex++}`);
            params.push(parseEpochMsToISO(end_date) ?? end_date);
        }

        const intervalMap = {
            '1d': '1 day',
            '7d': '7 days',
            '30d': '30 days'
        };

        if (interval && intervalMap[interval]) {
            conditions.push(`timestamp >= NOW() - ($${paramIndex++})::interval`);
            params.push(intervalMap[interval]);
        }

        const whereClause = conditions.length > 0
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const dataQuery = `
            SELECT
                id,
                timestamp,
                asset_ip,
                connection_session_id,
                session_id,
                username,
                asset_username,
                execution_path,
                command,
                type,
                command_status,
                exit_code,
                created_at
            FROM command_logs
            ${whereClause}
            ORDER BY timestamp DESC
        `;

        const result = await query(dataQuery, params);

        return {
            status: 200,
            success: true,
            message: 'Command logs exported successfully',
            data: result.rows
        };

    } catch (error) {
        console.error('Error exporting command logs:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to export command logs: ${error.message}`
        };
    }
};

service.getCommandLogUsers = async ({ search = '' }) => {
    try {
        const params = [];
        let paramIndex = 1;

        let usernameCondition = '';
        if (search) {
            usernameCondition = `AND username ILIKE $${paramIndex++}`;
            params.push(`%${search}%`);
        }

        const result = await query(
            `SELECT DISTINCT username
             FROM command_logs
             WHERE 1=1 ${usernameCondition}
             ORDER BY username ASC`,
            params
        );

        return {
            status: 200,
            success: true,
            data: result.rows.map(r => r.username).filter(Boolean)
        };

    } catch (error) {
        console.error('Error fetching command log users:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch command log users: ${error.message}`
        };
    }
};

service.syncCommandLogs = syncCommandLogsFromService;

service.getCommandMonitoringByInterval = async ({ interval = '1d', type, search = '' }) => {
    try {
        const intervalMap = {
            '1d': '1 day',
            '7d': '7 days',
            '30d': '30 days'
        };

        if (!intervalMap[interval]) {
            throw new Error('Invalid interval');
        }

        const conditions = [`timestamp >= NOW() - INTERVAL '${intervalMap[interval]}'`];
        const values = [];
        const normalizedSearch = search !== undefined && search !== null ? String(search).trim() : '';

        if (type) {
            if (String(type).toLowerCase() === 'audit') {
                conditions.push(`type IN ('restricted', 'dangerous')`);
            } else {
                values.push(type);
                conditions.push(`type = $${values.length}`);
            }
        }

        if (normalizedSearch) {
            values.push(`%${normalizedSearch}%`);
            conditions.push(
                `(username ILIKE $${values.length} OR asset_ip ILIKE $${values.length} OR command ILIKE $${values.length})`
            );
        }

        const text = `
            SELECT 
                asset_ip, connection_session_id, session_id, 
                username, execution_path, command, type, command_status, timestamp, created_at
            FROM command_logs
            WHERE ${conditions.join(' AND ')}
            ORDER BY timestamp DESC
        `;

        const res = await query(text, values);

        return {
            status: 200,
            success: true,
            message: "Command logs fetched successfully",
            data: res.rows
        };

    } catch (error) {
        console.error("Error fetching command logs by interval:", error.message);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch command logs by interval: ${error.message}`
        };
    }
};

service.deleteCommandAclPolicy = async (id, performed_by) => {
    try {
        // Check if policy exists
        console.log("-------------------------id-------------------------", id);
        console.log("-------------------------id-------------------------", id);
        const checkText = `SELECT * FROM acl_policy WHERE id = $1`;
        const checkRes = await query(checkText, [id]);
        const beforePolicy = checkRes.rows[0] ?? null;


        if (checkRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "ACL policy not found"
            };
        }

        const text = `DELETE FROM acl_policy WHERE id = $1 RETURNING *`;
        const values = [id];
        const res = await query(text, values, { isWrite: true });

        // Regenerate ACL config so the deleted policy's rules are removed from the file
        await service.updateAclConfigFile();

        logAdminActivity({
            action: 'DELETE_ACL_POLICY',
            target: `Policy ID: ${id}`,
            detail: `ACL policy deleted: ID ${id}`,
            performed_by: performed_by,
        }, { before: beforePolicy, after: null });

        return {
            status: 200,
            success: true,
            message: "ACL policy deleted successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error deleting ACL policy:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to delete ACL policy: ${error.message}`
        };
    }
}

//commadn acl dashboard data
service.getCommandAclDashboardData = async () => {

    try {
        const commandaclquuery = 'select count (*) from acl_policy';
        const commandgroupquery = 'select count (*) from command_groups';
        const commandlogquery = "select count (*) from command_logs where type = 'restricted'";

        const commandaclresult = await query(commandaclquuery, [])
        const commandgroupresult = await query(commandgroupquery, [])
        const commandlogresult = await query(commandlogquery, [])

        return {
            status: 200,
            success: true,
            message: "Command ACL dashboard data fetched successfully",
            data: {
                commandacl: commandaclresult.rows[0].count,
                commandgroup: commandgroupresult.rows[0].count,
                commandlog: commandlogresult.rows[0].count
            }
        }
    } catch (error) {
        console.error("Error fetching command ACL dashboard data:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch command ACL dashboard data: ${error.message}`
        };
    }
};

// Command Groups Services
service.getCommandGroups = async ({ page = 0, limit = 10, search = '' }) => {
    const offset = page * limit;
    let text = `SELECT * FROM command_groups`;
    const values = [];
    const conditions = [];


    // Add search condition
    if (search) {
        conditions.push(`(group_name ILIKE $${values.length + 1} OR group_description ILIKE $${values.length + 1})`);
        values.push(`%${search}%`);
    }

    // Combine conditions with WHERE
    if (conditions.length > 0) {
        text += ` WHERE ${conditions.join(' AND ')}`;
    }


    text += ` ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);


    const res = await query(text, values);


    // Get total count for pagination with same conditions
    let countText = `SELECT COUNT(*) FROM command_groups`;
    let countValues = [];
    const countConditions = [];


    if (search) {
        countConditions.push(`(group_name ILIKE $${countValues.length + 1} OR group_description ILIKE $${countValues.length + 1})`);
        countValues.push(`%${search}%`);
    }

    if (countConditions.length > 0) {
        countText += ` WHERE ${countConditions.join(' AND ')}`;
    }


    const countRes = await query(countText, countValues);
    const totalRecords = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = parseInt(page);

    return {
        status: 200,
        success: true,
        message: "Command groups fetched successfully",
        data: res.rows,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit: parseInt(limit),
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0
        }
    };
}

service.getCommandGroup = async (id) => {
    try {
        const text = `SELECT * FROM command_groups WHERE id = $1`;
        const values = [id];
        const res = await query(text, values);


        if (res.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "Command group not found"
            };
        }


        return {
            status: 200,
            success: true,
            message: "Command group fetched successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error fetching command group:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch command group: ${error.message}`
        };
    }
}

service.createCommandGroup = async (data) => {
    try {
        const {
            group_name,
            group_description,
            status,
            command_list
        } = data;

        // Validate required fields
        if (!group_name) {
            return {
                status: 400,
                success: false,
                message: "Group name is required"
            };
        }

        // Validate command_list format
        if (command_list && !Array.isArray(command_list)) {
            return {
                status: 400,
                success: false,
                message: "Command list must be an array"
            };
        }

        const checkText = `SELECT id FROM command_groups WHERE group_name = $1`;
        const checkRes = await query(checkText, [group_name]);


        if (checkRes.rows.length > 0) {
            return {
                status: 409,
                success: false,
                message: "Command group with this name already exists"
            };
        }

        const text = `INSERT INTO command_groups
            (group_name, group_description, status, command_list)
            VALUES ($1, $2, $3, $4)
            RETURNING *`;


        const values = [
            group_name,
            group_description || null,
            status !== undefined ? status : true,
            JSON.stringify(command_list || [])
        ];


        const res = await query(text, values, { isWrite: true });

        // Sync ACL file from DB so policies that reference command groups get updated
        await service.updateAclConfigFile();

        return {
            status: 201,
            success: true,
            message: "Command group created successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error creating command group:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to create command group: ${error.message}`
        };
    }
}

service.updateCommandGroup = async (id, data) => {
    try {
        const checkText = `SELECT id, group_name, command_list FROM command_groups WHERE id = $1`;
        const checkRes = await query(checkText, [id]);


        if (checkRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "Command group not found"
            };
        }

        const beforeRow = checkRes.rows[0];
        const previousCommandList = parseJsonArrayField(beforeRow.command_list)
            .map((c) => String(c).trim())
            .filter(Boolean);
        const groupNameBefore = String(beforeRow.group_name).trim();

        const {
            group_name,
            group_description,
            status,
            command_list
        } = data;

        if (group_name) {
            const nameCheckText = `SELECT id FROM command_groups WHERE group_name = $1 AND id != $2`;
            const nameCheckRes = await query(nameCheckText, [group_name, id]);


            if (nameCheckRes.rows.length > 0) {
                return {
                    status: 409,
                    success: false,
                    message: "Command group with this name already exists"
                };
            }
        }

        // Validate command_list format if provided
        if (command_list !== undefined && !Array.isArray(command_list)) {
            return {
                status: 400,
                success: false,
                message: "Command list must be an array"
            };
        }

        // Build dynamic update query
        const updates = [];
        const values = [];
        let paramIndex = 1;

        if (group_name !== undefined) {
            updates.push(`group_name = $${paramIndex++}`);
            values.push(group_name);
        }
        if (group_description !== undefined) {
            updates.push(`group_description = $${paramIndex++}`);
            values.push(group_description);
        }
        if (status !== undefined) {
            updates.push(`status = $${paramIndex++}`);
            values.push(status);
        }
        if (command_list !== undefined) {
            updates.push(`command_list = $${paramIndex++}`);
            values.push(JSON.stringify(command_list));
        }

        // Always update updated_at
        updates.push(`updated_at = CURRENT_TIMESTAMP`);

        if (updates.length === 1) { // Only updated_at, no actual changes
            return {
                status: 400,
                success: false,
                message: "No fields to update"
            };
        }

        values.push(id);
        const text = `UPDATE command_groups SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;


        const res = await query(text, values, { isWrite: true });

        const updatedRow = res.rows[0];
        const newCommandList = parseJsonArrayField(updatedRow.command_list)
            .map((c) => String(c).trim())
            .filter(Boolean);
        const groupNameAfter = String(updatedRow.group_name).trim();
        const previousSet = new Set(previousCommandList);
        const addedCommands = newCommandList.filter((c) => !previousSet.has(c));

        if (addedCommands.length > 0) {
            await service.invalidateApprovedGrantsForGroupCommands(groupNameAfter, addedCommands);
        }

        // Regenerate ACL config so policies referencing this group pick up the new command list
        await service.updateAclConfigFile();

        return {
            status: 200,
            success: true,
            message: "Command group updated successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error updating command group:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to update command group: ${error.message}`
        };
    }
}

service.deleteCommandGroup = async (id) => {
    try {
        // Get group name before delete so we can cascade-remove from acl_policy.command_groups
        const getText = `SELECT id, group_name FROM command_groups WHERE id = $1`;
        const getRes = await query(getText, [id]);

        if (getRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "Command group not found"
            };
        }

        const groupName = getRes.rows[0].group_name;

        const text = `DELETE FROM command_groups WHERE id = $1 RETURNING *`;
        const values = [id];
        const res = await query(text, values, { isWrite: true });

        // Cascade: remove this group name from every acl_policy.command_groups array
        // Use $1 (text) for comparison and $2 (jsonb array as string) for containment so parameter types are clear
        const cascadeText = `
            UPDATE acl_policy
            SET command_groups = (
                SELECT coalesce(jsonb_agg(elem::jsonb), '[]'::jsonb)
                FROM jsonb_array_elements_text(command_groups) AS elem
                WHERE elem <> $1
            )
            WHERE command_groups @> $2::jsonb
        `;
        await query(cascadeText, [groupName, JSON.stringify([groupName])], { isWrite: true });

        // Regenerate ACL config so policies referencing this group are updated
        await service.updateAclConfigFile();

        return {
            status: 200,
            success: true,
            message: "Command group deleted successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error deleting command group:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to delete command group: ${error.message}`
        };
    }
}

// Login Logs Service
const SAFE_INTERVALS = new Set(['1h', '6h', '12h', '1d', '7d', '30d', '90d']);

const getSafeInterval = (interval = '1d') => {
    if (!interval || !SAFE_INTERVALS.has(interval)) return '1d';
    return interval;
};

const mapIntervalToSql = (interval = '1d') => {
    const normalizedInterval = getSafeInterval(interval);
    if (normalizedInterval === '1h') return '1 hour';
    if (normalizedInterval === '6h') return '6 hours';
    if (normalizedInterval === '12h') return '12 hours';
    if (normalizedInterval === '7d') return '7 days';
    if (normalizedInterval === '30d') return '30 days';
    if (normalizedInterval === '90d') return '90 days';
    return '1 day';
};

const getPaginatedLogs = async ({
    selectColumns,
    fromClause,
    timeColumn = 'created_at',
    fixedClause = '',
    searchClause = '',
    searchValue = '',
    page = 0,
    limit = 10,
    interval = '1d',
}) => {
    const sanitizedPage = Number.isFinite(Number(page)) && Number(page) >= 0 ? Number(page) : 0;
    const sanitizedLimit = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Number(limit) : 10;
    const offset = sanitizedPage * sanitizedLimit;
    const intervalSql = mapIntervalToSql(interval);
    const hasSearch = Boolean(searchValue);

    let whereClause = `${timeColumn} >= NOW() - INTERVAL '${intervalSql}'`;
    if (fixedClause) {
        whereClause += ` AND (${fixedClause})`;
    }
    if (searchClause && hasSearch) {
        whereClause += ` AND (${searchClause})`;
    }

    const values = [];
    if (searchClause && hasSearch) {
        values.push(`%${searchValue}%`);
    }
    values.push(sanitizedLimit, offset);

    const dataQuery = `
        SELECT ${selectColumns}
        FROM ${fromClause}
        WHERE ${whereClause}
        ORDER BY ${timeColumn} DESC
        LIMIT $${values.length - 1} OFFSET $${values.length}
    `;

    const countValues = [];
    if (searchClause && hasSearch) {
        countValues.push(`%${searchValue}%`);
    }
    const countQuery = `
        SELECT COUNT(*) AS total
        FROM ${fromClause}
        WHERE ${whereClause}
    `;

    const [dataRes, countRes] = await Promise.all([
        query(dataQuery, values),
        query(countQuery, countValues),
    ]);

    const totalRecords = parseInt(countRes.rows?.[0]?.total || '0', 10);
    const totalPages = Math.ceil(totalRecords / sanitizedLimit);

    return {
        status: 200,
        success: true,
        data: dataRes.rows || [],
        pagination: {
            totalRecords,
            totalPages,
            currentPage: sanitizedPage,
            limit: sanitizedLimit,
            hasNextPage: sanitizedPage + 1 < totalPages,
            hasPreviousPage: sanitizedPage > 0,
        },
    };
};

service.createLoginLog = async (data) => {
    const { session_id, username, login_time, logout_time, status } = data;
    const text = `INSERT INTO login_logs (session_id, username, login_time, logout_time, status) VALUES ($1, $2, $3, $4, $5) RETURNING *`;
    const values = [session_id, username, login_time || new Date(), logout_time, status];
    const res = await query(text, values, { isWrite: true });
    return {
        status: 201,
        success: true,
        message: "Login log created successfully",
        data: res.rows[0]
    };
}

service.getLoginLogs = async ({ page, limit, search = '', interval }) => {
    const offset = page * limit;
    let text = `SELECT username, login_time, logout_time, status, private_ip FROM login_logs`;
    const values = [];
    const conditions = [];


    // Add search condition
    if (search) {
        conditions.push(`(username ILIKE $${values.length + 1} OR status ILIKE $${values.length + 1} OR private_ip ILIKE $${values.length + 1})`);
        values.push(`%${search}%`);
    }

    // Add interval condition
    if (interval) {
        conditions.push(`login_time >= NOW() - INTERVAL '${interval}'`);
    }

    // Combine conditions with WHERE
    if (conditions.length > 0) {
        text += ` WHERE ${conditions.join(' AND ')}`;
    }


    text += ` ORDER BY login_time DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);


    const res = await query(text, values);


    // Get total count for pagination with same conditions
    let countText = `SELECT COUNT(*) FROM login_logs`;
    let countValues = [];
    const countConditions = [];


    if (search) {
        countConditions.push(`(username ILIKE $${countValues.length + 1} OR status ILIKE $${countValues.length + 1} OR private_ip ILIKE $${countValues.length + 1})`);
        countValues.push(`%${search}%`);
    }


    if (interval) {
        countConditions.push(`login_time >= NOW() - INTERVAL '${interval}'`);
    }

    if (countConditions.length > 0) {
        countText += ` WHERE ${countConditions.join(' AND ')}`;
    }


    const countRes = await query(countText, countValues);
    const totalRecords = parseInt(countRes.rows[0].count);
    const totalPages = Math.ceil(totalRecords / limit);
    const currentPage = parseInt(page);
    // console.log("res", res.rows)
    return {
        status: 200,
        data: res.rows,
        pagination: {
            totalRecords,
            totalPages,
            currentPage,
            limit: parseInt(limit),
            hasNextPage: currentPage + 1 < totalPages,
            hasPreviousPage: currentPage > 0
        }
    };
}

service.getLoginLogsByInterval = async ({ interval = '1d', search = '' }) => {
    try {
        let text = `SELECT username, login_time, logout_time, status, private_ip FROM login_logs`;
        const values = [];
        const conditions = [];

        if (search) {

            conditions.push(`(username ILIKE $${conditions.length + 1} OR status ILIKE $${conditions.length + 1} OR private_ip ILIKE $${conditions.length + 1})`);
            values.push(`%${search}%`);

        }
        // Add interval condition
        if (interval) {
            conditions.push(`login_time >= NOW() - INTERVAL '${interval}'`);
        }

        if (conditions.length > 0) {
            text += ` WHERE ${conditions.join(' AND ')}`;
        }

        text += ` ORDER BY login_time DESC`;

        const res = await query(text, values);

        return {
            status: 200,
            success: true,
            message: "Login logs retrieved successfully",
            data: res.rows,
            total: res.rows.length,
            interval
        };
    } catch (error) {
        console.error('Error retrieving login logs by interval:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve login logs: ${error.message}`
        };
    }
}

service.getLoginLogById = async (id) => {
    const text = `SELECT * FROM login_logs WHERE id = $1`;
    const res = await query(text, [id]);


    if (res.rows.length === 0) {
        return {
            status: 404,
            success: false,
            message: 'Login log not found'
        };
    }


    return {
        status: 200,
        success: true,
        data: res.rows[0]
    };
}

service.getLoginLogsStats = async ({ interval }) => {
    try {
        const intervalClause = interval ? `login_time >= NOW() - INTERVAL '${interval}'` : null;
        const whereClause = intervalClause ? `WHERE ${intervalClause}` : '';
        const baseValues = [];

        // Get total logs count
        const totalQuery = `SELECT COUNT(*) as total FROM login_logs ${whereClause}`;
        const totalRes = await query(totalQuery, baseValues);
        const totalLogs = parseInt(totalRes.rows[0].total);

        // Get successful logins (active and logged_out status)
        const successQuery = `
            SELECT COUNT(*) as count FROM login_logs
            ${whereClause}
            ${whereClause ? 'AND' : 'WHERE'} status IN ('active', 'logged_out')
        `;
        const successRes = await query(successQuery, baseValues);
        const successfulLogins = parseInt(successRes.rows[0].count);

        // Get rejected logins (failed, invalid_credentials, rate_limited)
        const rejectedQuery = `
            SELECT COUNT(*) as count FROM login_logs
            ${whereClause}
            ${whereClause ? 'AND' : 'WHERE'} status IN ('failed', 'invalid_credentials', 'rate_limited')
        `;
        const rejectedRes = await query(rejectedQuery, baseValues);
        const rejectedLogins = parseInt(rejectedRes.rows[0].count);

        // Get blocked logins
        const blockedQuery = `
            SELECT COUNT(*) as count FROM login_logs
            ${whereClause}
            ${whereClause ? 'AND' : 'WHERE'} status = 'blocked'
        `;
        const blockedRes = await query(blockedQuery, baseValues);
        const blockedLogins = parseInt(blockedRes.rows[0].count);

        return {
            status: 200,
            success: true,
            message: "Login logs statistics retrieved successfully",
            data: {
                total_logs: totalLogs,
                successful_logins: successfulLogins,
                rejected_logins: rejectedLogins,
                blocked_logins: blockedLogins,
                interval: interval
            }
        };
    } catch (error) {
        console.error('Error retrieving login logs statistics:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve login logs statistics: ${error.message}`
        };
    }
}
const getAllLogs = async ({
    selectColumns,
    fromClause,
    timeColumn = 'created_at',
    fixedClause = '',
    searchClause = '',
    searchValue = '',
    interval = '1d',
}) => {
    const intervalSql = mapIntervalToSql(interval);

    // handle "*" as no search
    const normalizedSearch = searchValue?.trim() === '*' ? '' : searchValue?.trim();
    const hasSearch = Boolean(normalizedSearch);

    let whereClause = `${timeColumn} >= NOW() - INTERVAL '${intervalSql}'`;

    if (fixedClause) {
        whereClause += ` AND (${fixedClause})`;
    }

    if (searchClause && hasSearch) {
        whereClause += ` AND (${searchClause})`;
    }

    const values = [];
    if (searchClause && hasSearch) {
        values.push(`%${normalizedSearch}%`);
    }

    const queryText = `
        SELECT ${selectColumns}
        FROM ${fromClause}
        WHERE ${whereClause}
        ORDER BY ${timeColumn} DESC
    `;

    const res = await query(queryText, values);

    return {
        status: 200,
        success: true,
        message: "Data fetched successfully!",
        length: res.rows.length,
        data: res.rows || [],
    };
};

service.getApiKeyLoginLogs = async ({ search = '', interval = '1d' }) => {
    return getAllLogs({
        selectColumns: '*',
        fromClause: 'login_logs',
        timeColumn: 'login_time',
        searchClause: 'username ILIKE $1 OR status ILIKE $1 OR private_ip ILIKE $1',
        searchValue: search,
        interval,
    });
};

service.getApiKeyAdminEventLogs = async ({ search = '', interval = '1d' }) => {
    return getAllLogs({
        selectColumns: '*',
        fromClause: 'notification_events',
        fixedClause: "event_type = 'admin_activity'",
        searchClause: 'message ILIKE $1 OR severity ILIKE $1',
        searchValue: search,
        interval,
    });
};

service.getApiKeySessionHistoryLogs = async ({ search = '', interval = '1d' }) => {
    return getAllLogs({
        selectColumns: '*',
        fromClause: 'guacamole_connection_history',
        timeColumn: 'start_date',
        searchClause: 'username ILIKE $1 OR remote_host ILIKE $1 OR identifier::text ILIKE $1',
        searchValue: search,
        interval,
    });
};

service.getApiKeyHsmEventLogs = async ({ search = '', interval = '1d' }) => {
    return getAllLogs({
        selectColumns: '*',
        fromClause: 'notification_events',
        fixedClause: "event_type = 'hsm_events'",
        searchClause: 'message ILIKE $1 OR severity ILIKE $1',
        searchValue: search,
        interval,
    });
};


service.updateLoginLog = async (sessionId, data) => {
    try {
        const { logout_time, status } = data;
        const text = `
            UPDATE login_logs 
            SET logout_time = $1, status = $2
            WHERE session_id = $3
            RETURNING *
        `;
        const values = [logout_time || new Date(), status || 'logged_out', sessionId];
        const res = await query(text, values, { isWrite: true });


        if (res.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: 'Login log not found'
            };
        }


        return {
            status: 200,
            success: true,
            message: 'Login log updated successfully',
            data: res.rows[0]
        };
    } catch (error) {
        console.error('Error updating login log:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to update login log: ${error.message}`
        };
    }
}

service.deleteLoginLog = async (id) => {
    try {
        const text = `DELETE FROM login_logs WHERE id = $1 RETURNING *`;
        const res = await query(text, [id], { isWrite: true });


        if (res.rows.length === 0) {

            return {
                status: 404,
                success: false,
                message: 'Login log not found'
            };
        }


        return {
            status: 200,
            success: true,
            message: 'Login log deleted successfully'
        };
    } catch (error) {
        console.error('Error deleting login log:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to delete login log: ${error.message}`
        };
    }
}

// AUTH MODE SWITCHING SERVICE
service.getAuthModeSwitching = async ({ page = 0, limit = 10, search = '' }) => {
    try {
        const text = `SELECT
    gcp.connection_id,
    gc.connection_name,
    CASE
        WHEN BOOL_OR(gcp.parameter_value LIKE '$' || '{GUAC_USERNAME}%')
            THEN 'domain'
        WHEN BOOL_OR(gcp.parameter_value LIKE '$' || '{tbpam_username}%')
            THEN 'vault'
        ELSE 'static'
    END AS connection_type
FROM guacamole_connection_parameter gcp
JOIN guacamole_connection gc
    ON gcp.connection_id = gc.connection_id
GROUP BY
    gcp.connection_id,
    gc.connection_name
ORDER BY
    gcp.connection_id;

`;
        const res = await query(text, []);


        const paginatedResult = paginationHelper({
            data: res.rows,
            page: page,
            limit: limit,
            search: search,
            searchable: ['connection_name', 'connection_type', 'connection_id']
        });


        return {
            status: 200,
            success: true,
            message: "Auth mode switching retrieved successfully",
            data: paginatedResult.data,
            pagination: paginatedResult.pagination
        };
    } catch (error) {
        console.error('Error retrieving auth mode switching:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to retrieve auth mode switching: ${error.message}`
        };
    }
}

service.authModeSwitching = async (data) => {
    try {
        const { auth_mode, connection_id } = data;
        console.log("auth_mode", auth_mode)
        if (!Array.isArray(connection_id)) {

            return {
                status: 400,
                success: false,
                message: 'Connection id must be an array'
            };
        }

        const ensureUsernamePasswordParams = async () => {
            const insertMissing = `
                INSERT INTO guacamole_connection_parameter (connection_id, parameter_name, parameter_value)
                SELECT c.id, p.param, ''
                FROM unnest($1::int[]) AS c(id)
                CROSS JOIN (VALUES ('username'), ('password')) AS p(param)
                WHERE NOT EXISTS (
                    SELECT 1 FROM guacamole_connection_parameter gcp
                    WHERE gcp.connection_id = c.id AND gcp.parameter_name = p.param
                )
            `;
            await query(insertMissing, [connection_id], { isWrite: true });
        };

        if (Array.isArray(connection_id) && connection_id.length > 0 && ['vault', 'domain', 'static'].includes(auth_mode)) {
            await query(
                "INSERT INTO guacamole_connection_attribute (connection_id, attribute_name, attribute_value) SELECT unnest($1::int[]), 'tbpam-auth-mode', $2 ON CONFLICT (connection_id, attribute_name) DO UPDATE SET attribute_value = EXCLUDED.attribute_value",
                [connection_id, auth_mode],
                { isWrite: true }
            ).catch(() => {});
        }

        if (auth_mode === 'vault') {
            console.log("inside this")
            await ensureUsernamePasswordParams();

            const username = '${tbpam_username}';
            const password = '${tbpam_password}';
            console.log("connection_id", connection_id)
            const text_username = `UPDATE guacamole_connection_parameter SET parameter_value = '${username}' where connection_id = ANY($1) AND parameter_name = 'username' RETURNING *`;
            const values_username = [connection_id];
            const res_username = await query(text_username, values_username, { isWrite: true });

            const text_password = `UPDATE guacamole_connection_parameter SET parameter_value = '${password}' where connection_id = ANY($1) AND parameter_name = 'password' RETURNING *`;
            const values_password = [connection_id];
            const res_password = await query(text_password, values_password, { isWrite: true });

            if (res_username.rows.length === 0 || res_password.rows.length === 0) {
                return {
                    status: 400,
                    success: false,
                    message: 'Failed to switch auth mode here'
                };
            }
            return {
                status: 200,
                success: true,
                message: 'Auth mode switched successfully'
            };
        } else if (auth_mode === 'domain') {
            await ensureUsernamePasswordParams();

            const ldap_domain = process.env.LDAP_DOMAIN;
            const username = '${GUAC_USERNAME}@' + `${ldap_domain}`;
            const password = '${GUAC_PASSWORD}';
            const text_username = `UPDATE guacamole_connection_parameter SET parameter_value = '${username}' where connection_id = ANY($1) AND parameter_name = 'username' RETURNING *`;
            const values_username = [connection_id];
            const res_username = await query(text_username, values_username, { isWrite: true });

            const text_password = `UPDATE guacamole_connection_parameter SET parameter_value = '${password}' where connection_id = ANY($1) AND parameter_name = 'password' RETURNING *`;
            const values_password = [connection_id];
            const res_password = await query(text_password, values_password, { isWrite: true });

            if (res_username.rows.length === 0 || res_password.rows.length === 0) {
                return {
                    status: 400,
                    success: false,
                    message: 'Failed to switch auth mode'
                };
            }
            return {
                status: 200,
                success: true,
                message: 'Auth mode switched successfully'
            };
        } else {
            const checkParams = `
                SELECT connection_id, parameter_name
                FROM guacamole_connection_parameter
                WHERE connection_id = ANY($1)
                AND parameter_name IN ('username', 'password')
            `;
            const res_check = await query(checkParams, [connection_id]);

            if (res_check.rows.length === 0) {
                return {
                    status: 200,
                    success: true,
                    message: 'already in static mode'
                };
            }

            const username = '';
            const password = '';
            const text_username = `UPDATE guacamole_connection_parameter SET parameter_value = '${username}' where connection_id = ANY($1) AND parameter_name = 'username' RETURNING *`;
            const values_username = [connection_id];
            const res_username = await query(text_username, values_username, { isWrite: true });



            const text_password = `UPDATE guacamole_connection_parameter SET parameter_value = '${password}' where connection_id = ANY($1) AND parameter_name = 'password' RETURNING *`;
            const values_password = [connection_id];
            const res_password = await query(text_password, values_password, { isWrite: true });



            if (res_username.rows.length === 0 || res_password.rows.length === 0) {
                return {
                    status: 400,
                    success: false,
                    message: 'Failed to switch auth mode'
                };
            }
            return {
                status: 200,
                success: true,
                message: 'Auth mode switched successfully'
            };
        }
    } catch (error) {

        return {
            status: 500,
            success: false,
            message: `Failed to switch auth mode: ${error.message}`
        };
    }
}

const parseJsonArrayField = (val) => {
    try {
        const arr = typeof val === 'string' ? JSON.parse(val) : (val || []);
        return Array.isArray(arr) ? arr : [];
    } catch (_) {
        return [];
    }
};

const jsonArrayContains = (arr, item) =>
    arr.some((v) => String(v).trim() === String(item).trim());

const normalizeJsonArrayInput = (val) => {
    if (val === undefined || val === null) return [];
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    }
    return Array.isArray(val) ? val : [];
};

const resolveDeviceIpFromMap = (deviceId, deviceIpMap) => {
    const key = String(deviceId).trim();
    if (!key) return null;
    return deviceIpMap[key] || deviceIpMap[Number(key)] || null;
};

const resolveAssetIdSegment = (deviceId) => String(deviceId).trim();

const buildConnectionSectionKey = (ip, user, deviceId) => {
    const assetId = resolveAssetIdSegment(deviceId);
    const ipTrim = String(ip).trim();
    const userTrim = user != null ? String(user).trim() : '';
    if (userTrim) {
        return `connection:${ipTrim}:${userTrim}:${assetId}`;
    }
    return `connection:${ipTrim}:${assetId}`;
};

const normalizeDeviceIdsForQuery = (deviceIds) =>
    normalizeJsonArrayInput(deviceIds)
        .map((id) => {
            if (id && typeof id === 'object') {
                const raw = id.connection_id ?? id.identifier ?? id.id ?? id.value;
                return parseInt(raw, 10);
            }
            return parseInt(id, 10);
        })
        .filter((n) => !Number.isNaN(n));

const resolveIpForPolicyDevice = (deviceId, deviceIndex, deviceIpMap, connectionIps) => {
    const fromMap = resolveDeviceIpFromMap(deviceId, deviceIpMap);
    if (fromMap) return fromMap;

    const ips = parseJsonArrayField(connectionIps);
    if (ips.length > 0) {
        const atIndex = ips[deviceIndex];
        if (atIndex != null && String(atIndex).trim()) {
            return String(atIndex).trim();
        }
        if (ips.length === 1 && ips[0] != null && String(ips[0]).trim()) {
            return String(ips[0]).trim();
        }
    }
    return null;
};

const normalizeCommandGroupNames = (val) =>
    normalizeJsonArrayInput(val)
        .map((g) => {
            if (g && typeof g === 'object') {
                return String(g.group_name || g.name || g.value || '').trim();
            }
            return String(g).trim();
        })
        .filter(Boolean);

const grantKey = (username, assetId) =>
    `${String(username).trim()}:${String(assetId).trim()}`;

const applyGrantFilter = (commands, username, assetId, grantsMap) => {
    const granted = grantsMap.get(grantKey(username, assetId));
    if (!granted || granted.size === 0) return commands;
    return commands.filter((c) => !granted.has(String(c).trim()));
};

const appendCommandsToAclSection = (aclSections, sectionName, commands, blockedMessage) => {
    if (!commands.length) return;
    if (!aclSections[sectionName]) {
        aclSections[sectionName] = { blacklist: [], blockedMessage };
    }
    aclSections[sectionName].blacklist.push(...commands);
};

service.getApprovedCommandGrants = async (excludeRequestId = null) => {
    const res = await query(
        `SELECT id, username, asset_id, command
         FROM asset_requests
         WHERE type = 'Command' AND status = 'approved'`,
        [],
        { isWrite: true },
    );
    const map = new Map();
    res.rows.forEach((row) => {
        if (excludeRequestId != null && row.id === excludeRequestId) return;
        const username = row.username && String(row.username).trim();
        const assetId = row.asset_id != null ? String(row.asset_id).trim() : '';
        const command = row.command && String(row.command).trim();
        if (!username || !assetId || !command) return;
        const key = grantKey(username, assetId);
        if (!map.has(key)) map.set(key, new Set());
        map.get(key).add(command);
    });
    return map;
};

const modifyBlacklistCsv = (blacklistCsv, command, action) => {
    const commandTrim = String(command).trim();
    const cmds = String(blacklistCsv || '')
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
    if (action === 'remove') {
        return cmds.filter((c) => c !== commandTrim).join(',');
    }
    if (!cmds.includes(commandTrim)) {
        cmds.push(commandTrim);
    }
    return cmds.join(',');
};

const blacklistContains = (blacklistCsv, command) => {
    const commandTrim = String(command).trim();
    return String(blacklistCsv || '')
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
        .includes(commandTrim);
};

service.readAclFileSections = async () => {
    let conn;
    try {
        const sshConfig = {
            host: process.env.TBPAM_CORE_HOST,
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT) || 22,
            username: process.env.TBPAM_CORE_USERNAME,
            password: process.env.TBPAM_CORE_PASSWORD,
            readyTimeout: 10000,
        };

        conn = await createSSHConnection(sshConfig);
        const aclFilePath = process.env.TBPAM_CORE_COMMAND_ACL_PATH || '/etc/guacamole/command-acl.conf';
        const readResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`cat ${aclFilePath} 2>/dev/null || echo ""`),
        );
        conn.end();

        return service.parseAclFile(readResult.stdout || '');
    } catch (error) {
        if (conn) conn.end();
        throw error;
    }
};

service.isCommandBlockedForUser = async ({
    username,
    assetId,
    command,
    excludeRequestId = null,
    forApproval = false,
}) => {
    const commandTrim = String(command).trim();
    const userTrim = String(username).trim();
    const assetTrim = String(assetId).trim();

    const dbMatches = await service.findPoliciesBlockingCommand({
        username: userTrim,
        assetId: assetTrim,
        command: commandTrim,
    });
    const approvedGrants = await service.getApprovedCommandGrants(excludeRequestId);
    const granted = approvedGrants.get(grantKey(userTrim, assetTrim));

    const fileSections = [];
    let sections = {};
    try {
        sections = await service.readAclFileSections();
    } catch (error) {
        console.warn('ACL file read failed during block check:', error.message);
    }

    const deviceIdNum = Number(assetTrim);
    const ips = Number.isFinite(deviceIdNum)
        ? await service.resolveDeviceIdsToConnectionIps([deviceIdNum])
        : [];
    const assetIdSegment = resolveAssetIdSegment(assetTrim);

    for (const ip of ips) {
        const withUserAndAsset = buildConnectionSectionKey(ip, userTrim, assetTrim);
        const withUserLegacy = `connection:${ip}:${userTrim}`;
        const withoutUser = `connection:${ip}`;
        const withoutUserAndAsset = `connection:${ip}:${assetIdSegment}`;

        if (
            sections[withUserAndAsset]
            && blacklistContains(sections[withUserAndAsset].blacklist, commandTrim)
        ) {
            fileSections.push(withUserAndAsset);
        }
        if (
            sections[withUserLegacy]
            && blacklistContains(sections[withUserLegacy].blacklist, commandTrim)
        ) {
            fileSections.push(withUserLegacy);
        }
        if (sections[withoutUserAndAsset] && blacklistContains(sections[withoutUserAndAsset].blacklist, commandTrim)) {
            fileSections.push(withoutUserAndAsset);
        }
        if (sections[withoutUser] && blacklistContains(sections[withoutUser].blacklist, commandTrim)) {
            fileSections.push(withoutUser);
        }
    }

    if (forApproval) {
        const blockedInDb = dbMatches.length > 0;
        const blockedInFile = fileSections.length > 0;
        return {
            blocked: blockedInDb || blockedInFile,
            blockedInDb,
            blockedInFile,
            dbMatches,
            fileSections,
        };
    }

    const blockedInDb = dbMatches.length > 0 && !(granted && granted.has(commandTrim));
    const isGranted = granted && granted.has(commandTrim);
    const blockedInFile = !isGranted && fileSections.length > 0;

    return {
        blocked: blockedInDb || blockedInFile,
        blockedInDb,
        blockedInFile,
        dbMatches,
        fileSections,
    };
};

service.patchCommandsFromAclFileSections = async (sectionNames, command, action) => {
    const commandTrim = String(command).trim();
    const names = Array.isArray(sectionNames) ? sectionNames : [];
    if (!commandTrim || names.length === 0) {
        return { ok: true, patched: [] };
    }

    const sections = await service.readAclFileSections();
    const patched = [];

    for (const sectionName of names) {
        if (!sections[sectionName]) continue;
        if (action === 'remove' && !blacklistContains(sections[sectionName].blacklist, commandTrim)) {
            continue;
        }
        sections[sectionName].blacklist = modifyBlacklistCsv(
            sections[sectionName].blacklist,
            commandTrim,
            action,
        );
        if (!sections[sectionName].blacklist) {
            delete sections[sectionName];
        }
        patched.push(sectionName);
    }

    if (patched.length === 0) {
        return { ok: true, patched: [] };
    }

    const newContent = service.generateAclFileContent({ ...sections });
    await service.writeAclFileContent(newContent);

    return { ok: true, patched };
};

service.approveCommandUnblock = async ({ username, assetId, command, requestId = null }) => {
    const commandTrim = String(command).trim();
    const userTrim = String(username).trim();
    const assetTrim = String(assetId).trim();

    const check = await service.isCommandBlockedForUser({
        username: userTrim,
        assetId: assetTrim,
        command: commandTrim,
        excludeRequestId: requestId,
        forApproval: true,
    });

    if (!check.blocked) {
        return {
            ok: false,
            status: 400,
            message: 'This command is not blocked for this user on this asset',
        };
    }

    await service.supersedePriorApprovedCommandRequests({
        username: userTrim,
        assetId: assetTrim,
        command: commandTrim,
        exceptRequestId: requestId,
    });

    return {
        ok: true,
        audit: {
            grantBased: true,
            command: commandTrim,
            username: userTrim,
            assetId: assetTrim,
        },
    };
};

/** Reset approved grants when commands are re-added to a command group (command groups stay authoritative). */
service.invalidateApprovedGrantsForGroupCommands = async (groupName, addedCommands) => {
    const groupKey = String(groupName).trim();
    const commands = (addedCommands || [])
        .map((c) => String(c).trim())
        .filter(Boolean);
    if (!groupKey || commands.length === 0) {
        return { invalidated: 0 };
    }

    const policiesRes = await query(
        `SELECT users, devices, command_groups
         FROM acl_policy
         WHERE protocol = 'SSH' AND status = true`,
        [],
        { isWrite: true },
    );

    let invalidated = 0;
    for (const policy of policiesRes.rows) {
        const policyGroups = normalizeCommandGroupNames(policy.command_groups);
        if (!policyGroups.includes(groupKey)) continue;

        const users = parseJsonArrayField(policy.users);
        const devices = parseJsonArrayField(policy.devices);

        for (const user of users) {
            const userTrim = user != null ? String(user).trim() : '';
            if (!userTrim) continue;
            for (const device of devices) {
                const assetTrim = device != null ? String(device).trim() : '';
                if (!assetTrim) continue;
                for (const cmd of commands) {
                    const res = await query(
                        `UPDATE asset_requests
                         SET status = 'pending',
                             unblock_audit = NULL,
                             updated_at = NOW()
                         WHERE type = 'Command'
                           AND status = 'approved'
                           AND username = $1
                           AND asset_id = $2
                           AND command = $3
                         RETURNING id`,
                        [userTrim, assetTrim, cmd],
                        { isWrite: true },
                    );
                    invalidated += res.rows.length;
                    await service.consolidateCommandRequestsForTriple({
                        username: userTrim,
                        assetId: assetTrim,
                        command: cmd,
                    });
                }
            }
        }
    }

    return { invalidated };
};

const resolveCommandsForGroupNames = async (groupNames) => {
    const names = normalizeCommandGroupNames(groupNames);
    if (!names.length) {
        return [];
    }
    const res = await query(
        `SELECT command_list
         FROM command_groups
         WHERE status = true AND group_name = ANY($1::text[])`,
        [names],
        { isWrite: true },
    );
    const commands = new Set();
    res.rows.forEach((row) => {
        parseJsonArrayField(row.command_list).forEach((cmd) => {
            if (cmd && String(cmd).trim()) {
                commands.add(String(cmd).trim());
            }
        });
    });
    return Array.from(commands);
};

const normalizePolicyUsers = (users) =>
    normalizeJsonArrayInput(users)
        .map((u) => String(u).trim())
        .filter(Boolean);

const normalizePolicyDevices = (devices) =>
    normalizeDeviceIdsForQuery(devices).map((id) => String(id));

/**
 * When an ACL policy is saved, command-request approvals for that policy scope
 * are cleared so the policy blacklist is written back to command-acl.conf.
 */
service.invalidateApprovedGrantsForPolicyScope = async (policy) => {
    if (!policy) {
        return { invalidated: 0 };
    }

    const usersArr = normalizePolicyUsers(policy.users);
    const deviceList = normalizePolicyDevices(policy.devices);
    const commands = await resolveCommandsForGroupNames(policy.command_groups);

    if (!usersArr.length || !deviceList.length || !commands.length) {
        return { invalidated: 0 };
    }

    let invalidated = 0;
    for (const user of usersArr) {
        for (const deviceId of deviceList) {
            for (const cmd of commands) {
                const res = await query(
                    `UPDATE asset_requests
                     SET status = 'pending',
                         unblock_audit = NULL,
                         updated_at = NOW()
                     WHERE type = 'Command'
                       AND status = 'approved'
                       AND username = $1
                       AND asset_id = $2
                       AND command = $3
                     RETURNING id`,
                    [user, deviceId, cmd],
                    { isWrite: true },
                );
                invalidated += res.rows.length;
                await service.consolidateCommandRequestsForTriple({
                    username: user,
                    assetId: deviceId,
                    command: cmd,
                });
            }
        }
    }

    if (invalidated > 0) {
        console.log(
            `Invalidated ${invalidated} approved command grant(s) — ACL policy save re-applies blocks`,
        );
    }

    return { invalidated };
};

/** Keep one command request per user+asset+command; reject duplicate rows. */
service.consolidateCommandRequestsForTriple = async ({
    username,
    assetId,
    command,
    keepRequestId = null,
}) => {
    const userTrim = String(username).trim();
    const assetTrim = String(assetId).trim();
    const commandTrim = String(command).trim();

    let keepId = keepRequestId;
    if (keepId == null) {
        const keepRes = await query(
            `SELECT id FROM asset_requests
             WHERE type = 'Command'
               AND username = $1
               AND asset_id = $2
               AND command = $3
             ORDER BY
               CASE status
                 WHEN 'approved' THEN 0
                 WHEN 'pending' THEN 1
                 WHEN 'hold' THEN 2
                 ELSE 3
               END,
               id ASC
             LIMIT 1`,
            [userTrim, assetTrim, commandTrim],
            { isWrite: true },
        );
        keepId = keepRes.rows[0]?.id ?? null;
    }
    if (keepId == null) {
        return { superseded: 0 };
    }

    const res = await query(
        `UPDATE asset_requests
         SET status = 'rejected',
             unblock_audit = NULL,
             updated_at = NOW()
         WHERE type = 'Command'
           AND username = $1
           AND asset_id = $2
           AND command = $3
           AND id <> $4
           AND status IN ('pending', 'hold', 'approved')
         RETURNING id`,
        [userTrim, assetTrim, commandTrim, keepId],
        { isWrite: true },
    );

    return { superseded: res.rows.length };
};

/** Reject duplicate requests when the same user+asset+command is approved again. */
service.supersedePriorApprovedCommandRequests = async ({
    username,
    assetId,
    command,
    exceptRequestId = null,
}) => service.consolidateCommandRequestsForTriple({
    username,
    assetId,
    command,
    keepRequestId: exceptRequestId,
});

service.syncAclAfterCommandRequestChange = async () => {
    await service.updateAclConfigFile();
};

service.findPoliciesBlockingCommand = async ({ username, assetId, command }) => {
    const commandTrim = String(command).trim();
    const userTrim = String(username).trim();
    const assetTrim = String(assetId).trim();

    const policiesRes = await query(`
        SELECT id, policy_name, users, devices, command_groups
        FROM acl_policy
        WHERE protocol = 'SSH' AND status = true
    `);
    const groupsRes = await query(`
        SELECT id, group_name, command_list
        FROM command_groups
        WHERE status = true
    `);

    const groupsMap = {};
    groupsRes.rows.forEach((row) => {
        const cmdList = parseJsonArrayField(row.command_list);
        groupsMap[row.group_name] = {
            id: row.id,
            groupName: row.group_name,
            commandList: cmdList,
        };
    });

    const matches = [];
    const seenGroupIds = new Set();

    for (const policy of policiesRes.rows) {
        const users = parseJsonArrayField(policy.users);
        const devices = parseJsonArrayField(policy.devices);
        const commandGroups = parseJsonArrayField(policy.command_groups);

        if (!jsonArrayContains(users, userTrim)) continue;
        if (!jsonArrayContains(devices, assetTrim)) continue;

        for (const groupName of commandGroups) {
            const group = groupsMap[groupName];
            if (!group) continue;
            const hasCommand = group.commandList.some(
                (c) => c && String(c).trim() === commandTrim,
            );
            if (!hasCommand || seenGroupIds.has(group.id)) continue;

            seenGroupIds.add(group.id);
            matches.push({
                policyId: policy.id,
                policyName: policy.policy_name,
                groupId: group.id,
                groupName: group.groupName,
                commandList: [...group.commandList],
            });
        }
    }

    return matches;
};

service.unblockCommandForApproval = async ({ username, assetId, command }) => {
    const commandTrim = String(command).trim();
    const userTrim = String(username).trim();
    const matches = await service.findPoliciesBlockingCommand({
        username: userTrim,
        assetId,
        command: commandTrim,
    });

    const policiesModified = [];
    const seenPolicyIds = new Set();

    for (const match of matches) {
        if (seenPolicyIds.has(match.policyId)) continue;
        seenPolicyIds.add(match.policyId);

        const policyRes = await query(
            `SELECT users FROM acl_policy WHERE id = $1`,
            [match.policyId],
        );
        if (!policyRes.rows.length) continue;

        const row = policyRes.rows[0];
        const previousUsers = parseJsonArrayField(row.users);
        const updatedUsers = previousUsers.filter(
            (u) => String(u).trim() !== userTrim,
        );

        await query(
            `UPDATE acl_policy
             SET users = $1, updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [JSON.stringify(updatedUsers), match.policyId],
            { isWrite: true },
        );

        policiesModified.push({
            policyId: match.policyId,
            policyName: match.policyName,
            username: userTrim,
            previousUsers,
        });
    }

    if (policiesModified.length > 0) {
        await service.updateAclConfigFile();
    }

    return {
        ok: true,
        policiesModified,
        groupsModified: [],
        message: policiesModified.length > 0
            ? `User removed from ${policiesModified.length} ACL policy(ies)`
            : 'No matching ACL policy blocks found; ACL file unchanged',
    };
};

service.rollbackCommandUnblock = async (unblockAudit) => {
    const policiesModified = unblockAudit?.policiesModified;
    if (Array.isArray(policiesModified) && policiesModified.length > 0) {
        for (const entry of policiesModified) {
            const { policyId, username, previousUsers } = entry;
            if (!policyId) continue;

            if (Array.isArray(previousUsers)) {
                await query(
                    `UPDATE acl_policy
                     SET users = $1, updated_at = CURRENT_TIMESTAMP
                     WHERE id = $2`,
                    [JSON.stringify(previousUsers), policyId],
                    { isWrite: true },
                );
                continue;
            }

            const userTrim = String(username).trim();
            const policyRes = await query(
                `SELECT users FROM acl_policy WHERE id = $1`,
                [policyId],
            );
            if (!policyRes.rows.length) continue;

            const users = parseJsonArrayField(policyRes.rows[0].users);
            if (!users.some((u) => String(u).trim() === userTrim)) {
                users.push(userTrim);
            }

            await query(
                `UPDATE acl_policy
                 SET users = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [JSON.stringify(users), policyId],
                { isWrite: true },
            );
        }

        await service.updateAclConfigFile();
        return { ok: true, message: 'ACL policy unblock rolled back' };
    }

    const groupsModified = unblockAudit?.groupsModified;
    if (!Array.isArray(groupsModified) || groupsModified.length === 0) {
        return { ok: true, message: 'No unblock changes to roll back' };
    }

    for (const entry of groupsModified) {
        const { groupId, command } = entry;
        if (!groupId || !command) continue;

        const groupRes = await query(
            `SELECT command_list FROM command_groups WHERE id = $1`,
            [groupId],
        );
        if (!groupRes.rows.length) continue;

        const commandTrim = String(command).trim();
        const currentList = parseJsonArrayField(groupRes.rows[0].command_list)
            .map((c) => (c ? String(c).trim() : ''))
            .filter(Boolean);

        if (!currentList.includes(commandTrim)) {
            currentList.push(commandTrim);
        }

        await query(
            `UPDATE command_groups
             SET command_list = $1, updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [JSON.stringify(currentList), groupId],
            { isWrite: true },
        );
    }

    await service.updateAclConfigFile();
    return { ok: true, message: 'Command unblock rolled back' };
};

service.writeAclFileContent = async (newContent) => {
    let conn;
    try {
        const sshConfig = {
            host: process.env.TBPAM_CORE_HOST,
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT) || 22,
            username: process.env.TBPAM_CORE_USERNAME,
            password: process.env.TBPAM_CORE_PASSWORD,
            readyTimeout: 10000,
        };

        conn = await createSSHConnection(sshConfig);
        const aclFilePath = process.env.TBPAM_CORE_COMMAND_ACL_PATH || '/etc/guacamole/command-acl.conf';
        const tempFile = `${aclFilePath}.tmp`;
        const base64Content = Buffer.from(newContent, 'utf8').toString('base64');

        const writeResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`echo '${base64Content}' | base64 -d > ${tempFile}`),
        );
        if (writeResult.code !== 0) {
            throw new Error(
                `ACL file write failed: ${writeResult.stderr || writeResult.stdout || 'non-zero exit'}`,
            );
        }
        const mvResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`mv ${tempFile} ${aclFilePath}`),
        );
        if (mvResult.code !== 0) {
            throw new Error(
                `ACL file mv failed: ${mvResult.stderr || mvResult.stdout || 'non-zero exit'}`,
            );
        }

        conn.end();
        return { ok: true };
    } catch (error) {
        if (conn) conn.end();
        throw error;
    }
};

// Resolve connection_id → hostname map (Guacamole connection_parameter.hostname)
service.resolveDeviceIdIpMap = async (deviceIds) => {
    const ids = normalizeDeviceIdsForQuery(deviceIds);
    if (ids.length === 0) {
        return {};
    }
    const text = `
        SELECT connection_id, parameter_value as hostname
        FROM guacamole_connection_parameter
        WHERE parameter_name = 'hostname' AND connection_id = ANY($1::int[])
    `;
    const res = await query(text, [ids], { isWrite: true });
    const map = {};
    res.rows.forEach((row) => {
        if (row.connection_id != null && row.hostname) {
            map[String(row.connection_id)] = String(row.hostname).trim();
        }
    });
    return map;
};

/** Hostnames in the same order as deviceIds (null when hostname missing). */
service.resolveOrderedConnectionIps = async (deviceIds) => {
    const ids = normalizeDeviceIdsForQuery(deviceIds);
    if (ids.length === 0) {
        return [];
    }
    const map = await service.resolveDeviceIdIpMap(ids);
    return ids.map((id) => map[String(id)] || null);
};

// Resolve Guacamole connection IDs (device IDs) to hostname/IP from DB
service.resolveDeviceIdsToConnectionIps = async (deviceIds) => {
    const ordered = await service.resolveOrderedConnectionIps(deviceIds);
    return ordered.filter(Boolean);
};

// Build ACL config from DB: connection:{ip}:{user}:{connection_id} sections only (no asset: sections).
// Source of truth: users + devices (and resolved IPs). Remove a user or device and that entry is gone from the file.
service.getAclConfigFromDb = async () => {
    const policiesQuery = `
        SELECT id, policy_name, default_action, custom_deny_message, blocked_message, devices, users, command_groups, connection_ips
        FROM acl_policy
        WHERE protocol = 'SSH' AND status = true
        ORDER BY priority ASC
    `;
    const policiesRes = await query(policiesQuery, [], { isWrite: true });
    const policies = policiesRes.rows;

    if (policies.length === 0) {
        return { newSections: {}, managedKeys: new Set() };
    }

    // Resolve device IDs to IPs for policies that don't have connection_ips set (or need refresh)
    const allDeviceIds = new Set();
    policies.forEach((policy) => {
        parseJsonArrayField(policy.devices).forEach((id) => allDeviceIds.add(String(id)));
    });
    let deviceIpMap = {};
    if (allDeviceIds.size > 0) {
        const deviceIpQuery = `
            SELECT connection_id, parameter_value as hostname
            FROM guacamole_connection_parameter
            WHERE parameter_name = 'hostname'
        `;
        const deviceIpRes = await query(deviceIpQuery, [], { isWrite: true });
        deviceIpRes.rows.forEach((row) => {
            if (row.connection_id != null && row.hostname) {
                deviceIpMap[String(row.connection_id)] = row.hostname;
            }
        });
    }

    const commandGroupsQuery = `
        SELECT group_name, command_list
        FROM command_groups
        WHERE status = true
    `;
    const commandGroupsRes = await query(commandGroupsQuery, [], { isWrite: true });
    const commandGroupsMap = {};
    commandGroupsRes.rows.forEach((row) => {
        const groupKey = String(row.group_name).trim();
        commandGroupsMap[groupKey] = parseJsonArrayField(row.command_list);
    });

    const approvedGrants = await service.getApprovedCommandGrants();
    const aclSections = {};
    const globalBlacklists = [];
    // All (IP or IP:user) keys targeted by any active policy — used to remove sections from file when last command group is deleted
    const allManagedKeys = new Set();

    for (const policy of policies) {
        const devices = parseJsonArrayField(policy.devices);
        const connectionIps = parseJsonArrayField(policy.connection_ips);
        const users = parseJsonArrayField(policy.users);
        const commandGroups = normalizeCommandGroupNames(policy.command_groups);

        const commands = new Set();
        for (const groupName of commandGroups) {
            const cmdList = commandGroupsMap[groupName];
            if (!cmdList) {
                console.warn(
                    `ACL policy "${policy.policy_name}": command group "${groupName}" not found or inactive`,
                );
                continue;
            }
            cmdList.forEach((cmd) => {
                if (cmd && String(cmd).trim()) commands.add(String(cmd).trim());
            });
        }
        const blacklist = Array.from(commands).join(',');
        const blockedMessage = policy.blocked_message || policy.custom_deny_message || '\\r\\n*** Command blocked ***\\r\\n';

        if (!blacklist) continue;

        const rawCmdArray = Array.from(commands);

        if (devices.length === 0) {
            globalBlacklists.push({ blacklist, blockedMessage });
            continue;
        }

        devices.forEach((deviceId, deviceIndex) => {
            const ip = resolveIpForPolicyDevice(
                deviceId,
                deviceIndex,
                deviceIpMap,
                connectionIps,
            );
            const assetIdSegment = resolveAssetIdSegment(deviceId);

            if (!ip) {
                console.warn(
                    `ACL policy "${policy.policy_name}": no hostname for device ${deviceId} — `
                    + 'add hostname in Guacamole connection settings',
                );
            }

            if (users.length > 0) {
                users.forEach((user) => {
                    const u = user != null ? String(user).trim() : '';
                    if (!u) return;
                    const effective = applyGrantFilter(rawCmdArray, u, deviceId, approvedGrants);
                    if (ip) {
                        if (effective.length === 0 && rawCmdArray.length > 0) {
                            console.warn(
                                `ACL policy "${policy.policy_name}": all commands still granted for `
                                + `${u} on device ${deviceId} — no connection section written`,
                            );
                        }
                        const sectionKey = buildConnectionSectionKey(ip, u, deviceId);
                        appendCommandsToAclSection(aclSections, sectionKey, effective, blockedMessage);
                        allManagedKeys.add(`${ip}:${u}:${assetIdSegment}`);
                    }
                });
            } else {
                const effective = applyGrantFilter(rawCmdArray, '', deviceId, approvedGrants);
                if (ip) {
                    const sectionKey = buildConnectionSectionKey(ip, '', deviceId);
                    appendCommandsToAclSection(aclSections, sectionKey, effective, blockedMessage);
                    allManagedKeys.add(`${ip}:${assetIdSegment}`);
                }
            }
        });
    }

    const newSections = {};
    // Only write sections that have at least one command; managedKeys = all policy-targeted keys (so we remove section from file when last group deleted)
    if (globalBlacklists.length > 0) {
        const allGlobalCommands = new Set();
        globalBlacklists.forEach(g => {
            g.blacklist.split(',').forEach(cmd => { if (cmd && cmd.trim()) allGlobalCommands.add(cmd.trim()); });
        });
        newSections['global'] = {
            blacklist: Array.from(allGlobalCommands).join(','),
            blockedMessage: globalBlacklists[0].blockedMessage
        };
    }
    for (const [sectionName, sectionData] of Object.entries(aclSections)) {
        const uniqueCommands = Array.from(new Set(sectionData.blacklist)).filter(cmd => cmd);
        if (uniqueCommands.length > 0) {
            newSections[sectionName] = {
                blacklist: uniqueCommands.join(','),
                blockedMessage: sectionData.blockedMessage
            };
        }
    }
    return { newSections, managedKeys: allManagedKeys };
};

// ACL Configuration File Management: file is always synced from DB (DB is source of truth)
service.updateAclConfigFile = async () => {
    let conn;
    try {
        const { newSections } = await service.getAclConfigFromDb();

        const sshConfig = {
            host: process.env.TBPAM_CORE_HOST,
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT) || 22,
            username: process.env.TBPAM_CORE_USERNAME,
            password: process.env.TBPAM_CORE_PASSWORD,
            readyTimeout: 10000
        };

        conn = await createSSHConnection(sshConfig);

        const aclFilePath = process.env.TBPAM_CORE_COMMAND_ACL_PATH || '/etc/guacamole/command-acl.conf';
        let newContent;

        if (Object.keys(newSections).length === 0) {
            // No active: write minimal file so the last entry is removed from disk (DB is source of truth)
            console.log('No active SSH policies found. Writing minimal ACL file to sync file with DB.');
            newContent = service.generateAclFileContent({});
        } else {
            // Read existing ACL file and preserve unmanaged sections (file syncs from DB)
            const readResult = await executeSSHCommand(
                conn,
                wrapTbpamCoreCommand(`cat ${aclFilePath} 2>/dev/null || echo ""`),
            );
            const existingContent = readResult.stdout;
            const existingSections = service.parseAclFile(existingContent);
            // console.log('Existing sections:', Object.keys(existingSections));

            // Connection sections come from DB (newSections). Legacy asset: sections are dropped on sync.
            const sectionsToWrite = { ...newSections };
            for (const [sectionName, sectionData] of Object.entries(existingSections)) {
                if (sectionName.startsWith('connection:') || sectionName.startsWith('asset:')) {
                    continue;
                }
                if (!(sectionName in sectionsToWrite)) {
                    sectionsToWrite[sectionName] = sectionData;
                    // console.log(`Preserving existing non-managed section [${sectionName}]`);
                }
            }
            newContent = service.generateAclFileContent(sectionsToWrite);
        }

        console.log('Generated ACL content:', newContent);

        // Write via base64 to avoid heredoc/special-char issues (e.g. EOFACL in content, backticks)
        const tempFile = `${aclFilePath}.tmp`;
        const base64Content = Buffer.from(newContent, 'utf8').toString('base64');

        const writeResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`echo '${base64Content}' | base64 -d > ${tempFile}`),
        );
        if (writeResult.code !== 0) {
            throw new Error(`ACL file write failed: ${writeResult.stderr || writeResult.stdout || 'non-zero exit'}`);
        }
        if (writeResult.stderr && writeResult.stderr.trim()) {
            console.warn('ACL file write stderr:', writeResult.stderr);
        }
        const mvResult = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`mv ${tempFile} ${aclFilePath}`),
        );
        if (mvResult.code !== 0) {
            throw new Error(`ACL file mv failed: ${mvResult.stderr || mvResult.stdout || 'non-zero exit'}`);
        }

        conn.end();

        console.log('------ACL CONFIGURATION FILE UPDATED SUCCESSFULLY-----------');
        return { status: 200, message: 'ACL file updated successfully' };

    } catch (error) {
        if (conn) conn.end();
        console.error('Error updating ACL config file:', error.message);
        throw error;
    }
};

service.parseAclFile = (content) => {
    const sections = {};
    const lines = content.split('\n');
    let currentSection = null;

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const sectionMatch = trimmed.match(/^\[(.+)\]$/);
        if (sectionMatch) {
            currentSection = sectionMatch[1];
            sections[currentSection] = { blacklist: '', blockedMessage: '' };
        } else if (currentSection) {
            if (trimmed.startsWith('blacklist=')) {
                sections[currentSection].blacklist = trimmed.substring(10);
            } else if (trimmed.startsWith('blocked_message=')) {
                sections[currentSection].blockedMessage = trimmed.substring(16);
            }
        }
    }

    return sections;
};

service.generateAclFileContent = (sections) => {
    let content = '# Guacamole Command ACL Configuration\n';
    content += '# Auto-generated by TB-PAM Backend\n\n';

    // Write global section first if exists
    if (sections['global']) {
        content += '[global]\n';
        if (sections['global'].blacklist) {
            content += `blacklist=${sections['global'].blacklist}\n`;
        }
        if (sections['global'].blockedMessage) {
            content += `blocked_message=${sections['global'].blockedMessage}\n`;
        }
        content += '\n';
        delete sections['global'];
    }

    // Write connection-specific sections
    for (const [sectionName, sectionData] of Object.entries(sections)) {
        content += `[${sectionName}]\n`;
        if (sectionData.blacklist) {
            content += `blacklist=${sectionData.blacklist}\n`;
        }
        if (sectionData.blockedMessage) {
            content += `blocked_message=${sectionData.blockedMessage}\n`;
        }
        content += '\n';
    }

    return content;
};

// IP Reputation Services
// ─── IP Geolocation Helpers ───────────────────────────────────────────────────

const PRIVATE_IP_PATTERNS = [
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/,
    /^192\.168\.\d{1,3}\.\d{1,3}$/,
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
    /^169\.254\.\d{1,3}\.\d{1,3}$/,
    /^(::1|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:)/i,
    /^0\.0\.0\.0$/,
];

const isPrivateIp = (ip) => {
    if (!ip || typeof ip !== 'string') return true;
    return PRIVATE_IP_PATTERNS.some((pattern) => pattern.test(ip.trim()));
};

const resolveIpLocation = (ip) => {
    if (!ip) return null;

    if (isPrivateIp(ip)) {
        return { type: 'private', ip, city: null, region: null, country: null, latitude: null, longitude: null };
    }

    try {
        const geo = geoip.lookup(ip.trim());
        if (!geo) return { type: 'public', ip, city: null, region: null, country: null, latitude: null, longitude: null };

        return {
            type: 'public',
            ip,
            city: geo.city || null,
            region: geo.region || null,
            country: geo.country || null,
            latitude: geo.ll ? geo.ll[0] : null,
            longitude: geo.ll ? geo.ll[1] : null,
        };
    } catch (err) {
        console.error('GeoIP lookup failed for IP:', ip, err.message);
        return { type: 'public', ip, city: null, region: null, country: null, latitude: null, longitude: null };
    }
};

// ─────────────────────────────────────────────────────────────────────────────

service.getIpReputations = async ({ page = 0, limit = 10, search = '', reputation, source }) => {
    try {
        const offset = page * limit;
        let text = `SELECT * FROM ip_reputation`;
        const values = [];
        const conditions = [];

        // Add search condition (cast ip::text since inet type doesn't support ILIKE)
        if (search) {
            conditions.push(`(ip::text ILIKE $${values.length + 1} OR source ILIKE $${values.length + 1})`);
            values.push(`%${search}%`);
        }

        // Add reputation filter
        if (reputation) {
            conditions.push(`reputation = $${values.length + 1}`);
            values.push(reputation);
        }

        // Add source filter
        if (source) {
            conditions.push(`source = $${values.length + 1}`);
            values.push(source);
        }

        // Combine conditions with WHERE
        if (conditions.length > 0) {
            text += ` WHERE ${conditions.join(' AND ')}`;
        }

        text += ` ORDER BY created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
        values.push(limit, offset);

        const res = await query(text, values);

        // Get total count for pagination with same conditions
        let countText = `SELECT COUNT(*) FROM ip_reputation`;
        let countValues = [];
        const countConditions = [];

        if (search) {
            countConditions.push(`(ip::text ILIKE $${countValues.length + 1} OR source ILIKE $${countValues.length + 1})`);
            countValues.push(`%${search}%`);
        }

        if (reputation) {
            countConditions.push(`reputation = $${countValues.length + 1}`);
            countValues.push(reputation);
        }

        if (source) {
            countConditions.push(`source = $${countValues.length + 1}`);
            countValues.push(source);
        }

        if (countConditions.length > 0) {
            countText += ` WHERE ${countConditions.join(' AND ')}`;
        }

        const countRes = await query(countText, countValues);
        const totalRecords = parseInt(countRes.rows[0].count);
        const totalPages = Math.ceil(totalRecords / limit);
        const currentPage = parseInt(page);

        return {
            status: 200,
            success: true,
            message: "IP reputations fetched successfully",
            data: res.rows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit: parseInt(limit),
                hasNextPage: currentPage + 1 < totalPages,
                hasPreviousPage: currentPage > 0
            }
        };
    } catch (error) {
        console.error("Error fetching IP reputations:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch IP reputations: ${error.message}`
        };
    }
}

service.getIpReputation = async (id) => {
    try {
        const text = `SELECT * FROM ip_reputation WHERE id = $1`;
        const values = [id];
        const res = await query(text, values);

        if (res.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "IP reputation not found"
            };
        }

        return {
            status: 200,
            success: true,
            message: "IP reputation fetched successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error fetching IP reputation:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch IP reputation: ${error.message}`
        };
    }
}

service.createIpReputation = async (data) => {
    try {
        const { ip, reputation, score, source, last_seen, location } = data;

        if (!ip || !reputation || score === undefined || !source) {
            return {
                status: 400,
                success: false,
                message: "IP, reputation, score, and source are required"
            };
        }

        const validReputations = ['clean', 'suspicious', 'malicious'];
        if (!validReputations.includes(reputation)) {
            return {
                status: 400,
                success: false,
                message: "Reputation must be one of: clean, suspicious, malicious"
            };
        }

        if (score < 0 || score > 100) {
            return {
                status: 400,
                success: false,
                message: "Score must be between 0 and 100"
            };
        }

        const checkText = `SELECT id FROM ip_reputation WHERE ip = $1`;
        const checkRes = await query(checkText, [ip]);

        if (checkRes.rows.length > 0) {
            return {
                status: 409,
                success: false,
                message: "IP reputation already exists for this IP address"
            };
        }

        // Use provided location; otherwise auto-resolve from IP
        const resolvedLocation = location !== undefined ? location : resolveIpLocation(ip);

        const text = `INSERT INTO ip_reputation 
            (ip, reputation, score, source, location, last_seen) 
            VALUES ($1, $2, $3, $4, $5, $6) 
            RETURNING *`;

        const values = [
            ip,
            reputation,
            score,
            source,
            resolvedLocation ? JSON.stringify(resolvedLocation) : null,
            last_seen || new Date()
        ];

        const res = await query(text, values, { isWrite: true });

        return {
            status: 201,
            success: true,
            message: "IP reputation created successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error creating IP reputation:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to create IP reputation: ${error.message}`
        };
    }
}

service.updateIpReputation = async (id, data) => {
    try {
        const checkText = `SELECT id, ip FROM ip_reputation WHERE id = $1`;
        const checkRes = await query(checkText, [id]);

        if (checkRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "IP reputation not found"
            };
        }

        const existingIp = checkRes.rows[0].ip;
        const { ip, reputation, score, source, last_seen, location } = data;

        if (reputation) {
            const validReputations = ['clean', 'suspicious', 'malicious'];
            if (!validReputations.includes(reputation)) {
                return {
                    status: 400,
                    success: false,
                    message: "Reputation must be one of: clean, suspicious, malicious"
                };
            }
        }

        if (score !== undefined && (score < 0 || score > 100)) {
            return {
                status: 400,
                success: false,
                message: "Score must be between 0 and 100"
            };
        }

        if (ip) {
            const ipCheckText = `SELECT id FROM ip_reputation WHERE ip = $1 AND id != $2`;
            const ipCheckRes = await query(ipCheckText, [ip, id]);

            if (ipCheckRes.rows.length > 0) {
                return {
                    status: 409,
                    success: false,
                    message: "IP reputation already exists for this IP address"
                };
            }
        }

        // Resolve location: use payload value if present, auto-resolve if IP changed, else skip
        let resolvedLocation;
        if (location !== undefined) {
            resolvedLocation = location;
        } else if (ip !== undefined && ip !== existingIp) {
            resolvedLocation = resolveIpLocation(ip);
        }

        const updates = [];
        const values = [];
        let paramIndex = 1;

        if (ip !== undefined) {
            updates.push(`ip = $${paramIndex++}`);
            values.push(ip);
        }
        if (reputation !== undefined) {
            updates.push(`reputation = $${paramIndex++}`);
            values.push(reputation);
        }
        if (score !== undefined) {
            updates.push(`score = $${paramIndex++}`);
            values.push(score);
        }
        if (source !== undefined) {
            updates.push(`source = $${paramIndex++}`);
            values.push(source);
        }
        if (last_seen !== undefined) {
            updates.push(`last_seen = $${paramIndex++}`);
            values.push(last_seen);
        }
        if (resolvedLocation !== undefined) {
            updates.push(`location = $${paramIndex++}`);
            values.push(resolvedLocation ? JSON.stringify(resolvedLocation) : null);
        }

        updates.push(`updated_at = CURRENT_TIMESTAMP`);

        if (updates.length === 1) {
            return {
                status: 400,
                success: false,
                message: "No fields to update"
            };
        }

        values.push(id);
        const text = `UPDATE ip_reputation SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;

        const res = await query(text, values, { isWrite: true });

        return {
            status: 200,
            success: true,
            message: "IP reputation updated successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error updating IP reputation:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to update IP reputation: ${error.message}`
        };
    }
}

service.deleteIpReputation = async (id) => {
    try {
        // Check if IP reputation exists
        const checkText = `SELECT id FROM ip_reputation WHERE id = $1`;
        const checkRes = await query(checkText, [id]);

        if (checkRes.rows.length === 0) {
            return {
                status: 404,
                success: false,
                message: "IP reputation not found"
            };
        }

        const text = `DELETE FROM ip_reputation WHERE id = $1 RETURNING *`;
        const values = [id];
        const res = await query(text, values, { isWrite: true });

        return {
            status: 200,
            success: true,
            message: "IP reputation deleted successfully",
            data: res.rows[0]
        };
    } catch (error) {
        console.error("Error deleting IP reputation:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to delete IP reputation: ${error.message}`
        };
    }
}

service.verifyJiraTicket = async (issueKey) => {
    try {
        const url = `${JIRA_BASE_URL}${JIRA_API.GET_ISSUE(issueKey)}`;
        const username = process.env.JIRA_USERNAME || JIRA_USERNAME;
        const password = process.env.JIRA_AUTH_TOKEN || JIRA_AUTH_TOKEN;
        const basicAuth = Buffer.from(`${username}:${password}`).toString('base64');

        const response = await axios.get(url, {
            headers: {
                'Accept': 'application/json',
                'Authorization': `Basic ${basicAuth}`,
            },
        });

        const issue = response.data;
        console.log('Jira issue:', issue);
        return {
            status: 200,
            success: true,
            data: {
                id: issue.id,
                key: issue.key,
                summary: issue.fields?.summary,
                status: issue.fields?.status?.name,
                assignee: issue.fields?.assignee?.displayName || null,
                reporter: issue.fields?.reporter?.displayName || null,
                priority: issue.fields?.priority?.name || null,
                issuetype: issue.fields?.issuetype?.name || null,
                created: issue.fields?.created,
                updated: issue.fields?.updated,
                due_date: issue.fields?.duedate || null,
            },
        };
    } catch (error) {
        const statusCode = error?.response?.status || 500;
        const message =
            statusCode === 404
                ? `Jira ticket '${issueKey}' not found`
                : statusCode === 401
                    ? 'Jira authentication failed. Check JIRA_AUTH_TOKEN.'
                    : error?.response?.data?.errorMessages?.[0] || error.message;

        console.error(`Error verifying Jira ticket '${issueKey}':`, message);
        return {
            status: statusCode,
            success: false,
            message,
        };
    }
}

service.getThreatLogs = async ({ page = 0, limit = 10, search = '', interval = '1d' }) => {
    try {
        const allowedIntervals = ['1d', '7d', '30d'];
        const intervalFilter = allowedIntervals.includes(interval) ? interval : '1d';

        const offset = page * limit;
        const values = [];
        const conditions = [
            "status IN ('blocked', 'active')",
            `login_time >= NOW() - INTERVAL '${intervalFilter}'`
        ];

        if (search) {
            conditions.push(`(username ILIKE $${values.length + 1} OR status ILIKE $${values.length + 1} OR private_ip ILIKE $${values.length + 1})`);
            values.push(`%${search}%`);
        }

        const text = `SELECT username, login_time, status, private_ip FROM login_logs WHERE ${conditions.join(' AND ')} ORDER BY login_time DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
        values.push(limit, offset);

        const res = await query(text, values);

        const countConditions = [
            "status IN ('blocked', 'active')",
            `login_time >= NOW() - INTERVAL '${intervalFilter}'`,
        ];
        const countValues = [];
        if (search) {
            countConditions.push(`(username ILIKE $${countValues.length + 1} OR status ILIKE $${countValues.length + 1} OR private_ip ILIKE $${countValues.length + 1})`);
            countValues.push(`%${search}%`);
        }
        const countText = `SELECT COUNT(*) FROM login_logs WHERE ${countConditions.join(' AND ')}`;
        const countRes = await query(countText, countValues);
        const totalRecords = parseInt(countRes.rows[0].count);
        const totalPages = Math.ceil(totalRecords / limit);
        const currentPage = parseInt(page);

        return {
            status: 200,
            success: true,
            message: "Threat logs fetched successfully",
            data: res.rows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit: parseInt(limit),
                hasNextPage: currentPage + 1 < totalPages,
                hasPreviousPage: currentPage > 0
            }
        };
    } catch (error) {
        console.error("Error fetching threat logs:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch threat logs: ${error.message}`
        };
    }
};
service.exportThreatLogs = async ({ interval = '1d' }) => {
    try {
        const allowedIntervals = ['1d', '7d', '30d'];
        const intervalFilter = allowedIntervals.includes(interval) ? interval : '1d';
        const response = await query(
            `SELECT login_time, username, status, private_ip FROM login_logs WHERE login_time >= NOW() - INTERVAL '${intervalFilter}' AND status IN ('blocked', 'active') ORDER BY login_time DESC`,
            []
        );
        return {
            status: 200,
            success: true,
            data: response.rows,
            message: "Threat logs exported successfully"
        };
    } catch (error) {
        console.error("Error exporting threat logs:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to export threat logs: ${error.message}`
        };
    }
};

// SFTP File Logs Controllers

service.getSftpFileLogs = async ({ page, limit, search = '', interval, transfer_type, status }) => {
    try {
        const offset = page * limit;
        const values = [];
        const conditions = [];

        if (transfer_type) {
            values.push(transfer_type.toUpperCase());
            conditions.push(`UPPER(transfer_type) = $${values.length}`);
        }

        if (search) {
            const idx = values.length + 1;
            conditions.push(
                `(username ILIKE $${idx} OR remote_host ILIKE $${idx} OR connection_name ILIKE $${idx} OR filename ILIKE $${idx})`
            );
            values.push(`%${search}%`);
        }

        if (interval) {
            conditions.push(`created_at >= NOW() - INTERVAL '${interval}'`);
        }

        if (status) {
            values.push(status.toUpperCase());
            conditions.push(`UPPER(status) = $${values.length}`);
        }

        conditions.push(`status != 'STARTED'`);
        const whereClause = ` WHERE ${conditions.join(' AND ')}`;

        const dataText = `
            SELECT log_id, username, remote_host, connection_name,
                   transfer_type, filename, status, file_size_bytes,
                   created_at, logged_at
            FROM guacamole_sftp_file_log
            ${whereClause}
            ORDER BY created_at DESC
            LIMIT $${values.length + 1} OFFSET $${values.length + 2}
        `;
        const dataValues = [...values, limit, offset];

        const countText = `SELECT COUNT(*) FROM guacamole_sftp_file_log${whereClause}`;

        const [dataRes, countRes] = await Promise.all([
            query(dataText, dataValues),
            query(countText, values)
        ]);

        const totalRecords = parseInt(countRes.rows[0].count);
        const totalPages = Math.ceil(totalRecords / limit);
        const currentPage = parseInt(page);

        return {
            status: 200,
            success: true,
            data: dataRes.rows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit: parseInt(limit),
                hasNextPage: currentPage + 1 < totalPages,
                hasPreviousPage: currentPage > 0
            }
        };
    } catch (error) {
        console.error("Error fetching SFTP file logs:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch SFTP file logs: ${error.message}`
        };
    }
};

service.sftpExportLogs = async ({
    search = '',
    interval,
    status
}) => {
    try {
        const values = [];
        const conditions = [];
        if (search) {
            const idx = values.length + 1;
            conditions.push(
                `(username ILIKE $${idx} OR remote_host ILIKE $${idx} OR connection_name ILIKE $${idx} OR filename ILIKE $${idx})`
            );
            values.push(`%${search}%`);
        }

        if (interval) {
            conditions.push(`created_at >= NOW() - INTERVAL '${interval}'`);
        }

        // 🔹 Status Filter
        if (status) {
            values.push(status.toUpperCase());
            conditions.push(`UPPER(transfer_type) = $${values.length}`);
        }
        conditions.push(`status != 'STARTED'`);
        // 🔹 WHERE Clause
        const whereClause =
            conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

        // NO LIMIT / OFFSET (Full Export)
        const queryText = `
        SELECT 
          username,
          remote_host,
          connection_name,
          filename,
          status,
          file_size_bytes,
          created_at,
          logged_at
        FROM guacamole_sftp_file_log
        ${whereClause}
        ORDER BY created_at DESC
      `;

        const result = await query(queryText, values);

        return {
            status: 200,
            success: true,
            data: result.rows,
            totalRecords: result.rows.length
        };

    } catch (error) {
        console.error("Error exporting SFTP logs:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to export logs: ${error.message}`
        };
    }
};

//   service.sftpExportLogs = async ({
//     search = '',
//     interval,
//     status
//   }) => {
//     try {
//       const values = [];
//       const conditions = [];

//       // 🔹 Transfer Type Filter
//       if (transfer_type) {
//         values.push(transfer_type.toUpperCase());
//         conditions.push(`UPPER(transfer_type) = $${values.length}`);
//       }

//       // 🔹 Search Filter
//       if (search) {
//         const idx = values.length + 1;
//         conditions.push(
//           `(username ILIKE $${idx} 
//             OR remote_host ILIKE $${idx} 
//             OR connection_name ILIKE $${idx} 
//             OR filename ILIKE $${idx})`
//         );
//         values.push(`%${search}%`);
//       }

//       // 🔹 Interval Filter
//       if (interval) {
//         conditions.push(`created_at >= NOW() - INTERVAL '${interval}'`);
//       }

//       // 🔹 Status Filter
//       if (status) {
//         values.push(status.toUpperCase());
//         conditions.push(`UPPER(status) = $${values.length}`);
//       }

//       // 🔹 WHERE Clause
//       const whereClause =
//         conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';

//       // 🔥 NO LIMIT / OFFSET (Full Export)
//       const queryText = `
//         SELECT 
//           log_id,
//           username,
//           remote_host,
//           connection_name,
//           transfer_type,
//           filename,
//           status,
//           file_size_bytes,
//           created_at,
//           logged_at
//         FROM guacamole_sftp_file_log
//         ${whereClause}
//         ORDER BY created_at DESC
//       `;

//       const result = await query(queryText, values);

//       return {
//         status: 200,
//         success: true,
//         data: result.rows,
//         totalRecords: result.rows.length
//       };

//     } catch (error) {
//       console.error("Error exporting SFTP logs:", error);
//       return {
//         status: 500,
//         success: false,
//         message: `Failed to export logs: ${error.message}`
//       };
//     }
//   };

// ─── Reports ─────────────────────────────────────────────────────────────────

const REPORT_TYPE_LABELS = {
    audit: 'Audit Report',
    compliance: 'Compliance Report',
    session: 'Session Activity',
    password: 'Password Rotation',
    user_access: 'User Access Report',
    email_dist: 'Email Distribution Log',
};

const DATA_SOURCE_TABLE_MAP = {
    login_logs: 'login_logs',
    operation_logs: 'operation_logs',
    password_change_logs: 'password_change_logs',
    password_logs: 'notification_events',
    command_logs: 'command_logs',
    file_transfer_logs: 'guacamole_sftp_file_log',
    session_logs: 'guacamole_connection_history',
    online_sessions: 'guacamole_connection_history',
    historical_sessions: 'guacamole_connection_history',
};

const ALLOWED_DATA_TABLES = new Set(Object.values(DATA_SOURCE_TABLE_MAP));

const DATE_RANGE_INTERVAL = {
    last_1_day: '1 day',
    last_7_days: '7 days',
    last_30_days: '30 days',
    last_90_days: '90 days',
    last_year: '1 year',
};

const REPORT_TYPE_DEFAULT_SOURCE = {
    audit: 'login_logs',
    compliance: 'command_logs',
    session: 'session_logs',
    password: 'password_logs',
    user_access: 'login_logs',
    email_dist: 'file_transfer_logs',
};

const REPORT_SCHEDULER_POLL_MS = parseInt(process.env.REPORT_SCHEDULER_POLL_MS || '60000', 10);
let reportSchedulerIntervalHandle = null;

/** Calendar timezone the report schedules run in (same calendar as asset access). */
const REPORT_SCHEDULE_TZ = process.env.PAM_ACCESS_TIMEZONE || 'Asia/Kolkata';

/** Offset (ms) of `timeZone` at the given instant. */
const zoneOffsetMs = (date, timeZone) => {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(date);
    const read = (type) => Number(parts.find((part) => part.type === type)?.value);
    const asUtc = Date.UTC(
        read('year'),
        read('month') - 1,
        read('day'),
        read('hour') % 24,
        read('minute'),
        read('second'),
    );
    return asUtc - date.getTime();
};

/** Wall clock of `date` in `timeZone`, carried in the UTC fields. */
const wallClockInZone = (date, timeZone) =>
    new Date(date.getTime() + zoneOffsetMs(date, timeZone));

/**
 * Instant of a wall clock (year/month/day hours:minutes) in `timeZone`.
 *
 * The schedule is configured in wall-clock time ("12:02" means 12:02 in the
 * schedule timezone), so the wall clock has to be resolved against that
 * timezone — not against the timezone of the process that happens to run it.
 */
const wallClockToInstant = (year, month, day, hours, minutes, timeZone) => {
    const asUtc = Date.UTC(year, month - 1, day, hours, minutes, 0, 0);
    const firstOffset = zoneOffsetMs(new Date(asUtc), timeZone);
    let instant = new Date(asUtc - firstOffset);
    const secondOffset = zoneOffsetMs(instant, timeZone);
    if (secondOffset !== firstOffset) {
        instant = new Date(asUtc - secondOffset);
    }
    return instant;
};

/**
 * Next run of a schedule, as a true instant.
 *
 * `run_time` is a wall clock in the schedule timezone, so the result is the
 * same no matter which timezone the backend container runs in.
 */
export const computeNextRun = (frequency, runTime = '08:00', dayOfWeek, dayOfMonth) => {
    const timeZone = REPORT_SCHEDULE_TZ;
    const now = new Date();
    const [rawHours, rawMinutes] = String(runTime || '08:00').split(':').map(Number);
    const hours = Number.isFinite(rawHours) ? rawHours : 8;
    const minutes = Number.isFinite(rawMinutes) ? rawMinutes : 0;

    // Current calendar day in the schedule timezone.
    const local = wallClockInZone(now, timeZone);
    const year = local.getUTCFullYear();
    const month = local.getUTCMonth();
    const day = local.getUTCDate();
    const weekday = local.getUTCDay();

    const instantFor = (y, m, d) =>
        wallClockToInstant(y, m + 1, d, hours, minutes, timeZone);

    if (frequency === 'Weekly') {
        const dayMap = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
        const targetDay = dayMap[dayOfWeek] ?? 1;
        const diff = (targetDay - weekday + 7) % 7 || 7;
        const target = new Date(Date.UTC(year, month, day + diff));
        return instantFor(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
    }

    if (frequency === 'Monthly') {
        const targetDay = parseInt(dayOfMonth, 10) || 1;
        let candidate = instantFor(year, month, targetDay);
        if (candidate <= now) {
            candidate = instantFor(year, month + 1, targetDay);
        }
        return candidate;
    }

    // Daily
    let candidate = instantFor(year, month, day);
    if (candidate <= now) {
        const tomorrow = new Date(Date.UTC(year, month, day + 1));
        candidate = instantFor(
            tomorrow.getUTCFullYear(),
            tomorrow.getUTCMonth(),
            tomorrow.getUTCDate(),
        );
    }
    return candidate;
};

const buildReportEmailBody = (typeLabel, format, dateRange, rowCount, generatedBy, monthLabel) => {
    const ts = new Date().toISOString();
    const dateRangeLabel = (dateRange || '').replace(/_/g, ' ');

    return `
    <div style="font-family:Arial,sans-serif;background:#f4f6f9;padding:20px;">
        <div style="max-width:600px;margin:auto;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.08);">
            <div style="background:#1f2937;color:#fff;padding:16px 20px;">
                <h2 style="margin:0;">tbPAM Report Ready</h2>
                <p style="margin:4px 0 0;font-size:13px;opacity:0.85;">${typeLabel} — ${monthLabel}</p>
            </div>
            <div style="padding:20px;">
                <p style="margin:0 0 14px;font-size:14px;color:#334155;">Your scheduled report is attached. Summary:</p>
                <table style="width:100%;border-collapse:collapse;font-size:14px;">
                    <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">Report Type</td><td style="padding:8px 12px;border-bottom:1px solid #eee;">${typeLabel}</td></tr>
                    <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">Format</td><td style="padding:8px 12px;border-bottom:1px solid #eee;">${format}</td></tr>
                    <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">Date Range</td><td style="padding:8px 12px;border-bottom:1px solid #eee;">${dateRangeLabel}</td></tr>
                    <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">Records</td><td style="padding:8px 12px;border-bottom:1px solid #eee;">${rowCount}</td></tr>
                    <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">Generated By</td><td style="padding:8px 12px;border-bottom:1px solid #eee;">${generatedBy}</td></tr>
                    <tr><td style="padding:8px 12px;font-weight:600;">Timestamp (UTC)</td><td style="padding:8px 12px;">${ts}</td></tr>
                </table>
            </div>
            <div style="background:#f9fafb;padding:14px 20px;font-size:12px;color:#666;">
                This is an automated notification generated by tbPAM. Do not reply to this email.
            </div>
        </div>
    </div>`;
};

const sanitizeReportFileNamePart = (value = "") => {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "report";
};

const fetchReportRows = async ({ table, dateRange, maxRows = 5000 }) => {
    const sourceConfig = await resolveReportSourceConfig({ table, dateRange });
    if (sourceConfig.error) return { rows: [], error: sourceConfig.error };
    const { actualTable, interval, timeFilterExpression, staticFilterExpression } = sourceConfig;
    const whereClause = staticFilterExpression
        ? `${staticFilterExpression} AND ${timeFilterExpression} >= NOW() - INTERVAL '${interval}'`
        : `${timeFilterExpression} >= NOW() - INTERVAL '${interval}'`;
    console.log(`query executed for reporting >>> SELECT * FROM ${actualTable}
        WHERE ${whereClause}
        ORDER BY ${timeFilterExpression} DESC
        LIMIT $1`)
    const dataRes = await query(
        `SELECT * FROM ${actualTable}
         WHERE ${whereClause}
         ORDER BY ${timeFilterExpression} DESC
         LIMIT $1`,
        [maxRows],
    ).catch(() => null);

    return { rows: dataRes?.rows || [], error: null };
};

const buildCsvAttachmentBuffer = (rows = []) => {
    if (!rows.length) return Buffer.from("No records found for selected criteria.\n", "utf8");
    const header = Object.keys(rows[0]);
    const escapeCsvCell = (value) => {
        if (value === null || value === undefined) return "";
        const text = typeof value === "object" ? JSON.stringify(value) : String(value);
        if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
        return text;
    };
    const lines = [header.join(",")];
    for (const row of rows) {
        lines.push(header.map((key) => escapeCsvCell(row[key])).join(","));
    }
    return Buffer.from(`${lines.join("\n")}\n`, "utf8");
};

const buildExcelAttachmentBuffer = (rows = []) => {
    const workbook = XLSX.utils.book_new();
    const worksheetRows = rows.length > 0 ? rows : [{ message: "No records found for selected criteria." }];
    const worksheet = XLSX.utils.json_to_sheet(worksheetRows);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
};



const drawReportPdfBrandHeader = (document, { reportName, typeLabel }) => {
    const pageWidth = document.page.width;
    const marginLeft = document.page.margins.left;
    const marginRight = document.page.margins.right;

    const BANNER_HEIGHT = 100;   // banner is drawn from y = 0, ignoring page margins
    const LOGO_W = 120;
    const LOGO_GAP = 16;

    const title = reportName || `${typeLabel || "tbPAM"} Report`;
    const generatedOn = formatReportGeneratedOn();
    const { techBridgeLogo, cyberSioLogo } = getReportBrandImageBuffers();

    // 1) Full-bleed banner at the very top of the page
    document.save();
    document.rect(0, 0, pageWidth, BANNER_HEIGHT).fill("#001F5B");
    document.restore();

    // 2) Logos, vertically centered inside the banner
    const logoBoxY = 14;
    const logoBoxH = BANNER_HEIGHT - 28;

    if (techBridgeLogo) {
        document.image(techBridgeLogo, marginLeft, logoBoxY, {
            fit: [LOGO_W, logoBoxH],
            align: "left",
            valign: "center",
        });
    } else {
        document.font("Helvetica-Bold").fontSize(12).fillColor("#ffffff")
            .text("TechBridge", marginLeft, BANNER_HEIGHT / 2 - 6, { lineBreak: false });
    }

    if (cyberSioLogo) {
        document.image(cyberSioLogo, pageWidth - marginRight - LOGO_W, logoBoxY, {
            fit: [LOGO_W, logoBoxH],
            align: "right",
            valign: "center",
        });
    } else {
        document.font("Helvetica-Bold").fontSize(12).fillColor("#ffffff")
            .text("CyberSIO", pageWidth - marginRight - 70, BANNER_HEIGHT / 2 - 6, { lineBreak: false });
    }

    // 3) Title block, centered between the logos
    const centerX = marginLeft + LOGO_W + LOGO_GAP;
    const centerW = pageWidth - marginLeft - marginRight - 2 * (LOGO_W + LOGO_GAP);
    const titleSize = 16;
    const subSize = 9;
    const blockH = titleSize + 6 + subSize;
    const textTop = (BANNER_HEIGHT - blockH) / 2;

    document.font("Helvetica-Bold").fontSize(titleSize).fillColor("#ffffff")
        .text(title, centerX, textTop, { width: centerW, align: "center", lineBreak: false, ellipsis: true });

    document.font("Helvetica").fontSize(subSize).fillColor("#D6E0F5")
        .text(`Generated On: ${generatedOn}`, centerX, textTop + titleSize + 6, {
            width: centerW,
            align: "center",
            lineBreak: false,
        });

    // 4) Reset state so the body starts cleanly below the banner
    document.fillColor("#000000");
    document.x = marginLeft;
    document.y = BANNER_HEIGHT + 20;
};

const buildPdfAttachmentBuffer = async ({ rows = [], reportName, typeLabel, dateRange, generatedBy }) => {
    const document = new PDFDocument({ margin: 40, size: "A4" });
    const chunks = [];
    return new Promise((resolve, reject) => {
        document.on("data", (chunk) => chunks.push(chunk));
        document.on("end", () => resolve(Buffer.concat(chunks)));
        document.on("error", reject);

        const pageWidth = document.page.width - document.page.margins.left - document.page.margins.right;
        const pageBottom = document.page.height - document.page.margins.bottom;
        const primaryColor = "#0f172a";
        const mutedColor = "#475569";
        const borderColor = "#cbd5e1";
        const headerBg = "#e2e8f0";

        const formatCellValue = (value) => {
            if (value === null || value === undefined) return "-";
            if (typeof value === "object") return JSON.stringify(value);
            return String(value);
        };

        const toHeaderLabel = (key) => String(key || "")
            .replace(/_/g, " ")
            .replace(/\b\w/g, (ch) => ch.toUpperCase());

        const ensureSpace = (requiredHeight = 40) => {
            if (document.y + requiredHeight > pageBottom) {
                document.addPage();
            }
        };

        const drawTableHeader = (columns, columnWidths, xStart, rowHeight) => {
            ensureSpace(rowHeight + 10);
            // PDFKit text() advances document.y after each cell. Freeze the row
            // origin so every header stays in its own column instead of drifting.
            const yTop = document.y;
            document.save();
            document.rect(xStart, yTop, pageWidth, rowHeight).fill(headerBg);
            document.restore();
            document.strokeColor(borderColor).lineWidth(0.6);
            document.rect(xStart, yTop, pageWidth, rowHeight).stroke();

            let xPointer = xStart;
            document.font("Helvetica-Bold").fontSize(9).fillColor(primaryColor);
            for (let i = 0; i < columns.length; i++) {
                const width = columnWidths[i];
                document.text(toHeaderLabel(columns[i]), xPointer + cellPadding, yTop + cellPadding, {
                    width: width - (cellPadding * 2),
                    align: "left",
                    ellipsis: true,
                    lineBreak: false,
                });
                if (i < columns.length - 1) {
                    document.moveTo(xPointer + width, yTop)
                        .lineTo(xPointer + width, yTop + rowHeight)
                        .stroke(borderColor);
                }
                xPointer += width;
            }
            document.y = yTop + rowHeight;
        };

        const generatedAt = new Date().toLocaleString("en-US", { hour12: false });
        const displayDateRange = String(dateRange || "").replace(/_/g, " ");

        drawReportPdfBrandHeader(document, { reportName, typeLabel });

        const infoBoxY = document.y;
        const infoBoxHeight = 72;
        document.save();
        document.roundedRect(document.page.margins.left, infoBoxY, pageWidth, infoBoxHeight, 4)
            .fill("#f8fafc");
        document.restore();
        document.roundedRect(document.page.margins.left, infoBoxY, pageWidth, infoBoxHeight, 4)
            .stroke(borderColor);
        document.y = infoBoxY + 10;
        document.font("Helvetica").fontSize(10).fillColor(primaryColor)
            .text(`Report Type: ${typeLabel || "Report"}`)
            .text(`Date Range: ${displayDateRange || "-"}`)
            .text(`Generated By: ${generatedBy || "system"}`)
            .text(`Generated At: ${generatedAt}`);
        document.y = infoBoxY + infoBoxHeight + 14;

        if (!rows.length) {
            document.font("Helvetica").fontSize(11).fillColor(primaryColor)
                .text("No records found for selected criteria.");
            document.end();
            return;
        }

        const preferredColumns = ["username", "user_name", "event_type", "status", "ip_address", "created_at"];
        const allKeys = Object.keys(rows[0] || {});
        const selectedKeys = preferredColumns.filter((key) => allKeys.includes(key));
        const fallbackKeys = allKeys.filter((key) => !selectedKeys.includes(key)).slice(0, 6 - selectedKeys.length);
        const columns = [...selectedKeys, ...fallbackKeys].slice(0, 6);
        const rowLimit = 120;
        const visibleRows = rows.slice(0, rowLimit);

        document.font("Helvetica-Bold").fontSize(11).fillColor(primaryColor)
            .text("Summary", { align: "left" });
        document.moveDown(0.3);
        document.font("Helvetica").fontSize(10).fillColor(mutedColor)
            .text(`Total Rows: ${rows.length}`)
            .text(`Fields Shown: ${columns.map((col) => toHeaderLabel(col)).join(", ")}`);
        document.moveDown(0.8);

        const xStart = document.page.margins.left;
        const baseWidth = pageWidth / columns.length;
        const columnWidths = columns.map(() => baseWidth);
        const tableHeaderHeight = 24;
        const minRowHeight = 22;
        const cellPadding = 6;

        drawTableHeader(columns, columnWidths, xStart, tableHeaderHeight);

        for (const row of visibleRows) {
            const rowValues = columns.map((key) => formatCellValue(row[key]));
            const rowHeight = Math.max(
                minRowHeight,
                ...rowValues.map((value, idx) => {
                    const width = columnWidths[idx] - (cellPadding * 2);
                    return document.heightOfString(value, { width, align: "left" }) + (cellPadding * 2);
                }),
            );

            if (document.y + rowHeight > pageBottom) {
                document.addPage();
                drawTableHeader(columns, columnWidths, xStart, tableHeaderHeight);
            }

            const yTop = document.y;
            document.rect(xStart, yTop, pageWidth, rowHeight).stroke(borderColor);
            let xPointer = xStart;
            for (let i = 0; i < columns.length; i++) {
                const width = columnWidths[i];
                const value = rowValues[i];
                document.font("Helvetica").fontSize(8.5).fillColor(primaryColor)
                    .text(value, xPointer + cellPadding, yTop + cellPadding, {
                        width: width - (cellPadding * 2),
                        height: rowHeight - (cellPadding * 2),
                        align: "left",
                        ellipsis: true,
                    });
                if (i < columns.length - 1) {
                    document.moveTo(xPointer + width, yTop)
                        .lineTo(xPointer + width, yTop + rowHeight)
                        .stroke(borderColor);
                }
                xPointer += width;
            }
            document.y = yTop + rowHeight;
        }

        if (rows.length > rowLimit) {
            document.moveDown(0.5);
            document.font("Helvetica-Oblique").fontSize(9).fillColor(mutedColor)
                .text(`Note: ${rows.length - rowLimit} additional rows are not shown in this PDF for readability.`);
        }

        document.end();
    });
};

const buildReportAttachment = async ({ format, rows, reportName, typeLabel, dateRange, generatedBy }) => {
    const normalizedFormat = String(format || "PDF").toUpperCase();
    const baseName = sanitizeReportFileNamePart(reportName || typeLabel || "report");

    if (normalizedFormat === "CSV") {
        return {
            filename: `${baseName}.csv`,
            contentType: "text/csv",
            buffer: buildCsvAttachmentBuffer(rows),
        };
    }

    if (normalizedFormat === "EXCEL" || normalizedFormat === "XLSX") {
        return {
            filename: `${baseName}.xlsx`,
            contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            buffer: buildExcelAttachmentBuffer(rows),
        };
    }

    return {
        filename: `${baseName}.pdf`,
        contentType: "application/pdf",
        buffer: await buildPdfAttachmentBuffer({ rows, reportName, typeLabel, dateRange, generatedBy }),
    };
};

const normalizeRecipients = (recipients) => {
    if (Array.isArray(recipients)) return recipients.filter(Boolean);
    if (typeof recipients === 'string') {
        try {
            const parsed = JSON.parse(recipients);
            if (Array.isArray(parsed)) return parsed.filter(Boolean);
        } catch (_) { }
        return recipients.split(',').map((item) => item.trim()).filter(Boolean);
    }
    return [];
};

const REPORT_SOURCE_TIME_COLUMN_CANDIDATES = {
    login_logs: ['login_time', 'created_at'],
    command_logs: ['timestamp', 'created_at'],
    guacamole_sftp_file_log: ['created_at', 'logged_at'],
    operation_logs: ['created_at', 'operation_time', 'timestamp'],
    password_change_logs: ['created_at', 'changed_at', 'change_time', 'timestamp'],
    notification_events: ['created_at'],
    guacamole_connection_history: ['start_date', 'end_date'],
};

const normalizeReportTypeKey = (rawType = '') => {
    const clean = String(rawType || '').trim().toLowerCase().replace(/\s+/g, '_');
    if (REPORT_TYPE_DEFAULT_SOURCE[clean]) return clean;

    const mappedEntry = Object.entries(REPORT_TYPE_LABELS)
        .find(([, label]) => String(label).toLowerCase() === String(rawType || '').trim().toLowerCase());
    if (mappedEntry) return mappedEntry[0];

    return clean;
};

const resolveReportRequestParams = ({ type, table, dateRange, requireDateRange = false }) => {
    const typeKey = normalizeReportTypeKey(type);
    const resolvedTable = table || REPORT_TYPE_DEFAULT_SOURCE[typeKey] || 'login_logs';
    const normalizedDateRange = typeof dateRange === 'string' ? dateRange.trim().toLowerCase() : '';

    if (requireDateRange && !normalizedDateRange) {
        return { resolvedTable, error: 'dateRange is required (allowed: last_1_day, last_7_days, last_30_days, last_90_days)' };
    }

    if (normalizedDateRange && !DATE_RANGE_INTERVAL[normalizedDateRange]) {
        return { resolvedTable, error: `Invalid dateRange provided: ${dateRange}` };
    }

    const resolvedDateRange = normalizedDateRange || 'last_30_days';
    return { resolvedTable, resolvedDateRange, error: null };
};

const resolveReportTimeFilterExpression = async (actualTable) => {
    if (!actualTable || !ALLOWED_DATA_TABLES.has(actualTable)) return null;

    // guacamole_connection_history requires fallback between start/end times.
    if (actualTable === 'guacamole_connection_history') {
        return 'COALESCE(start_date, end_date)';
    }

    const columnsRes = await query(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`,
        [actualTable],
    ).catch(() => null);

    const columnSet = new Set((columnsRes?.rows || []).map((row) => row.column_name));
    const candidates = REPORT_SOURCE_TIME_COLUMN_CANDIDATES[actualTable] || ['created_at', 'timestamp'];
    const selected = candidates.find((col) => columnSet.has(col));
    if (!selected) return null;
    return selected;
};

const resolveReportSourceConfig = async ({ table, dateRange }) => {
    const actualTable = DATA_SOURCE_TABLE_MAP[table] || table;
    const normalizedTable = String(table || '').trim().toLowerCase();
    const interval = DATE_RANGE_INTERVAL[dateRange];
    if (!actualTable || !ALLOWED_DATA_TABLES.has(actualTable)) {
        return { error: `Invalid report data source: ${table}` };
    }
    if (!interval) {
        return { error: `Invalid report date range: ${dateRange}` };
    }
    const timeFilterExpression = await resolveReportTimeFilterExpression(actualTable);
    if (!timeFilterExpression) {
        return { error: `No time filter column found for data source: ${actualTable}` };
    }
    let staticFilterExpression = null;
    if (actualTable === 'notification_events' && (normalizedTable === 'password_logs' || normalizedTable === 'password_change_logs')) {
        staticFilterExpression = `event_type = 'hsm_events' AND message ILIKE 'Password rotation%'`;
    }
    return { actualTable, interval, timeFilterExpression, staticFilterExpression };
};

const computeReportRowCount = async ({ table, dateRange }) => {
    const sourceConfig = await resolveReportSourceConfig({ table, dateRange });
    if (sourceConfig.error) {
        console.warn(`[Reports] ${sourceConfig.error}`);
        return 0;
    }
    const { actualTable, interval, timeFilterExpression, staticFilterExpression } = sourceConfig;
    const whereClause = staticFilterExpression
        ? `${staticFilterExpression} AND ${timeFilterExpression} >= NOW() - INTERVAL '${interval}'`
        : `${timeFilterExpression} >= NOW() - INTERVAL '${interval}'`;
    const countRes = await query(
        `SELECT COUNT(*) FROM ${actualTable} WHERE ${whereClause}`,
    ).catch(() => null);
    return parseInt(countRes?.rows?.[0]?.count || '0', 10);
};

const runReportGeneration = async ({
    type,
    format,
    dateRange,
    table,
    emailDistribution = [],
    generatedBy = 'system',
    trigger = 'On-demand',
    scheduleId = null,
    requireDateRange = false,
    sendEmail = false,
}) => {
    try {
        const { resolvedTable, resolvedDateRange, error: requestParamError } = resolveReportRequestParams({
            type,
            table,
            dateRange,
            requireDateRange,
        });
        if (requestParamError) {
            return { status: 400, success: false, message: requestParamError };
        }
        const sourceConfig = await resolveReportSourceConfig({ table: resolvedTable, dateRange: resolvedDateRange });
        if (sourceConfig.error) {
            return { status: 400, success: false, message: sourceConfig.error };
        }
        const typeLabel = REPORT_TYPE_LABELS[type] || type || 'Report';
        const monthLabel = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const reportName = `${typeLabel} — ${monthLabel}`;
        const recipients = normalizeRecipients(emailDistribution);
        const rowCount = await computeReportRowCount({ table: resolvedTable, dateRange: resolvedDateRange });
        const reportData = await fetchReportRows({ table: resolvedTable, dateRange: resolvedDateRange });
        const reportRows = reportData.rows;
        const sentTo = recipients.length > 0 ? recipients.join(', ') : null;
        let status = 'completed';
        let emailError = null;
        const includeDownload = trigger === 'On-demand';
        const attachment = (includeDownload || recipients.length > 0)
            ? await buildReportAttachment({
                format,
                rows: reportRows,
                reportName,
                typeLabel,
                dateRange: resolvedDateRange,
                generatedBy,
            })
            : null;

        const shouldSendEmail =
            recipients.length > 0 && (sendEmail || String(trigger).toLowerCase() !== 'on-demand');
        if (shouldSendEmail) {
            const subject = `[tbPAM] ${typeLabel} — ${monthLabel}`;
            const body = buildReportEmailBody(typeLabel, format, resolvedDateRange, rowCount, generatedBy, monthLabel);
            const emailResult = await notificationService.sendEmail(recipients, subject, body, [attachment]);
            if (!emailResult?.success) {
                status = 'failed';
                emailError = emailResult?.message || 'Failed to send report email';
            }
        }

        const result = await query(
            `INSERT INTO report_history (name, type, format, trigger, status, sent_to, data_source, date_range, row_count, generated_by, schedule_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
            [reportName, typeLabel, format || 'PDF', trigger, status, sentTo, resolvedTable, resolvedDateRange, rowCount, generatedBy, scheduleId],
            { isWrite: true }
        );
        const historyRecord = result.rows[0];

        notificationService.triggerNotification('report_generation', {
            action: status === 'completed' ? 'Report Generated' : 'Report Failed',
            target: reportName,
            username: generatedBy,
            detail: `${typeLabel} (${format}) generated via ${trigger.toLowerCase()}, ${rowCount} records, range: ${resolvedDateRange}${emailError ? `, error: ${emailError}` : ''}`,
            status,
        }).catch(() => { });

        const downloadOk = includeDownload && attachment?.buffer;
        const success = status === 'completed' || (downloadOk && !shouldSendEmail);
        return {
            status: success ? 201 : 500,
            success,
            data: historyRecord,
            message: emailError || undefined,
            file: includeDownload ? toReportFilePayload(attachment) : undefined,
        };
    } catch (error) {
        console.error('[Reports] generateReport error:', error);
        return { status: 500, success: false, message: error.message };
    }
};

const runReportSchedulerTick = async () => {
    try {
        const dueSchedules = await query(
            `SELECT id, type, format, frequency, run_time, day_of_week, day_of_month, recipients, created_by, data_source, date_range
             FROM report_schedules
             WHERE status = 'active' AND next_run IS NOT NULL AND next_run <= NOW()
             ORDER BY next_run ASC
             LIMIT 20`,
        );

        for (const schedule of dueSchedules.rows) {
            const recipients = normalizeRecipients(schedule.recipients);
            const reportResult = await runReportGeneration({
                type: schedule.type,
                format: schedule.format || 'PDF',
                dateRange: schedule.date_range || 'last_30_days',
                table: schedule.data_source || 'login_logs',
                emailDistribution: recipients,
                generatedBy: schedule.created_by || 'system',
                trigger: 'Scheduled',
                scheduleId: schedule.id,
            });

            const nextRun = computeNextRun(schedule.frequency, schedule.run_time, schedule.day_of_week, schedule.day_of_month);
            const updates = [nextRun, schedule.id];
            let updateSql = `UPDATE report_schedules SET next_run = $1, updated_at = NOW()`;

            if (!reportResult?.success) {
                updateSql += `, status = 'paused'`;
            }

            updateSql += ` WHERE id = $2`;
            await query(updateSql, updates, { isWrite: true });
        }
    } catch (error) {
        console.error('[Reports] Scheduler tick error:', error?.message || error);
    }
};

export const startReportScheduler = () => {
    if (reportSchedulerIntervalHandle) return;
    console.log(`[Reports] Scheduler started — polling every ${REPORT_SCHEDULER_POLL_MS} ms`);
    runReportSchedulerTick().catch(() => { });
    reportSchedulerIntervalHandle = setInterval(runReportSchedulerTick, REPORT_SCHEDULER_POLL_MS);
};

service.generateReport = async ({
    type,
    format,
    dateRange,
    table,
    emailDistribution = [],
    generatedBy = 'system',
    sendEmail = false,
}) => {
    return runReportGeneration({
        type,
        format,
        dateRange,
        table,
        emailDistribution,
        generatedBy,
        trigger: 'On-demand',
        scheduleId: null,
        requireDateRange: true,
        sendEmail,
    });
};

service.getReportHistory = async ({ page = 0, limit = 20, search, trigger, interval } = {}) => {
    try {
        const currentPage = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 20, 100);
        const offset = currentPage * pageLimit;

        const conditions = [];
        const params = [];
        let idx = 1;

        if (search) {
            conditions.push(`(name ILIKE $${idx} OR type ILIKE $${idx})`);
            params.push(`%${search}%`);
            idx++;
        }
        if (trigger && trigger !== 'All') {
            conditions.push(`trigger = $${idx++}`);
            params.push(trigger);
        }
        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        if (interval && intervalMap[interval]) {
            conditions.push(`created_at >= NOW() - ($${idx++})::interval`);
            params.push(intervalMap[interval]);
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        const countRes = await query(`SELECT COUNT(*) FROM report_history ${where}`, params);
        const totalRecords = parseInt(countRes.rows[0].count, 10);
        const totalPages = Math.ceil(totalRecords / pageLimit) || 0;

        const dataRes = await query(
            `SELECT * FROM report_history ${where} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, pageLimit, offset]
        );

        return {
            status: 200,
            success: true,
            data: dataRes.rows,
            pagination: { totalRecords, totalPages, currentPage, limit: pageLimit },
        };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.getReportStats = async () => {
    try {
        const [scheduleRes, historyRes] = await Promise.all([
            query(`SELECT status, COUNT(*) FROM report_schedules GROUP BY status`),
            query(`SELECT status, sent_to, COUNT(*) FROM report_history WHERE created_at >= date_trunc('month', NOW()) GROUP BY status, sent_to`),
        ]);

        let activeScheduled = 0;
        for (const row of scheduleRes.rows) {
            if (row.status === 'active') activeScheduled = parseInt(row.count, 10);
        }

        let reportsThisMonth = 0, emailDistributions = 0, failedReports = 0;
        for (const row of historyRes.rows) {
            const count = parseInt(row.count, 10);
            reportsThisMonth += count;
            if (row.status === 'failed') failedReports += count;
            if (row.sent_to) emailDistributions += count;
        }

        return {
            status: 200,
            success: true,
            data: { activeScheduled, reportsThisMonth, emailDistributions, failedReports },
        };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.getReportSchedules = async ({ page = 0, limit = 50, interval } = {}) => {
    try {
        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        const conditions = [];
        const params = [];
        if (interval && intervalMap[interval]) {
            conditions.push(`created_at >= NOW() - ($1)::interval`);
            params.push(intervalMap[interval]);
        }
        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const result = await query(`SELECT * FROM report_schedules ${where} ORDER BY created_at DESC`, params);
        const { data, pagination } = paginationHelper({ data: result.rows, page: parseInt(page, 10), limit: parseInt(limit, 10) });
        return { status: 200, success: true, data, pagination };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.createReportSchedule = async (scheduleData) => {
    try {
        const { name, type, format, frequency, run_time, day_of_week, day_of_month, recipients, created_by, table, dateRange } = scheduleData;
        if (!name || !type || !frequency) {
            return { status: 400, success: false, message: 'name, type, and frequency are required' };
        }
        const { resolvedTable, resolvedDateRange } = resolveReportRequestParams({ type, table, dateRange });
        const actualTable = DATA_SOURCE_TABLE_MAP[resolvedTable] || resolvedTable;
        if (!ALLOWED_DATA_TABLES.has(actualTable)) {
            return { status: 400, success: false, message: 'Invalid table provided for report schedule' };
        }
        if (!DATE_RANGE_INTERVAL[resolvedDateRange]) {
            return { status: 400, success: false, message: 'Invalid dateRange provided for report schedule' };
        }
        const sourceConfig = await resolveReportSourceConfig({ table: resolvedTable, dateRange: resolvedDateRange });
        if (sourceConfig.error) {
            return { status: 400, success: false, message: sourceConfig.error };
        }
        const nextRun = computeNextRun(frequency, run_time, day_of_week, day_of_month);
        const result = await query(
            `INSERT INTO report_schedules (name, type, format, frequency, run_time, day_of_week, day_of_month, recipients, data_source, date_range, next_run, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
            [name, type, format || 'PDF', frequency, run_time || '08:00', day_of_week || null, day_of_month || null, JSON.stringify(recipients || []), resolvedTable, resolvedDateRange, nextRun, created_by || 'system'],
            { isWrite: true }
        );
        return { status: 201, success: true, data: result.rows[0] };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.updateReportSchedule = async (id, updates) => {
    try {
        const { name, type, format, frequency, run_time, day_of_week, day_of_month, recipients, table, dateRange } = updates;
        const nextRun = computeNextRun(frequency || 'Daily', run_time || '08:00', day_of_week, day_of_month);
        const actualTable = table ? (DATA_SOURCE_TABLE_MAP[table] || table) : null;
        if (actualTable && !ALLOWED_DATA_TABLES.has(actualTable)) {
            return { status: 400, success: false, message: 'Invalid table provided for report schedule' };
        }
        if (dateRange && !DATE_RANGE_INTERVAL[dateRange]) {
            return { status: 400, success: false, message: 'Invalid dateRange provided for report schedule' };
        }
        if (table && dateRange) {
            const sourceConfig = await resolveReportSourceConfig({ table, dateRange });
            if (sourceConfig.error) {
                return { status: 400, success: false, message: sourceConfig.error };
            }
        }
        const result = await query(
            `UPDATE report_schedules
             SET name=$1, type=$2, format=$3, frequency=$4, run_time=$5,
                day_of_week=$6, day_of_month=$7, recipients=$8, data_source=COALESCE($9, data_source), date_range=COALESCE($10, date_range), next_run=$11, updated_at=NOW()
             WHERE id=$12 RETURNING *`,
            [name, type, format || 'PDF', frequency, run_time || '08:00', day_of_week || null, day_of_month || null, JSON.stringify(recipients || []), table || null, dateRange || null, nextRun, id],
            { isWrite: true }
        );
        if (!result.rows.length) return { status: 404, success: false, message: 'Schedule not found' };
        return { status: 200, success: true, data: result.rows[0] };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.deleteReportSchedule = async (id) => {
    try {
        const result = await query(`DELETE FROM report_schedules WHERE id=$1 RETURNING id`, [id], { isWrite: true });
        if (!result.rows.length) return { status: 404, success: false, message: 'Schedule not found' };
        return { status: 200, success: true, message: 'Schedule deleted successfully' };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.toggleReportScheduleStatus = async (id) => {
    try {
        const result = await query(
            `UPDATE report_schedules
             SET status = CASE WHEN status='active' THEN 'paused' ELSE 'active' END, updated_at=NOW()
             WHERE id=$1 RETURNING *`,
            [id],
            { isWrite: true }
        );
        if (!result.rows.length) return { status: 404, success: false, message: 'Schedule not found' };
        return { status: 200, success: true, data: result.rows[0] };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

service.getSftpFileLogStats = async ({ interval } = {}) => {
    try {
        const conditions = [];
        const values = [];

        if (interval) {
            conditions.push(`created_at >= NOW() - INTERVAL '${interval}'`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        const startedExclusion = conditions.length > 0
            ? `AND status != 'STARTED'`
            : `WHERE status != 'STARTED'`;

        const text = `
            SELECT
                COUNT(*)                                                              AS total_transfers,
                COUNT(*) FILTER (WHERE transfer_type = 'UPLOAD')                     AS uploads,
                COUNT(*) FILTER (WHERE transfer_type = 'DOWNLOAD')                   AS downloads,
                COUNT(*) FILTER (WHERE status = 'COMPLETED')                         AS successful,
                COUNT(*) FILTER (WHERE status = 'FAILED')                            AS failed,
                COALESCE(SUM(file_size_bytes) FILTER (WHERE status = 'COMPLETED'), 0) AS total_bytes_transferred
            FROM guacamole_sftp_file_log
            ${whereClause}
            ${startedExclusion}
        `;

        const res = await query(text, values);
        const row = res.rows[0];

        return {
            status: 200,
            success: true,
            data: {
                total_transfers: parseInt(row.total_transfers),
                uploads: parseInt(row.uploads),
                downloads: parseInt(row.downloads),
                successful: parseInt(row.successful),
                failed: parseInt(row.failed),
                total_bytes_transferred: parseInt(row.total_bytes_transferred)
            }
        };
    } catch (error) {
        console.error("Error fetching SFTP file log stats:", error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch SFTP file log stats: ${error.message}`
        };
    }
};

service.createScript = async ({
    username,
    script_name,
    type,
    tags,
    description,
    script_content,
    asset_ids = []
}) => {
    try {
        if (!script_name) {
            return { status: 400, success: false, message: "Script name is required" };
        }

        const tagsArray = typeof tags === "string"
            ? tags.split(',').map(t => t.trim())
            : tags;

        if (asset_ids.length > 0) {
            const vaultSsh = await getVaultSshConnectionsByIds(asset_ids);
            const validIds = vaultSsh.map((r) => r.connection_id);
            const invalid = asset_ids.filter((id) => !validIds.includes(Number(id)));
            if (invalid.length > 0) {
                return {
                    status: 400,
                    success: false,
                    message: `Only SSH protocol or Vault auth assets are allowed. Invalid: ${invalid.join(',')}`,
                };
            }
        }

        // ✅ Insert script
        const scriptRes = await query(
            `INSERT INTO script_manager
            (username, script_name, type, tags, description, script_content)
            VALUES ($1,$2,$3,$4,$5,$6)
            RETURNING id`,
            [username, script_name, type, tagsArray, description, script_content],
            { isWrite: true }
        );

        const scriptId = scriptRes.rows[0].id;

        // ✅ Insert asset mapping
        if (asset_ids.length > 0) {
            const values = [];
            const placeholders = [];

            asset_ids.forEach((assetId, i) => {
                const idx = i * 2;
                placeholders.push(`($${idx + 1}, $${idx + 2})`);
                values.push(scriptId, assetId);
            });

            await query(
                `INSERT INTO script_access_assets (script_id, asset_id)
                 VALUES ${placeholders.join(",")}`,
                values,
                { isWrite: true }
            );
        }

        return {
            status: 201,
            success: true,
            message: "Script created successfully"
        };

    } catch (error) {
        console.error("Create Script Error:", error);
        return { status: 500, success: false, message: "Failed to create script" };
    }
};
service.updateScript = async ({
    scriptId,
    username,
    script_name,
    type,
    tags,
    description,
    script_content,
    asset_ids = []
}) => {
    try {
        if (!scriptId) {
            return { status: 400, success: false, message: "Script Id is required" };
        }

        const tagsArray = typeof tags === "string"
            ? tags.split(',').map(t => t.trim())
            : tags;

        if (asset_ids.length > 0) {
            const vaultSsh = await getVaultSshConnectionsByIds(asset_ids);
            const validIds = vaultSsh.map((r) => r.connection_id);
            const invalid = asset_ids.filter((id) => !validIds.includes(Number(id)));
            if (invalid.length > 0) {
                return {
                    status: 400,
                    success: false,
                    message: `Only SSH protocol or Vault auth assets are allowed. Invalid: ${invalid.join(',')}`,
                };
            }
        }

        await query(
            `UPDATE script_manager
             SET username=$1, script_name=$2, type=$3, tags=$4, description=$5, script_content=$6
             WHERE id=$7`,
            [username, script_name, type, tagsArray, description, script_content, scriptId],
            { isWrite: true }
        );

        // ✅ Get existing
        const existingRes = await query(
            `SELECT asset_id FROM script_access_assets WHERE script_id = $1`,
            [scriptId]
        );

        const existing = existingRes.rows.map(r => r.asset_id);

        const toDelete = existing.filter(id => !asset_ids.includes(id));
        const toInsert = asset_ids.filter(id => !existing.includes(id));

        // ✅ Delete
        if (toDelete.length > 0) {
            await query(
                `DELETE FROM script_access_assets 
                 WHERE script_id=$1 AND asset_id=ANY($2)`,
                [scriptId, toDelete],
                { isWrite: true }
            );
        }

        // ✅ Insert
        if (toInsert.length > 0) {
            const values = [];
            const placeholders = [];

            toInsert.forEach((id, i) => {
                const idx = i * 2;
                placeholders.push(`($${idx + 1}, $${idx + 2})`);
                values.push(scriptId, id);
            });

            await query(
                `INSERT INTO script_access_assets (script_id, asset_id)
                 VALUES ${placeholders.join(",")}`,
                values,
                { isWrite: true }
            );
        }

        return {
            status: 200,
            success: true,
            message: "Script updated successfully"
        };

    } catch (error) {
        console.error("Update Script Error:", error);
        return { status: 500, success: false, message: "Failed to update script" };
    }
};

service.scriptExecution = async ({
    scriptId,
    asset_ids = [],
    username,
    path = ""
}) => {
    try {
        if (!scriptId) {
            return { status: 400, success: false, message: "Script Id is required" };
        }

        if (path && (!path.startsWith("/") || path.includes(".."))) {
            return {
                status: 400,
                success: false,
                message: "Invalid path"
            };
        }

        const scriptRes = await query(
            `SELECT script_content FROM script_manager WHERE id=$1`,
            [scriptId]
        );

        if (scriptRes.rowCount === 0) {
            return { status: 404, success: false, message: "Script not found" };
        }

        const scriptContent = scriptRes.rows[0].script_content;

        // ✅ Validate allowed assets
        const validRes = await query(
            `SELECT asset_id FROM script_access_assets 
             WHERE script_id=$1 AND asset_id=ANY($2)`,
            [scriptId, asset_ids]
        );

        const validAssets = validRes.rows.map(r => r.asset_id);

        if (validAssets.length === 0) {
            return { status: 403, success: false, message: "No valid assets selected" };
        }

        const executionGroupId = uuidv4();

        const targets = await getVaultSshConnectionsByIds(validAssets);
        const targetById = new Map(targets.map((t) => [t.connection_id, t]));

        const results = await Promise.all(validAssets.map(async (assetId) => {
            const start = Date.now();

            try {
                const target = targetById.get(Number(assetId));
                if (!target?.hostname) {
                    throw new Error('Asset is not an SSH Vault connection or hostname is missing');
                }

                const creds = await resolveCollectorCredentials({
                    connection_id: target.connection_id,
                    hostname: target.hostname,
                    ssh_port: target.ssh_port,
                });

                const sshOpts = {
                    host: creds.host,
                    port: creds.port || 22,
                    username: creds.username,
                };
                if (creds.privateKey) sshOpts.privateKey = creds.privateKey;
                else if (creds.password) sshOpts.password = creds.password;
                else throw new Error('credential_unavailable: no password or key');

                const ssh = new SSH(sshOpts);
                await ssh.connect();

                const command = path
                    ? `cd ${path} && ${scriptContent}`
                    : scriptContent;

                const output = await ssh.exec(command);

                await ssh.close();

                await query(
                    `INSERT INTO script_execution 
                    (execution_group_id, script_id, initiated_by, asset_id, status, output, duration)
                    VALUES ($1,$2,$3,$4,$5,$6,$7)`,
                    [executionGroupId, scriptId, username, assetId, "success", String(output ?? ''), Date.now() - start],
                    { isWrite: true }
                );

                return { asset_id: assetId, status: "success", host: creds.host };
            } catch (err) {
                const msg = String(err?.message || err);
                await query(
                    `INSERT INTO script_execution 
                    (execution_group_id, script_id, initiated_by, asset_id, status, output, duration)
                    VALUES ($1,$2,$3,$4,$5,$6,$7)`,
                    [executionGroupId, scriptId, username, assetId, "failed", msg, Date.now() - start],
                    { isWrite: true }
                );
                return { asset_id: assetId, status: "failed", error: msg };
            }
        }));

        return {
            status: results.some(r => r.status === "failed") ? 500 : 200,
            success: true,
            execution_group_id: executionGroupId,
            message: results.some(r => r.status === "failed") ? "Script execution failed" : "Script executed successfully"
        };

    } catch (error) {
        console.error("Execution Error:", error);
        return { status: 500, success: false, message: "Execution failed" };
    }
};

service.scriptDelete = async (id) => {
    try {
        if (!id) {
            return {
                status: 400,
                success: false,
                message: "Script ID is required"
            }
        }

        const res = await query(
            `DELETE FROM script_manager WHERE id = $1`,
            [id],
            { isWrite: true }
        );

        if (res.rowCount === 0) {
            return {
                status: 404,
                success: false,
                message: "Script not found"
            };
        }

        return {
            status: 200,
            success: true,
            message: "Script deleted successfully"
        };


    } catch (error) {
        console.log(
            "Deletion Error:-", error)
        return { status: 500, success: false, message: "Failed to delete Scrip ID." }

    }
}

service.getScriptHistory = async ({
    page = 0,
    limit = 10,
    search,
    status,
    user,
    interval,
} = {}) => {
    try {
        const currentPage = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 20, 100);
        const offset = currentPage * pageLimit;

        const conditions = [];
        const params = [];
        let idx = 1;

        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        if (interval && intervalMap[interval]) {
            conditions.push(`s.executed_at >= NOW() - ($${idx++})::interval`);
            params.push(intervalMap[interval]);
        }

        // 🔍 Search (script name, type, host, user)
        if (search) {
            conditions.push(`(
                sm.script_name ILIKE $${idx} OR 
                sm.type ILIKE $${idx} OR
                gcp.parameter_value ILIKE $${idx} OR
                s.initiated_by ILIKE $${idx}
            )`);
            params.push(`%${search}%`);
            idx++;
        }

        // ✅ Status filter
        if (status && status !== 'All') {
            conditions.push(`s.status = $${idx}`);
            params.push(status);
            idx++;
        }

        // ✅ User filter
        if (user) {
            conditions.push(`s.initiated_by = $${idx}`);
            params.push(user);
            idx++;
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        // ✅ COUNT QUERY
        const countRes = await query(
            `SELECT COUNT(*) 
             FROM script_execution s
             LEFT JOIN script_manager sm ON sm.id = s.script_id
             LEFT JOIN guacamole_connection_parameter gcp
               ON gcp.connection_id = s.asset_id
               AND gcp.parameter_name = 'hostname'
             ${where}`,
            params
        );

        const totalRecords = parseInt(countRes.rows[0].count, 10);
        const totalPages = Math.ceil(totalRecords / pageLimit) || 0;

        // ✅ DATA QUERY
        const dataRes = await query(
            `SELECT 
                s.execution_group_id,
                s.id AS execution_id,
        
                s.script_id,
                sm.script_name,
                sm.type,
                sm.tags,
                sm.description,
                sm.script_content,
        
                s.initiated_by,
        
                s.asset_id,
                gcp.parameter_value AS host,
                gc.connection_name AS asset_name,   -- ✅ NEW
        
                s.status,
                s.output,
                s.duration,
                s.executed_at
        
            FROM script_execution s
        
            LEFT JOIN script_manager sm 
                ON sm.id = s.script_id
        
            LEFT JOIN guacamole_connection_parameter gcp
                ON gcp.connection_id = s.asset_id
                AND gcp.parameter_name = 'hostname'
        
            LEFT JOIN guacamole_connection gc
                ON gc.connection_id = s.asset_id   -- ✅ NEW
        
            -- OPTIONAL (only if needed)
            LEFT JOIN script_access_assets saa
                ON saa.asset_id = s.asset_id
                AND saa.script_id = s.script_id
        
            ${where}
        
            ORDER BY s.executed_at DESC
            LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, pageLimit, offset]
        );

        return {
            status: 200,
            success: true,
            data: dataRes.rows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit: pageLimit
            }
        };

    } catch (error) {
        console.error("Fetch Script Error:", error);
        return {
            status: 500,
            success: false,
            message: "Failed to fetch script data"
        };
    }
};

service.getScript = async ({
    page = 0,
    limit = 10,
    search,
    interval,
}) => {
    try {
        const currentPage = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 10, 100);
        const offset = currentPage * pageLimit;

        const conditions = [];
        const params = [];
        let idx = 1;

        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        if (interval && intervalMap[interval]) {
            conditions.push(`sm.created_at >= NOW() - ($${idx++})::interval`);
            params.push(intervalMap[interval]);
        }

        if (search) {
            conditions.push(`(
          sm.script_name ILIKE $${idx} OR 
          sm.type ILIKE $${idx} OR
          sm.username ILIKE $${idx}
        )`);
            params.push(`%${search}%`);
            idx++;
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // 🔹 Count total scripts
        const countRes = await query(
            `SELECT COUNT(*) FROM script_manager sm ${where}`,
            params
        );

        const totalRecords = parseInt(countRes.rows[0].count, 10);
        const totalPages = Math.ceil(totalRecords / pageLimit);

        // 🔹 Get data with execution count
        const dataRes = await query(
            `SELECT 
                sm.*, 
                COUNT(DISTINCT se.id) AS execution_count,
          
                JSON_AGG(
                  DISTINCT JSONB_BUILD_OBJECT(
                    'asset_id', gc.connection_id,
                    'asset_name', gc.connection_name
                  )
                ) FILTER (WHERE gc.connection_id IS NOT NULL) AS assets
          
             FROM script_manager sm
          
             LEFT JOIN script_execution se 
               ON se.script_id = sm.id
          
             LEFT JOIN script_access_assets saa
               ON saa.script_id = sm.id
          
             LEFT JOIN guacamole_connection gc
               ON gc.connection_id = saa.asset_id
          
             ${where}
          
             GROUP BY sm.id
             ORDER BY sm.created_at DESC
             LIMIT $${idx} OFFSET $${idx + 1}`,
            [...params, pageLimit, offset]
        );

        return {
            status: 200,
            success: true,
            data: dataRes.rows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage,
                limit: pageLimit,
            },
        };
    } catch (error) {
        console.error("Error in getScript:", error);
        return {
            status: 500,
            success: false,
            message: "Internal Server Error",
        };
    }
};

service.getCurrentAssets = async () => {
    try {
        const response = await query(script.CURRENT_ASSETS, []);
        const current_asset = parseInt(response.rows[0]?.current_asset || '0', 10);

        return {
            status: 200,
            success: true,
            message: 'Current assets count fetched successfully',
            data: { current_asset },
        };
    } catch (error) {
        console.error('Error fetching current assets count:', error);
        return {
            status: 500,
            success: false,
            message: `Failed to fetch current assets count: ${error.message}`,
        };
    }
};

service.getDashboardStats = async ({ interval } = {}) => {
    try {
        const intervalMap = { '1d': '1 day', '7d': '7 days', '30d': '30 days' };
        const hasInterval = interval && intervalMap[interval];
        const execTimeFilter = hasInterval
            ? `executed_at >= NOW() - INTERVAL '${intervalMap[interval]}'`
            : null;
        const scriptTimeFilter = hasInterval
            ? `created_at >= NOW() - INTERVAL '${intervalMap[interval]}'`
            : null;

        const execWhere = execTimeFilter ? `WHERE ${execTimeFilter}` : '';
        const execAnd = execTimeFilter ? `${execTimeFilter} AND` : '';
        const scriptWhere = scriptTimeFilter ? `WHERE ${scriptTimeFilter}` : '';

        const response = await query(
            `SELECT
                (SELECT COUNT(*) FROM script_manager ${scriptWhere}) AS total_scripts,
                (SELECT COUNT(*) FROM script_execution ${execWhere}) AS total_runs,
                (SELECT COUNT(*) FROM script_execution WHERE ${execAnd} status = 'success') AS success_runs,
                (SELECT COUNT(*) FROM script_execution WHERE ${execAnd} status = 'failed') AS failed_runs,
                (SELECT COUNT(DISTINCT asset_id) FROM script_execution ${execWhere}) AS total_assets`,
            []
        );

        return {
            status: 200,
            success: true,
            data: response.rows[0]
        };

    } catch (error) {
        console.error("Stats Error:", error);
        return {
            status: 500,
            success: false,
            message: "Failed to fetch dashboard stats"
        };
    }
};