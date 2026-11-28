import { decodeEnvSecret } from '../helpers/envSecret.js';

export const TBPAM_BASE_URL = process.env.TBPAM_BASE_URL || 'https://192.168.0.184';

/**
 * Normalize .env string values: trim whitespace and strip surrounding quotes.
 */
const parseEnvString = (value, defaultValue) => {
    if (value == null || value === '') {
        return defaultValue;
    }

    let normalized = String(value).trim();
    if (
        (normalized.startsWith("'") && normalized.endsWith("'"))
        || (normalized.startsWith('"') && normalized.endsWith('"'))
    ) {
        normalized = normalized.slice(1, -1).trim();
    }

    return normalized || defaultValue;
};

/**
 * Comma-separated or JSON list of Guacamole core base URLs.
 * Example: http://core1:8080/tbPAM,http://core2:8080/tbPAM
 * Falls back to TBPAM_BASE_URL when unset (see src/config/coreUrls.js).
 */
export const TBPAM_CORE_URLS = process.env.TBPAM_CORE_URLS || '';

/** Hash-route suffix appended to the core base URL for client sessions (from DB). */
export const TBPAM_CORE_CLIENT_PATH = parseEnvString(
    process.env.TBPAM_CORE_CLIENT_PATH,
    '/#/client/',
);

/** Hash-route suffix appended to the same core base URL for recording settings. */
export const TBPAM_RECORDING_PATH = parseEnvString(
    process.env.TBPAM_RECORDING_PATH,
    '/#/settings/postgresql/recording/',
);

export const JIRA_BASE_URL = process.env.JIRA_BASE_URL || 'https://techbridgesprints.atlassian.net';
export const JIRA_USERNAME = process.env.JIRA_USERNAME || 'shashwat.dwivedi@tech-bridge.biz';
export const JIRA_AUTH_TOKEN = process.env.JIRA_AUTH_TOKEN || '';

export const JIRA_API = {
    GET_ISSUE: (issueKey) => `/rest/api/3/issue/${issueKey}`,
};
export const NET_BASE_URL = process.env.NET_BASE_URL || 'http://192.168.0.184:19999';
export const TBPAM_VAULT_BASE_URL = process.env.TBPAM_VAULT_BASE_URL || 'http://192.168.0.184:8000';

export const X_API_KEY_TOKEN = process.env.X_API_KEY
export const X_VAULT_TOKEN = decodeEnvSecret(process.env.X_VAULT_TOKEN)

export const HASHICORP_VAULT_BASE_URL = `${process.env.TBPAM_VAULT_BASE_URL}/v1/` || 'http://192.168.0.166:8200/v1/';

export const VAULT_API = {
    GET_HA_STATUS: 'sys/leader',
    GET_HEALTH_STATUS: 'sys/health',
    GET_SECRET_ENGINE: 'sys/mounts',
    CREATE_SECRET_ENGINE: (path) => `sys/mounts/${path}`,
    DELETE_SECRET_ENGINE: (path) => `sys/mounts/${path}`,
    GET_AUTHENTICATION_METHOD: 'sys/internal/ui/mounts',
    GET_ACL_POLICIES: `sys/policies/acl/?list=true`,
    GET_ACL_POLICY: (policyName) => `sys/policies/acl/${policyName}`,
    CREATE_ACL_POLICY: (policyName) => `sys/policies/acl/${policyName}`,
    DELETE_ACL_POLICY: (policyName) => `sys/policies/acl/${policyName}`,
    ENABLE_AUTH_METHOD: (path) => `sys/auth/${path}`,
    DISABLE_AUTH_METHOD: (path) => `sys/auth/${path}`,
    TUNE_AUTH_METHOD: (path) => `sys/auth/${path}/tune`,
    // Secret metadata endpoints
    LIST_SECRETS_ROOT: (secret) => `${secret}/metadata/?list=true`,


    LIST_SECRETS_BY_PATH: (secret, path) => `${secret}/metadata/${path}?list=true`,
    GET_SECRET_DATA_KEYS: (secret, path) => `${secret}/data/${path}`,

    // Combined API for path level - returns both metadata and data
    GET_COMBINED_SECRET_BY_PATH: {
        METADATA: (secret, path) => `${secret}/metadata/${path}`,
        DATA: (secret, path) => `${secret}/data/${path}`
    },
    
    GET_SECRET_METADATA_BY_SECRET_PATH: (secret, path, secretPath) => `${secret}/metadata/${path}/${secretPath}`,
    GET_SECRET_KEYS_BY_SECRET_PATH: (secret, path, secretPath) => `${secret}/data/${path}/${secretPath}`,
    
    // Combined API for secretPath level - returns both metadata and data
    GET_COMBINED_SECRET_BY_SECRET_PATH: {
        METADATA: (secret, path, secretPath) => `${secret}/metadata/${path}/${secretPath}`,
        DATA: (secret, path, secretPath) => `${secret}/data/${path}/${secretPath}`
    },
    
    CREATE_SECRET: (secret, path) => `${secret}/data/${path}`,
    DELETE_SECRET_METADATA: (secret, path) => `${secret}/metadata/${path}`,
    
}

