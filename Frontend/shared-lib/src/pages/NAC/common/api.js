export const NAC_API = {
    NODE_LIST : '/v1/tbnac/nodes',
    DELETE_NODE : '/v1/tbnac/node',
    DOWNLOAD_NODES : '/v1/tbnac/downloadNodes',
    
    SWITCH_LIST : '/v1/tbnac/switches',
    DOWNLOAD_SWITCHES : '/v1/tbnac/downloadSwitches',
    SWITCH_GROUPS : '/v1/tbnac/switch_groups',
    DELETE_SWITCH : '/v1/tbnac/switch',
    
    USER_LIST : '/v1/tbnac/users-list',
    GET_USER : '/v1/tbnac/users-list',
    DELETE_USER: '/v1/tbnac/delete-user',
    DOWNLOAD_USERS: '/v1/tbnac/downloadUsers',

    AUDIT_LIST: '/v1/tbnac/audit-logs',
    AUTH_ACTIONS: '/v1/tbnac/authentication_sources_options/AD',
    SWITCH_BULK_EXPORT: '/v1/tbnac/bulk-import',
    ACTIVITY_LOGS: '/v1/tbnac/user_activity',
    DOWNLOAD_USER_ACTIVITY: '/v1/tbnac/downloadUserActivityLogs',

    AGENT_INFORMATION: '/v1/tbnac/agent_details',
    AGENT_COUNT: '/v1/tbnac/agent_count',
}