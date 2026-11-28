import {
  buildExportResponse,
  docsPublicSecurity,
  intervalQuery,
  limitQuery,
  openApiJsonResponse,
  openApiPathParameter,
  openApiQueryParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
  xApiKeySecurity,
} from '../common.js';

export const monitoringSwaggerDocs = {
  tags: [
    {
      name: 'Login Logs',
      description:
        'Backend-maintained login, API, threat, and SFTP audit datasets.',
    },
    {
      name: 'Syslog',
      description: 'Syslog configuration persisted by the backend and applied over SSH.',
    },
    {
      name: 'AD Configuration',
      description:
        'Active Directory / LDAP configuration persisted by the backend and applied to guacamole.properties over SSH.',
    },
    {
      name: 'Command Monitoring',
      description:
        'Command monitoring, command groups, ACL policies, and command-log reporting.',
    },
    {
      name: 'Authentication Mode',
      description: 'Credential mode configuration for assets stored by backend automation.',
    },
    {
      name: 'Threat Intelligence',
      description: 'Threat intelligence and IP reputation datasets stored in the backend.',
    },
    {
      name: 'Password Policy',
      description: 'Password policy read/write flows managed by backend automation.',
    },
  ],
  schemas: {
    SyslogConfigurationRequest: {
      type: 'object',
      required: ['syslogName', 'protocol', 'host', 'port', 'format'],
      properties: {
        syslogName: { type: 'string', example: 'main-syslog' },
        protocol: { type: 'string', enum: ['udp', 'tcp'], example: 'udp' },
        host: { type: 'string', example: '192.168.1.20' },
        port: { type: 'integer', example: 514 },
        format: { type: 'string', example: 'rfc5424' },
      },
    },
    AdConfigurationRequest: {
      type: 'object',
      required: ['name', 'ad_config'],
      properties: {
        name: { type: 'string', example: 'tech-bridge-ad' },
        ad_config: {
          type: 'object',
          required: [
            'ldapHostname',
            'ldapPort',
            'ldapEncryptionMethod',
            'ldapSearchBindDn',
            'ldapSearchBindPassword',
            'ldapUserBaseDn',
            'ldapUsernameAttribute',
            'ldapUserSearchScope',
            'ldapUserSearchFilter',
            'ldapGroupBaseDn',
            'ldapGroupSearchFilter',
            'ldapGroupNameAttribute',
            'ldapMemberAttribute',
          ],
          properties: {
            ldapHostname: { type: 'string', example: '192.168.0.146' },
            ldapPort: { type: 'integer', example: 389 },
            ldapEncryptionMethod: { type: 'string', example: 'none' },
            ldapSearchBindDn: {
              type: 'string',
              example: 'CN=tbnac,CN=Users,DC=tech-bridge,DC=biz',
            },
            ldapSearchBindPassword: { type: 'string', example: '********' },
            ldapUserBaseDn: { type: 'string', example: 'DC=tech-bridge,DC=biz' },
            ldapUsernameAttribute: { type: 'string', example: 'sAMAccountName' },
            ldapUserSearchScope: { type: 'string', example: 'subtree' },
            ldapUserSearchFilter: { type: 'string', example: '(objectClass=user)' },
            ldapGroupBaseDn: {
              type: 'string',
              example: 'CN=Builtin,DC=tech-bridge,DC=biz',
            },
            ldapGroupSearchFilter: { type: 'string', example: '(objectClass=group)' },
            ldapGroupNameAttribute: { type: 'string', example: 'cn' },
            ldapMemberAttribute: { type: 'string', example: 'member' },
            ldapUserAttributes: {
              type: 'string',
              description:
                'Comma-separated LDAP attributes to load for Guacamole profile fields (email, name, organization). Defaults to standard AD attributes when omitted.',
              example:
                'mail,userPrincipalName,displayName,cn,givenName,sn,company,o,department,title',
            },
          },
        },
      },
    },
    CommandGroupRequest: {
      type: 'object',
      required: ['group_name'],
      properties: {
        group_name: { type: 'string', example: 'Linux Safe Commands' },
        group_description: {
          type: 'string',
          example: 'Commands allowed for routine checks',
        },
        status: { type: 'boolean', default: true },
        command_list: {
          type: 'array',
          items: { type: 'string' },
          example: ['ls', 'pwd', 'whoami'],
        },
      },
    },
    CommandAclPolicyRequest: {
      type: 'object',
      required: ['policy_name'],
      properties: {
        policy_name: {
          type: 'string',
          example: 'Deny Destructive Commands',
        },
        description: { type: 'string' },
        protocol: { type: 'string', example: 'SSH' },
        priority: { type: 'integer', example: 1 },
        default_action: {
          type: 'string',
          enum: ['allow', 'deny'],
          example: 'deny',
        },
        status: { type: 'boolean', default: true },
        stop_evaluation_on_match: { type: 'boolean', default: false },
        custom_deny_message: { type: 'string' },
        blocked_message: { type: 'string' },
        users: {
          type: 'array',
          items: { type: 'string' },
        },
        devices: {
          type: 'array',
          items: { type: 'integer' },
        },
        command_groups: {
          type: 'array',
          items: { type: 'integer' },
        },
      },
    },
    AuthModeSwitchRequest: {
      type: 'object',
      required: ['auth_mode', 'connection_id'],
      properties: {
        auth_mode: {
          type: 'string',
          enum: ['static', 'domain', 'vault'],
          example: 'vault',
        },
        connection_id: {
          type: 'array',
          items: { type: 'integer' },
          example: [101, 102],
        },
      },
    },
    IpReputationRequest: {
      type: 'object',
      required: ['ip', 'reputation', 'score', 'source'],
      properties: {
        ip: { type: 'string', example: '203.0.113.10' },
        reputation: {
          type: 'string',
          enum: ['clean', 'suspicious', 'malicious'],
        },
        score: { type: 'integer', minimum: 0, maximum: 100, example: 88 },
        source: { type: 'string', example: 'manual_review' },
        last_seen: { type: 'string', format: 'date-time' },
        location: { type: 'object', additionalProperties: true },
      },
    },
    PasswordPolicyRequest: {
      type: 'object',
      required: ['policies'],
      properties: {
        policies: {
          type: 'object',
          required: ['password', 'ban'],
          properties: {
            password: { type: 'object', additionalProperties: true },
            ban: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
  },
  paths: {
    '/login-logs': {
      get: {
        tags: ['Login Logs'],
        summary: 'List login logs',
        security: docsPublicSecurity,
        parameters: [pageQuery, limitQuery, searchQuery, intervalQuery],
        responses: {
          200: openApiJsonResponse(
            'Login logs fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/login-logs-stats': {
      get: {
        tags: ['Login Logs'],
        summary: 'Get login log summary stats',
        security: docsPublicSecurity,
        parameters: [intervalQuery],
        responses: {
          200: openApiJsonResponse(
            'Login log stats fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/login-logs-by-interval': {
      get: {
        tags: ['Login Logs'],
        summary: 'Get login logs by interval',
        security: docsPublicSecurity,
        parameters: [searchQuery, intervalQuery],
        responses: {
          200: buildExportResponse(
            'Login log interval breakdown fetched successfully',
          ),
        },
      },
    },
    '/login-logs-dashboard': {
      get: {
        tags: ['Login Logs'],
        summary: 'Fetch login log dashboard cards',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Login log dashboard fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/api-logs/login': {
      get: {
        tags: ['Login Logs'],
        summary: 'List API-key protected login logs',
        security: xApiKeySecurity,
        parameters: [searchQuery, intervalQuery],
        responses: {
          200: buildExportResponse('API login logs fetched successfully'),
        },
      },
    },
    '/api-logs/admin-events': {
      get: {
        tags: ['Login Logs'],
        summary: 'List API-key protected admin activity logs',
        security: xApiKeySecurity,
        parameters: [searchQuery, intervalQuery],
        responses: {
          200: buildExportResponse('API admin-event logs fetched successfully'),
        },
      },
    },
    '/api-logs/session-history': {
      get: {
        tags: ['Login Logs'],
        summary: 'List API-key protected session history logs',
        security: xApiKeySecurity,
        parameters: [searchQuery, intervalQuery],
        responses: {
          200: buildExportResponse(
            'API session-history logs fetched successfully',
          ),
        },
      },
    },
    '/api-logs/hsm-events': {
      get: {
        tags: ['Login Logs'],
        summary: 'List API-key protected HSM event logs',
        security: xApiKeySecurity,
        parameters: [searchQuery, intervalQuery],
        responses: {
          200: buildExportResponse('API HSM event logs fetched successfully'),
        },
      },
    },
    '/syslog/configure': {
      post: {
        tags: ['Syslog'],
        summary: 'Configure syslog forwarding',
        description:
          'Updates syslog settings on the remote host over SSH and persists the applied configuration locally.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/SyslogConfigurationRequest',
          'Syslog target configuration.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Syslog configuration applied successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Syslog configuration request is invalid'),
        },
      },
    },
    '/syslog/configuration': {
      get: {
        tags: ['Syslog'],
        summary: 'Fetch syslog configuration (file is source of truth)',
        description:
          'Always reads guacamole.properties over SSH, reconciles the database to match, and returns the active configuration with syncStatus.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Syslog configuration fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('No syslog configuration exists'),
        },
      },
      delete: {
        tags: ['Syslog'],
        summary: 'Remove syslog configuration',
        description:
          'Removes syslog settings from guacamole.properties, restarts guacd, and clears the database mirror.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Syslog configuration removed successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/ad-configuration': {
      post: {
        tags: ['AD Configuration'],
        summary: 'Create AD configuration and apply to Guacamole',
        description:
          'Persists LDAP settings, updates guacamole.properties over SSH, detects installed Guacamole/Tomcat systemd units, then restarts only those units. Partial restart returns HTTP 207 with outcome=partially_successful.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/AdConfigurationRequest',
          'AD / LDAP configuration.',
        ),
        responses: {
          201: openApiJsonResponse(
            'AD configuration created and applied successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          207: openApiJsonResponse(
            'Configuration saved but service restart was partially successful or skipped',
          ),
          400: openApiJsonResponse('AD configuration request is invalid'),
        },
      },
      get: {
        tags: ['AD Configuration'],
        summary: 'List all saved AD configurations',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'AD configurations fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/ad-configuration/{id}': {
      get: {
        tags: ['AD Configuration'],
        summary: 'Fetch a saved AD configuration by id',
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'AD configuration id')],
        responses: {
          200: openApiJsonResponse(
            'AD configuration fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('AD configuration not found'),
        },
      },
      put: {
        tags: ['AD Configuration'],
        summary: 'Update AD configuration and apply to Guacamole',
        description:
          'Same apply/restart flow as create. Detects systemd units before restart; returns 207 + outcome=partially_successful when config is saved but restart is incomplete.',
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'AD configuration id')],
        requestBody: openApiRequestBody(
          '#/components/schemas/AdConfigurationRequest',
          'Updated AD / LDAP configuration.',
        ),
        responses: {
          200: openApiJsonResponse(
            'AD configuration updated and applied successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          207: openApiJsonResponse(
            'Configuration saved but service restart was partially successful or skipped',
          ),
          404: openApiJsonResponse('AD configuration not found'),
        },
      },
      delete: {
        tags: ['AD Configuration'],
        summary: 'Delete a saved AD configuration',
        security: tbpamTokenSecurity,
        parameters: [openApiPathParameter('id', 'AD configuration id')],
        responses: {
          200: openApiJsonResponse('AD configuration deleted successfully'),
          404: openApiJsonResponse('AD configuration not found'),
        },
      },
    },
    '/command-monitoring/get-data': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Get parsed command monitoring logs for a connection',
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter(
            'connection_id',
            'Guacamole connection identifier whose `.log` file should be parsed.',
            { type: 'string' },
          ),
          pageQuery,
          limitQuery,
          searchQuery,
        ],
        responses: {
          200: openApiJsonResponse(
            'Command monitoring data fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
            { paginated: true },
          ),
          400: openApiJsonResponse('Connection ID is missing'),
          404: openApiJsonResponse('Command log file was not found'),
        },
      },
    },
    '/command-monitoring-export': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Export command monitoring metrics by interval',
        security: tbpamTokenSecurity,
        parameters: [
          intervalQuery,
          openApiQueryParameter('type', 'Command type filter.'),
          searchQuery,
        ],
        responses: {
          200: buildExportResponse(
            'Command monitoring export fetched successfully',
          ),
        },
      },
    },
    '/command-acl-dashboard-data': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Get command ACL dashboard metrics',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'ACL dashboard metrics fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/command-groups': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'List command groups',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Command groups fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Command Monitoring'],
        summary: 'Create a command group',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/CommandGroupRequest',
          'Command group definition.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Command group created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Command group request is invalid'),
          409: openApiJsonResponse(
            'A command group with this name already exists',
          ),
        },
      },
    },
    '/command-groups/{id}': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Get a command group',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'Command group identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'Command group fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Command group not found'),
        },
      },
      put: {
        tags: ['Command Monitoring'],
        summary: 'Update a command group',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'Command group identifier.',
            { type: 'integer' },
          ),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/CommandGroupRequest',
          'Updated command group payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Command group updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('Command group not found'),
        },
      },
      delete: {
        tags: ['Command Monitoring'],
        summary: 'Delete a command group',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'Command group identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse('Command group deleted successfully'),
          404: openApiJsonResponse('Command group not found'),
        },
      },
    },
    '/acl-policies': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'List command ACL policies',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'ACL policies fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Command Monitoring'],
        summary: 'Create a command ACL policy',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/CommandAclPolicyRequest',
          'ACL policy payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'ACL policy created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('ACL policy request is invalid'),
          409: openApiJsonResponse('ACL policy already exists'),
        },
      },
    },
    '/acl-policies/{id}': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Get a command ACL policy',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'ACL policy identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'ACL policy fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('ACL policy not found'),
        },
      },
      put: {
        tags: ['Command Monitoring'],
        summary: 'Update a command ACL policy',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'ACL policy identifier.',
            { type: 'integer' },
          ),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/CommandAclPolicyRequest',
          'Updated ACL policy payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'ACL policy updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('ACL policy not found'),
        },
      },
      delete: {
        tags: ['Command Monitoring'],
        summary: 'Delete a command ACL policy',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'ACL policy identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse('ACL policy deleted successfully'),
          404: openApiJsonResponse('ACL policy not found'),
        },
      },
    },
    '/command-logs': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'List command logs',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          openApiQueryParameter('type', 'Command type filter.'),
          openApiQueryParameter('username', 'Username filter.'),
          openApiQueryParameter('asset_ip', 'Asset IP filter.'),
          searchQuery,
          openApiQueryParameter(
            'start_date',
            'Filter from this timestamp.',
            { type: 'string', format: 'date-time' },
          ),
          openApiQueryParameter(
            'end_date',
            'Filter to this timestamp.',
            { type: 'string', format: 'date-time' },
          ),
          intervalQuery,
        ],
        responses: {
          200: openApiJsonResponse(
            'Command logs fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/command-logs/export': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'Export command logs',
        security: tbpamTokenSecurity,
        parameters: [
          openApiQueryParameter('type', 'Command type filter.'),
          openApiQueryParameter('username', 'Username filter.'),
          openApiQueryParameter('asset_ip', 'Asset IP filter.'),
          searchQuery,
          openApiQueryParameter(
            'start_date',
            'Filter from this timestamp.',
            { type: 'string', format: 'date-time' },
          ),
          openApiQueryParameter(
            'end_date',
            'Filter to this timestamp.',
            { type: 'string', format: 'date-time' },
          ),
          intervalQuery,
        ],
        responses: {
          200: buildExportResponse('Command logs exported successfully'),
        },
      },
    },
    '/command-logs/users': {
      get: {
        tags: ['Command Monitoring'],
        summary: 'List command-log users',
        security: tbpamTokenSecurity,
        parameters: [searchQuery],
        responses: {
          200: buildExportResponse('Command-log users fetched successfully'),
        },
      },
    },
    '/auth-mode-switching': {
      get: {
        tags: ['Authentication Mode'],
        summary: 'List current asset authentication modes',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery],
        responses: {
          200: openApiJsonResponse(
            'Authentication modes fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Authentication Mode'],
        summary: 'Switch authentication mode for one or more connections',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/AuthModeSwitchRequest',
          'Authentication mode update payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Authentication mode updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Authentication mode request is invalid'),
        },
      },
    },
    '/threat/logs': {
      get: {
        tags: ['Threat Intelligence'],
        summary: 'List threat logs',
        security: tbpamTokenSecurity,
        parameters: [pageQuery, limitQuery, searchQuery, intervalQuery],
        responses: {
          200: openApiJsonResponse(
            'Threat logs fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/threat/logs/export': {
      get: {
        tags: ['Threat Intelligence'],
        summary: 'Export threat logs',
        security: tbpamTokenSecurity,
        parameters: [intervalQuery],
        responses: {
          200: buildExportResponse('Threat logs exported successfully'),
        },
      },
    },
    '/sftp-file-logs': {
      get: {
        tags: ['Login Logs'],
        summary: 'List SFTP file transfer logs',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          intervalQuery,
          openApiQueryParameter(
            'transfer_type',
            'Transfer type filter.',
            { type: 'string', example: 'UPLOAD' },
          ),
          openApiQueryParameter(
            'status',
            'Transfer status filter.',
            { type: 'string', example: 'COMPLETED' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'SFTP file logs fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
    },
    '/sftp-file-logs/stats': {
      get: {
        tags: ['Login Logs'],
        summary: 'Get SFTP transfer summary stats',
        security: tbpamTokenSecurity,
        parameters: [intervalQuery],
        responses: {
          200: openApiJsonResponse(
            'SFTP stats fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
    '/sftp-export': {
      get: {
        tags: ['Login Logs'],
        summary: 'Export SFTP file transfer logs',
        security: tbpamTokenSecurity,
        parameters: [
          searchQuery,
          intervalQuery,
          openApiQueryParameter('status', 'Transfer status filter.'),
        ],
        responses: {
          200: buildExportResponse('SFTP logs exported successfully'),
        },
      },
    },
    '/ip-reputation': {
      get: {
        tags: ['Threat Intelligence'],
        summary: 'List IP reputation entries',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          searchQuery,
          openApiQueryParameter(
            'reputation',
            'Reputation filter.',
            {
              type: 'string',
              enum: ['clean', 'suspicious', 'malicious'],
            },
          ),
          openApiQueryParameter('source', 'Source filter.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'IP reputation entries fetched successfully',
            {
              type: 'array',
              items: { type: 'object', additionalProperties: true },
            },
            { paginated: true },
          ),
        },
      },
      post: {
        tags: ['Threat Intelligence'],
        summary: 'Create an IP reputation entry',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/IpReputationRequest',
          'IP reputation payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'IP reputation created successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('IP reputation payload is invalid'),
          409: openApiJsonResponse('IP reputation entry already exists'),
        },
      },
    },
    '/ip-reputation/{id}': {
      get: {
        tags: ['Threat Intelligence'],
        summary: 'Get an IP reputation entry',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'IP reputation identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse(
            'IP reputation entry fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('IP reputation entry not found'),
        },
      },
      put: {
        tags: ['Threat Intelligence'],
        summary: 'Update an IP reputation entry',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'IP reputation identifier.',
            { type: 'integer' },
          ),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/IpReputationRequest',
          'Updated IP reputation payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'IP reputation entry updated successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          404: openApiJsonResponse('IP reputation entry not found'),
        },
      },
      delete: {
        tags: ['Threat Intelligence'],
        summary: 'Delete an IP reputation entry',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'id',
            'IP reputation identifier.',
            { type: 'integer' },
          ),
        ],
        responses: {
          200: openApiJsonResponse('IP reputation entry deleted successfully'),
          404: openApiJsonResponse('IP reputation entry not found'),
        },
      },
    },
    '/password/save': {
      put: {
        tags: ['Password Policy'],
        summary: 'Save password policy',
        description:
          'Applies password policy settings to the remote system using backend-managed automation.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/PasswordPolicyRequest',
          'Password policy payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Password policy saved successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
          400: openApiJsonResponse('Password policy payload is invalid'),
        },
      },
    },
    '/password': {
      get: {
        tags: ['Password Policy'],
        summary: 'Get password policy',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Password policy fetched successfully',
            { $ref: '#/components/schemas/FreeFormObject' },
          ),
        },
      },
    },
  },
};