const encodeUserPathSegment = (id) =>
    encodeURIComponent(String(id ?? '').trim());

export const BACKEND_API = {
    GET_TOKENS: '/api/tokens',
    LOG_OUT: '/api/session',
    /** HEAD /api/session/ — 204 valid, 401 unauthorized, 403 missing token */
    SESSION_VALIDATE: '/api/session/',
    SELF: '/api/session/data/postgresql/self',

    NET_DATA_URL: '/api/v1/data',
    GET_LOGIN_LOGS: '/api/session/data/postgresql/history/connections?order=-startDate',

    GET_TREE: '/api/session/data/postgresql/connectionGroups/ROOT/tree',
    GET_HISTORY_CONNECTIONS: (search_query) => `/api/session/data/postgresql/history/connections?order=-startDate&contains=${encodeURIComponent(search_query || '')}`,
    
    USER_GROUP_UPDATE: (group_id) => `/api/session/data/postgresql/userGroups/${group_id}`,
    USER_GROUP_PERMISSION: (group_id) => `/api/session/data/postgresql/userGroups/${group_id}/permissions`,
    USER_GROUPS_PATCH: (group_id) => `/api/session/data/postgresql/userGroups/${group_id}/userGroups`,
    USER_GROUPS_MEMBERS: (group_id)=> `/api/session/data/postgresql/userGroups/${group_id}/memberUsers`,
    USER_GROUP_MEMBER_GROUPS: (group_id) => `/api/session/data/postgresql/userGroups/${group_id}/memberUserGroups` ,

    CONNECTIONS: '/api/session/data/postgresql/connections',
    ACTIVE_CONNECTIONS: '/api/session/data/postgresql/activeConnections',
    GET_USERS: '/api/session/data/postgresql/users',
    GET_LDAP_USERS: '/api/session/data/ldap/users',
    LDAP_USER_DETAIL: (id) => `/api/session/data/ldap/users/${encodeUserPathSegment(id)}`,
    UPDATE_USER: (id) => `/api/session/data/postgresql/users/${encodeUserPathSegment(id)}`,
    USER_DETAIL: (id) => `/api/session/data/postgresql/users/${encodeUserPathSegment(id)}`,
    USER_PERMISSIONS: (id) =>
        `/api/session/data/postgresql/users/${encodeUserPathSegment(id)}/permissions`,
    USER_EFFECTIVE_PERMISSIONS: (id) => `/api/session/data/postgresql/self/effectivePermissions`,
    USER_USER_GROUPS: (id) =>
        `/api/session/data/postgresql/users/${encodeUserPathSegment(id)}/userGroups`,


    GET_GROUPS: '/api/session/data/postgresql/userGroups',
    CONNECTION_GROUPS: '/api/session/data/postgresql/connectionGroups',
    CONNECTION_ID: (id) => `/api/session/data/postgresql/connections/${id}`,
    CONNECTION_ID_PARAMETERS: (id) => `/api/session/data/postgresql/connections/${id}/parameters`,
    CONNECTION_ID_HISTORY: (id) => `/api/session/data/postgresql/connections/${id}/history`,

    // CONNECTION_VAULT_IP: (ip, protocol) => `/linux-creds?ip=${ip}`,
    CONNECTION_VAULT_IP: (ip, protocol) => `/${protocol}-creds?ip=${ip}`,
    CONNECTION_VAULT_RDP_DOMAIN: (ip) => `/rdp-domain-creds?ip=${ip}`,

    ASSIGN_CONNECTION_TO_USER: (userId) =>
        `/api/session/data/postgresql/users/${encodeUserPathSegment(userId)}/permissions`,
    ASSIGN_USER_GROUPS: (userId) =>
        `/api/session/data/postgresql/users/${encodeUserPathSegment(userId)}/userGroups`,
    
    // Sharing Profiles
    SHARING_PROFILES: '/api/session/data/postgresql/sharingProfiles',
    SHARING_PROFILE_ID: (id) => `/api/session/data/postgresql/sharingProfiles/${id}`,
    
    // Active Connection Sharing Profiles & Credentials
    ACTIVE_CONNECTION_SHARING_PROFILES: (sessionId) => `/api/session/tunnels/${sessionId}/activeConnection/connection/sharingProfiles`,
    ACTIVE_CONNECTION_SHARING_CREDENTIALS: (sessionId, identifier) => `/api/session/tunnels/${sessionId}/activeConnection/sharingCredentials/${identifier}`,

    // Vault endpoints
    GET_HA_STATUS: VAULT_API.GET_HA_STATUS,
    GET_HEALTH_STATUS: VAULT_API.GET_HEALTH_STATUS,
    GET_SECRET_ENGINE: VAULT_API.GET_SECRET_ENGINE,
    CREATE_SECRET_ENGINE: VAULT_API.CREATE_SECRET_ENGINE,
    DELETE_SECRET_ENGINE: VAULT_API.DELETE_SECRET_ENGINE,
    GET_AUTHENTICATION_METHOD: VAULT_API.GET_AUTHENTICATION_METHOD,
    GET_ACL_POLICIES: VAULT_API.GET_ACL_POLICIES,
    GET_ACL_POLICY: VAULT_API.GET_ACL_POLICY,
    CREATE_ACL_POLICY: VAULT_API.CREATE_ACL_POLICY,
    DELETE_ACL_POLICY: VAULT_API.DELETE_ACL_POLICY,
    ENABLE_AUTH_METHOD: VAULT_API.ENABLE_AUTH_METHOD,
    DISABLE_AUTH_METHOD: VAULT_API.DISABLE_AUTH_METHOD,
    TUNE_AUTH_METHOD: VAULT_API.TUNE_AUTH_METHOD,
    LIST_SECRETS_ROOT: VAULT_API.LIST_SECRETS_ROOT,
    LIST_SECRETS_BY_PATH: VAULT_API.LIST_SECRETS_BY_PATH,
    GET_SECRET_METADATA: VAULT_API.GET_SECRET_METADATA,
    CREATE_SECRET: VAULT_API.CREATE_SECRET,
    DELETE_SECRET_METADATA: VAULT_API.DELETE_SECRET_METADATA,
    GET_SECRET_METADATA_KEYS: VAULT_API.GET_SECRET_METADATA_KEYS,
    GET_SECRET_METADATA_KEYS_BY_PATH: VAULT_API.GET_SECRET_METADATA_KEYS_BY_PATH,
    
    // Combined APIs
    GET_COMBINED_SECRET_BY_PATH: VAULT_API.GET_COMBINED_SECRET_BY_PATH,
    GET_COMBINED_SECRET_BY_SECRET_PATH: VAULT_API.GET_COMBINED_SECRET_BY_SECRET_PATH,
};