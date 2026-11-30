/** Read at call time — module-load snapshot was `null` before shell sets BACKEND_URL. */
export const getBackendBaseUrl = () => localStorage.getItem('BACKEND_URL') || '';
export const BACKEND_BASE_URL = getBackendBaseUrl();
export const PAM_TOOL_LUNA_URL = localStorage.getItem('PAM_LUNA_URL')

/** Encode username / id for URL path segments (#, $, %, etc.). */
export const encodePathSegment = (value) =>
    encodeURIComponent(String(value ?? '').trim());

/** URLSearchParams stringifies undefined as "undefined" — strip empty optional query params. */
const queryString = (base) => {
    const q = new URLSearchParams();
    Object.entries(base).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        if (value === 'undefined' || value === 'null') return;
        q.set(key, String(value));
    });
    const s = q.toString();
    return s ? `?${s}` : '';
};

const iamListPath = (resource, pageOrQuery = 0, limit, search) => {
    const query = pageOrQuery && typeof pageOrQuery === 'object'
        ? pageOrQuery
        : { page: pageOrQuery, limit, search };
    return `/v1/tbpam/${resource}${queryString(query)}`;
};

export const PAM_BACKEND_API = {
    ACCOUNT_DATA: `/v1/tbpam/account-data`,
    ORG_ROLES: `/v1/tbpam/system-roles`,
    GET_AUTH_TOKEN: `/v1/tbpam/get-auth-token`,
    HISTORICAL_SESSIONS: `/v1/tbpam/historical-sessions`,
    ONLINE_SESSIONS: `/v1/tbpam/online-sessions/`,
    FILE_TRANSFERS: `/v1/tbpam/users-file-transfer/`,
    KILL_SESSION: `/v1/tbpam/terminal/tasks/kill-session/`,
    TOGGLE_LOCK_SESSION: `/v1/tbpam/terminal/tasks/toggle-lock-session/`,
    EDIT_ASSET_PERMISSION: (asset_permission_id) => `/v1/tbpam/asset_permission/${asset_permission_id}`,
    ASSET_PLATFORM: `/v1/tbpam/connections`,
    ASSET_PERMISSIONS_SPECIFIED_ACCOUNTS: `/v1/tbpam/asset_permission/specified-accounts/`,
    NODES: `/v1/tbpam/nodes`,
    CREATE_ACCOUNT: `/v1/tbpam/general-account`,
    ASSETS_LIST: `/v1/tbpam/assets_list`,
    USERS_ASSET_ACTIVITY: `/v1/tbpam/users-asset-activity`,
    REAL_TIME_COUNT: `/v1/tbpam/real-time-count`,
    ASSET_TYPE_PROPORTION: `/v1/tbpam/asset-type-proportion`,
    LOGIN_USER_RANKING: `/v1/tbpam/login-user-ranking`,
    LOGIN_ASSET_RANKING: `/v1/tbpam/login-asset-ranking`,
    AUDIT_STATUS: `/v1/tbpam/log-count`,
    COMMAND_COUNT: `/v1/tbpam/command-count`,
    EXECUTION_COUNT: `/v1/tbpam/execution-count`,
    // Permission catalog on the tb-pam backend — read-only. The catalog is
    // seeded from the CyberSIO identity service on every backend restart.
    PERMISSIONS: `/v1/tbpam/permissions`,
    SESSION_ME: `/v1/tbpam/session/me`,
    // Identity service on BACKEND_URL. List helpers take { page, limit, search, status } or (page, limit, search).
    // The permission catalog itself is read-only in tbPAM — it is served by the
    // backend (PAM_BACKEND_API.PERMISSIONS); only role assignment reads it live.
    IAM_PERMISSIONS_LIST: (pageOrQuery = 0, limit, search) =>
        iamListPath('identity-permissions', pageOrQuery, limit, search),
    IAM_PERMISSION_META_PRODUCTS: `/v1/tbpam/permissions/meta/products`,
    IAM_PERMISSION_META_ACTIONS: `/v1/tbpam/permissions/meta/actions`,
    IAM_ROLES: `/v1/tbpam/roles`,
    IAM_ROLES_LIST: (pageOrQuery = 0, limit, search) =>
        iamListPath('roles', pageOrQuery, limit, search),
    IAM_ROLE: (id) => `/v1/tbpam/roles/${encodePathSegment(id)}`,
    IAM_PROFILES: `/v1/tbpam/profiles`,
    IAM_PROFILES_LIST: (pageOrQuery = 0, limit, search) =>
        iamListPath('profiles', pageOrQuery, limit, search),
    IAM_PROFILE: (id) => `/v1/tbpam/profiles/${encodePathSegment(id)}`,
    IAM_USERS_LIST: (pageOrQuery = 0, limit, search) =>
        iamListPath('identity-users', pageOrQuery, limit, search),
    IAM_USER: (id) => `/v1/tbpam/identity-users/${encodePathSegment(id)}`,
    SYNC_CORE_PERMISSIONS: `/v1/tbpam/core-permissions/sync`,
    USERS: `/v1/tbpam/users`,
    SEARCH_USERS: (page, limit, search = "") =>
        `/v1/tbpam/users?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
    DELETE_USER: (user_id) => `/v1/tbpam/users/${encodePathSegment(user_id)}`,
    CREATE_USER: `/v1/tbpam/users`,
    ACCEPT_TERMS_AND_CONDITIONS: `/v1/tbpam/profile`,
    EDIT_USER: (user_id) => `/v1/tbpam/users/${encodePathSegment(user_id)}`,
    GROUPS: `/v1/tbpam/groups`,
    SEARCH_GROUPS: (page, limit, search = '') =>
        `/v1/tbpam/groups?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
    CREATE_GROUP: `/v1/tbpam/groups`,
    GROUPS_SYSTEM_PERMISSIONS: (group_id) => `/v1/tbpam/groups/permissions/${group_id}`,
    ADD_MEMBER_GROUPS: (group_id) => `/v1/tbpam/groups/userGroups/${group_id}`,
    ADD_MEMBER_USERS: (user_id) => `/v1/tbpam/groups/memberUsers/${user_id}`,
    EDIT_GROUP: (group_id) => `/v1/tbpam/groups/${group_id}`,
    DELETE_GROUP: (id) => `/v1/tbpam/groups/${id}`,
    HOSTS: `/v1/tbpam/hosts`,
    DELETE_HOST: (uuid) => `/v1/tbpam/connections/${uuid}`,
    EDIT_HOST: (host_id) => `/v1/tbpam/connections/${host_id}`,
    DEVICES: `/v1/tbpam/devices`,
    DELETE_DEVICE: `/v1/tbpam/device`,
    EDIT_DEVICE: (device_id) => `/v1/tbpam/device/${device_id}`,
    DATABASES: `/v1/tbpam/databases`,
    EDIT_DB: (db_id) => `/v1/tbpam/database/${db_id}`,
    DELETE_DB: `/v1/tbpam/database`,
    CLOUDS: `/v1/tbpam/clouds`,
    DELETE_CLOUD: `/v1/tbpam/cloud`,
    EDIT_CLOUD: (cloud_id) => `/v1/tbpam/cloud/${cloud_id}`,
    WEBS: `/v1/tbpam/webs`,
        DELETE_WEB: `/v1/tbpam/web`,
    EDIT_WEB: (web_id) => `/v1/tbpam/web/${web_id}`,
    ACCOUNTS: `/v1/tbpam/general-accounts`,
    DELETE_ACCOUNT: `/v1/tbpam/general-account`,
    EDIT_ACCOUNT: (account_id) => `/v1/tbpam/general-account/${account_id}`,
    ASSET_PERMISSIONS: `/v1/tbpam/asset_permissions`,
    CREATE_ASSET_PERMISSION: `/v1/tbpam/asset_permission`,
    DELETE_ASSET_PERMISSION: `/v1/tbpam/asset_permission`,
    CREATE_COMMAND_FILTER: `/v1/tbpam/command_filter`,
    EDIT_COMMAND_FILTER: (command_filter_id) => `/v1/tbpam/command_filter/${command_filter_id}`,
    COMMAND_FILTERS: `/v1/tbpam/command_filters`,
    DELETE_COMMAND_ACL: `/v1/tbpam/command_filter`,
    EDIT_COMMAND_ACL: (command_acl_id) => `/v1/tbpam/update_command_filter/${command_acl_id}`,
    CREATE_COMMAND_GROUP: `/v1/tbpam/command_group`,
    COMMAND_GROUPS: `/v1/tbpam/command-groups`,
    DELETE_COMMAND_GROUP: (command_group_id) => `/v1/tbpam/command-groups/${command_group_id}`,
    EDIT_COMMAND_GROUP: (command_group_id) => `/v1/tbpam/command-groups/${command_group_id}`,
    WORKBENCHASSET: `/v1/tbpam/tree`,
    WORKBENCH: `/v1/tbpam/workbench/assets`,
    USER_PERMISSIONS: (user) => `/v1/tbpam/users/permission/${encodePathSegment(user)}`,
    USER_SYSTEM_PERMISSIONS: (user) =>
        `/v1/tbpam/users/${encodePathSegment(user)}/permissions`,
    USER_GROUPS: (user) => `/v1/tbpam/users/groups/${encodePathSegment(user)}`,
    ACTIVE_CONNECTIONS: `/v1/tbpam/activeConnections`,
    HISTORY_CONNECTIONS: `/v1/tbpam/historyConnections`,
    EXPORT_HISTORY_CONNECTIONS: `/v1/tbpam/history-connections-export`,
    CHART_DATA: `/v1/tbpam/dashboard-cards`,
    CONNECTION_TRENDS_BY_PROTOCOL: `/v1/tbpam/dashboard/connection-trends-by-protocol`,
    LOGIN_ATTEMPTS_WEEKLY: `/v1/tbpam/dashboard/login-attempts-weekly`,

    CREATE_CONNECTION: `/v1/tbpam/connections`,
    SEARCH_CONNECTIONS: (page, limit, search = "") =>
        `/v1/tbpam/connections?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
    LOGS_DASHBOARD: `/v1/tbpam/dashboard-kpi`,
    CONNECTION_VAULT: (id, protocol) => {
        const params = new URLSearchParams();
        if (protocol != null && protocol !== "" && protocol !== "undefined") {
            params.set("protocol", protocol);
        }
        const query = params.toString();
        return `/v1/tbpam/connection/vault/${id}${query ? `?${query}` : ""}`;
    },
    RESOLVE_CORE_URL: `/v1/tbpam/resolve-core-url`,
    EXPORT_FILE_TRANSFER_LOGS: `/v1/tbpam/file-transfers/download`,
    EXPORT_LOGIN_LOGS: `/v1/tbpam/login-logs/download`,
    EXPORT_OPERATE_LOGS: `/v1/tbpam/audits/operate-logs/download`,
    HA_STATUS: `/v1/tbpam/vault/ha-status`,
    HEALTH_STATUS: `/v1/tbpam/vault/health-status`,
    COMMAND_ACL_POLICIES: `/v1/tbpam/acl-policies`,
    AUTHENTICATION_METHODS: `/v1/tbpam/vault/authentication-method`,
    DELETE_CONNECTION: `/v1/tbpam/kill-connection`,
    UPDATE_ACL_POLICIES: (name) => `/v1/tbpam/vault/acl-policies/${name}`,
    DELETE_ACL_POLICIES: (policy_name) => `/v1/tbpam/vault/acl-policies/${policy_name}`,
    DELETE_ACL_POLICY: (policy_name) => `/v1/tbpam/acl-policies/${policy_name}`,
    DELETE_AUTHENTICATION_METHODS: (type) => `/v1/tbpam/vault/authentication-method/${type}`,
    ACL_POLICIES: `/v1/tbpam/vault/acl-policies`,
    CREATE_ACL_POLICIES: (name) => `/v1/tbpam/vault/acl-policies/${name}`,
    CREATE_ACL_POLICY: `/v1/tbpam/acl-policies`,
    VIEW_POLICY: (name) => `/v1/tbpam/vault/acl-policies/${name}`,
    CREATE_SECRET_ENGINE: `/v1/tbpam/vault/secret-engine`,
    SYSLOG_CONFIGURE: `/v1/tbpam/syslog/configure`,
    SYSLOG_CONFIGURATION: `/v1/tbpam/syslog/configuration`,
    AD_CONFIGURATION: `/v1/tbpam/ad-configuration`,
    AD_CONFIGURATION_BY_ID: (id) => `/v1/tbpam/ad-configuration/${id}`,
    SCANNERS: `/v1/tbpam/scanners`,
    SCANNER_BY_ID: (id) => `/v1/tbpam/scanners/${id}`,
    SCANNER_HEALTH_CHECK: (id) => `/v1/tbpam/scanners/${id}/health-check`,
    SCANNER_CHECK_ENDPOINT: `/v1/tbpam/scanners/check-endpoint`,
    FILE_SCAN_EVENTS: (page = 1, limit = 20, params = {}) => {
        const q = new URLSearchParams({ page, limit, ...params });
        return `/v1/tbpam/file-scan-events?${q.toString()}`;
    },
    FILE_SCAN_EVENT_STATS: `/v1/tbpam/file-scan-events/stats`,
    FILE_SCAN_EVENTS_EXPORT: `/v1/tbpam/file-scan-events/export`,
    FILE_SCAN_EVENT_REVIEW: (id) => `/v1/tbpam/file-scan-events/${id}/review`,
    DIRECT_ACCESS_CONFIG: `/v1/tbpam/direct-access/config`,
    DIRECT_ACCESS_SUMMARY: `/v1/tbpam/direct-access/summary`,
    DIRECT_ACCESS_FINDINGS: (page = 1, limit = 20, params = {}) =>
        `/v1/tbpam/direct-access/findings${queryString({ page, limit, ...params })}`,
    DIRECT_ACCESS_FINDING: (id) => `/v1/tbpam/direct-access/findings/${id}`,
    DIRECT_ACCESS_TARGETS: `/v1/tbpam/direct-access/targets`,
    DIRECT_ACCESS_SSH_ASSETS: (params = {}) =>
        `/v1/tbpam/direct-access/ssh-assets${queryString({ limit: 80, ...params })}`,
    DIRECT_ACCESS_RDP_ASSETS: (params = {}) =>
        `/v1/tbpam/direct-access/rdp-assets${queryString({ limit: 80, ...params })}`,
    DIRECT_ACCESS_TARGET: (connectionId) => `/v1/tbpam/direct-access/targets/${connectionId}`,
    DIRECT_ACCESS_RUN: (params = {}) =>
        `/v1/tbpam/direct-access/run${queryString({ ...params })}`,
    DIRECT_ACCESS_COLLECT_TARGET: (connectionId) =>
        `/v1/tbpam/direct-access/targets/${connectionId}/collect`,
    DIRECT_ACCESS_RUNS: (limit = 20) => `/v1/tbpam/direct-access/runs?limit=${limit}`,
    DIRECT_ACCESS_EVENTS: (page = 1, limit = 20, params = {}) =>
        `/v1/tbpam/direct-access/events${queryString({ page, limit, ...params })}`,
    DIRECT_ACCESS_EVENT: (id) => `/v1/tbpam/direct-access/events/${id}`,
    DIRECT_ACCESS_REPROCESS_CORRELATION: `/v1/tbpam/direct-access/events/reprocess-correlation`,
    EMAIL_SETUP: `/v1/tbpam/notifications/email-setup`,
    SECRET_ENGINE: `/v1/tbpam/vault/secret-engine`,
    CREATE_SECRET_ENGINE: (engine_name) => `/v1/tbpam/vault/secret-engine/${engine_name}`,
    DELETE_SECRET_ENGINE: (engine_name) => `/v1/tbpam/vault/secret-engine/${engine_name}`,
    VAULT_STATS: `/v1/tbpam/vault/get-dashboard-data`,
    VAULT_SECRETS: (path) => `/v1/tbpam/vault/${path}`,
    VAULT_SECRET_METADATA: (secret, path, secretPath) => `/v1/tbpam/vault/${secret}/${path}/${secretPath}`,
    VAULT_SECRET_DELETE: (secret, path, secretPath) => `/v1/tbpam/vault/${secret}/${path}${secretPath}`,
    AUDIT_LOGS: (search, limit, page, timeRange) =>
        `/v1/tbpam/login-logs?search=${encodeURIComponent(search || '')}&limit=${limit}&page=${page}&interval=${encodeURIComponent(timeRange || '')}`,
    GET_CONNECTION: (username, connectionId) => `/v1/tbpam/get-connection-info?username=${username}&connectionId=${connectionId}`,
    LIVE_MONITORING: (sessionId) => `/v1/tbpam/monitoring-key/${sessionId}`,
    LOGIN_LOGS_DATA: `/v1/tbpam/login-logs-stats`,
    LOGIN_LOGS_INTERVAL: `/v1/tbpam/login-logs-by-interval`,
    CREATE_SECRET: (secret, path) => `/v1/tbpam/vault/${secret}/${path}`,
    CREATE_COMMAND_GROUP: `/v1/tbpam/command-groups`,
    COMMAND_AUDIT_LOGS: `/v1/tbpam/command-logs`,
    COMMAND_AUDIT_LOGS_WITH_TYPE: (type) => `/v1/tbpam/command-logs?type=${type}`,
    SYNC_COMMAND_LOGS: `/v1/tbpam/command-logs/sync`,
    EXPORT_COMMAND_AUDIT_LOGS: `/v1/tbpam/command-monitoring-export`,
    COMMAND_DASHBOARD_DATA: `/v1/tbpam/command-acl-dashboard-data`,
    UPDATE_ACL_POLICY: (policy_name) => `/v1/tbpam/acl-policies/${policy_name}`,
    AUDIT_SETTINGS: `/v1/tbpam/auth-mode-switching`,
    AUDIT_MODE_SWITCHING: `/v1/tbpam/auth-mode-switching`,
    IP_MONITORING_CREATE: `/v1/tbpam/ip-reputation`,
    IP_REPUTATION_LIST: (page = 0, limit = 10, search = "", reputation = "", source = "") =>
        `/v1/tbpam/ip-reputation?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&reputation=${encodeURIComponent(reputation)}&source=${encodeURIComponent(source)}`,
    IP_MONITORING_EDIT: (id) => `/v1/tbpam/ip-reputation/${id}`,
    IP_MONITORING_DELETE: (id) => `/v1/tbpam/ip-reputation/${id}`,
    THREAT_LOGS: (page = 0, limit = 10, search = "", interval = "") => {
        const pageNumber =
            typeof page === "object"
                ? page.page ?? page.current ?? 0
                : page;

        const pageLimit =
            typeof page === "object"
                ? page.limit ?? page.pageSize ?? limit
                : limit;

        return `/v1/tbpam/threat/logs?page=${pageNumber}&limit=${pageLimit}&search=${encodeURIComponent(search)}${interval ? `&interval=${encodeURIComponent(interval)}` : ""
            }`;
    }, THREAT_LOGS_EXPORT: `/v1/tbpam/threat/logs/export`,
    GROUP_PERMISSIONS: (identifier) => `/v1/tbpam/groups/userGroups/${identifier}`,
    NOTIFICATION_RULES: `/v1/tbpam/notifications/rules`,
    NOTIFICATION_RULE: (id) => `/v1/tbpam/notifications/rules/${id}`,
    SFTP_FILE_LOGS: `/v1/tbpam/sftp-file-logs`,
    SFTP_FILE_LOGS_STATS: `/v1/tbpam/sftp-file-logs/stats`,
    EXPORT_SFTP: `/v1/tbpam/sftp-export`,
    DISCOVER_ACCOUNTS: `/v1/tbpam/account-discovery/accounts`,
    EXECUTION_HISTORY: `/v1/tbpam/account-discovery/execution-history`,
    HSM_DASHBOARD_METRICS: `/v1/tbpam/vault/hsm-dashboard-metrics`,
    NOTIFICATION_HSM_EVENTS: `/v1/tbpam/notifications/events/hsm_events`,
    NOTIFICATION_ADMIN_EVENTS: `/v1/tbpam/notifications/events/admin_activity`,
    ASSET_STREAM_EVENTS: `/v1/tbpam/account-discovery/stream`,

    // Reports
    REPORTS_GENERATE: `/v1/tbpam/reports/generate`,
    REPORTS_STATS: `/v1/tbpam/reports/stats`,
    REPORTS_HISTORY: `/v1/tbpam/reports/history`,
    REPORTS_SCHEDULES: `/v1/tbpam/reports/schedules`,
    REPORTS_SCHEDULE: (id) => `/v1/tbpam/reports/schedules/${id}`,
    REPORTS_SCHEDULE_TOGGLE: (id) => `/v1/tbpam/reports/schedules/${id}/toggle`,

    // Scripts
    CREATE_SCRIPT: `/v1/tbpam/script/create`,
    GET_SCRIPT: `/v1/tbpam/script`,
    UPDATE_SCRIPT: (id) => `/v1/tbpam/script/update/${id}`,
    DELETE_SCRIPT: (id) => `/v1/tbpam/script/delete/${id}`,
    SCRIPT_DASH: `/v1/tbpam/script/dashboard`,
    SCRIPT_HISTORY: `/v1/tbpam/script/history`,
    RUN_SCRIPT: (id) => `/v1/tbpam/script/run/${id}`,
    PASSWORD_POLICY: `/v1/tbpam/password`,
    PASSWORD_POLICY_SAVE: `/v1/tbpam/password/save`,

    // Asset access requests
    ASSET_REQUESTS: `/v1/tbpam/asset-requests`,
    ASSET_REQUESTS_MINE_ENDPOINT: `/v1/tbpam/asset-requests/mine`,
    ASSET_REQUESTS_MINE: (page = 0, limit = 100, search = '', status = '', priority = '') =>
        `/v1/tbpam/asset-requests/mine?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&priority=${encodeURIComponent(priority)}`,
    ASSET_REQUESTS_COMMAND: `/v1/tbpam/my-command-requests`,
    CREATE_ASSET_REQUESTS_COMMAND: `/v1/tbpam/command-requests/`,
    COMMAND_REQUEST_RESTRICTION_CHECK: `/v1/tbpam/command-requests/restriction/check`,
    COMMAND_REQUEST_STATUS: (id) => `/v1/tbpam/command-requests/${id}/status`,
    COMMAND_REQUEST_DELETE: (id) => `/v1/tbpam/command-requests/${id}`,
    COMMAND_REQUEST_EDIT: (id) => `/v1/tbpam/edit/command-requests/${id}`,
    ASSET_REQUESTS_STATS: `/v1/tbpam/asset-requests/stats`,
    ASSET_REQUESTS_LIST: (page = 0, limit = 10, search = '', status = '', priority = '', username = '') =>
        `/v1/tbpam/asset-requests?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&priority=${encodeURIComponent(priority)}&username=${encodeURIComponent(username)}`,
    ASSET_REQUEST_BY_ID: (id) => `/v1/tbpam/asset-requests/${id}`,
    ASSET_REQUEST_STATUS: (id) => `/v1/tbpam/asset-requests/${id}/status`,
    ASSET_REQUEST_ACCESS_CHECK: (assetId) =>
        `/v1/tbpam/asset-requests/access/check?asset_id=${encodeURIComponent(assetId)}`,
    ASSET_REQUEST_ASSETS_ENDPOINT: `/v1/tbpam/workbench/assets`,
    ASSET_REQUEST_ASSETS: (page = 0, limit = 10, search = '') =>
        `/v1/tbpam/workbench/assets?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
    COMMAND_REQUEST_LOGS_ENDPOINT: `/v1/tbpam/command/all-requests`,
    COMMAND_REQUEST_LOGS: (page = 0, limit = 10, search = '', status = '') =>
        `/v1/tbpam/command/all-requests?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`,
    ASSET_REQUEST_LOGS_ENDPOINT: `/v1/tbpam/asset-requests/logs`,
    ASSET_REQUEST_LOGS: (page = 0, limit = 10, search = '', requestId = '', status = '') =>
        `/v1/tbpam/asset-requests/logs?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}&request_id=${encodeURIComponent(requestId)}&status=${encodeURIComponent(status)}`,
    WORKBENCH_ASSETS: (page = 0, limit = 10, search = '', filters = {}) => {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(limit),
            search: search || '',
        });
        if (filters.protocol) params.set('protocol', filters.protocol);
        if (filters.auth_mode) params.set('auth_mode', filters.auth_mode);
        if (filters.eligibility) params.set('eligibility', filters.eligibility);
        if (filters.user_scoped) params.set('user_scoped', 'true');
        return `/v1/tbpam/workbench/assets?${params.toString()}`;
    },

    // Security dashboard
    SECURITY_DASHBOARD_OVERVIEW: `/v1/tbpam/security/dashboard/overview`,

    // Anomaly configuration
    ANOMALY_CONFIG_LIST: `/v1/tbpam/security/anomaly-config`,
    ANOMALY_CONFIG_BY_TYPE: (type) => `/v1/tbpam/security/anomaly-config/${encodeURIComponent(type)}`,
    ANOMALY_CONFIG_RESET: (type) => `/v1/tbpam/security/anomaly-config/${encodeURIComponent(type)}/reset`,

    // Anomaly triage
    ANOMALY_STATS: `/v1/tbpam/security/anomalies/stats`,
    ANOMALIES_LIST: `/v1/tbpam/security/anomalies`,
    EXPORT_ANOMALIES: `/v1/tbpam/security/anomalies/export`,
    ANOMALY_BY_ID: (id) => `/v1/tbpam/security/anomalies/${id}`,

    // Active privileged sessions
    SECURITY_SESSION_STATS: `/v1/tbpam/security/sessions/stats`,
    SECURITY_SESSIONS_LIST: `/v1/tbpam/security/sessions`,

    // Privileged users
    SECURITY_USER_STATS: `/v1/tbpam/security/users/stats`,
    SECURITY_USERS_LIST: `/v1/tbpam/security/users`,
    SECURITY_USER_BY_ID: (id) => `/v1/tbpam/security/users/${id}`,
}