import {
  limitQuery,
  openApiJsonResponse,
  openApiPathParameter,
  openApiRequestBody,
  pageQuery,
  searchQuery,
  tbpamTokenSecurity,
  intervalQuery,
  openApiQueryParameter,
} from '../common.js';

export const notificationsSwaggerDocs = {
  tags: [
    {
      name: 'Notifications',
      description:
        'Notification provider setup, rules, settings, event history, and test delivery flows.',
    },
  ],
  schemas: {
    NotificationEmailProviderRequest: {
      type: 'object',
      required: ['username', 'password'],
      properties: {
        smtp_provider: { type: 'string', example: 'gmail' },
        host: { type: 'string', example: 'smtp.gmail.com' },
        port: { type: 'integer', example: 587 },
        username: { type: 'string', example: 'alerts@example.com' },
        password: { type: 'string', format: 'password' },
        from_address: { type: 'string', example: 'alerts@example.com' },
        from_name: { type: 'string', example: 'tbPAM Alerts' },
      },
    },
    NotificationSmsProviderRequest: {
      type: 'object',
      required: ['credentials', 'sender_id'],
      properties: {
        credentials: {
          type: 'object',
          required: ['account_sid', 'auth_token'],
          properties: {
            account_sid: {
              type: 'string',
              example: 'ACXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
            },
            auth_token: { type: 'string', format: 'password' },
          },
        },
        sender_id: { type: 'string', example: '+15551234567' },
      },
    },
    NotificationSettingsItem: {
      type: 'object',
      properties: {
        provider_type: { type: 'string', enum: ['email', 'sms'] },
        config: { type: 'object', additionalProperties: true },
        updated_at: { type: 'string', format: 'date-time' },
      },
    },
    NotificationRulePayload: {
      type: 'object',
      required: ['rule_name', 'event_type'],
      properties: {
        rule_name: { type: 'string', example: 'Vault Failure Alert' },
        event_type: {
          type: 'string',
          enum: [
            'vault_failure',
            'breach_attempt',
            'vault_out_of_sync',
            'admin_activity',
            'command_executed',
            'target_accessed',
          ],
        },
        channels: {
          type: 'array',
          items: { type: 'string', enum: ['email', 'sms'] },
          example: ['email', 'sms'],
        },
        recipients: {
          type: 'object',
          properties: {
            email: {
              type: 'array',
              items: { type: 'string', format: 'email' },
            },
            phone: {
              type: 'array',
              items: { type: 'string' },
            },
          },
        },
        filters: {
          type: 'object',
          properties: {
            protocols: { type: 'array', items: { type: 'string' } },
            groups: { type: 'array', items: { type: 'string' } },
            lob: { type: 'array', items: { type: 'string' } },
            command_patterns: { type: 'array', items: { type: 'string' } },
          },
        },
        enabled: { type: 'boolean', default: true },
      },
    },
    NotificationRule: {
      allOf: [
        { $ref: '#/components/schemas/NotificationRulePayload' },
        {
          type: 'object',
          properties: {
            id: { type: 'integer', example: 12 },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
      ],
    },
    NotificationEvent: {
      type: 'object',
      properties: {
        id: { type: 'integer', example: 41 },
        event_type: { type: 'string', example: 'admin_activity' },
        message: {
          type: 'string',
          example: 'admin activity: Connection updated',
        },
        context: { type: 'object', additionalProperties: true },
        created_at: { type: 'string', format: 'date-time' },
      },
    },
    NotificationTestDispatchRequest: {
      type: 'object',
      description: 'Dispatch a test notification using matching saved rules.',
      required: ['event_type'],
      properties: {
        event_type: { type: 'string', example: 'vault_failure' },
        context: { type: 'object', additionalProperties: true },
        message: { type: 'string', example: 'Vault node is unavailable' },
      },
    },
    NotificationTestDirectRequest: {
      type: 'object',
      description: 'Send a direct test notification without using saved rules.',
      required: ['channel', 'to'],
      properties: {
        channel: { type: 'string', enum: ['email', 'sms'] },
        to: { type: 'string', example: 'admin@example.com' },
        event_type: { type: 'string', example: 'vault_failure' },
        message: { type: 'string', example: 'Custom message body' },
      },
    },
  },
  paths: {
    '/notifications/email-setup': {
      get: {
        tags: ['Notifications'],
        summary: 'Get the email notification provider configuration',
        description:
          'Fetches the current SMTP provider settings from the notification engine. Password is not returned.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Email configuration retrieved successfully',
            {
              type: 'object',
              properties: {
                success: { type: 'boolean', example: true },
                data: {
                  type: 'object',
                  properties: {
                    smtp_provider: { type: 'string', example: 'outlook' },
                    host: { type: 'string', example: 'smtp.office365.com' },
                    port: { type: 'integer', example: 587 },
                    secure: { type: 'boolean', example: false },
                    tls_mode: { type: 'string', example: 'starttls' },
                    username: { type: 'string', example: 'alerts@example.com' },
                    from_address: { type: 'string', example: 'alerts@example.com' },
                    from_name: { type: 'string', example: 'tbPAM Alerts' },
                    updated_at: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          ),
          404: openApiJsonResponse('No email configuration found'),
          503: openApiJsonResponse('Notification engine unavailable'),
          500: openApiJsonResponse('Failed to fetch email configuration'),
        },
      },
      post: {
        tags: ['Notifications'],
        summary: 'Configure the email notification provider',
        description:
          'Saves the SMTP provider settings in the notification engine and persists a sanitized copy to the backend database.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/NotificationEmailProviderRequest',
          'Email provider configuration payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Email provider configured successfully',
            { type: 'object', additionalProperties: true },
          ),
          400: openApiJsonResponse('Validation failed'),
          500: openApiJsonResponse('Configuration failed'),
        },
      },
    },
    '/notifications/sms-setup': {
      post: {
        tags: ['Notifications'],
        summary: 'Configure the SMS notification provider',
        description:
          'Stores the SMS credentials in the notification engine and saves non-sensitive sender details locally.',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/NotificationSmsProviderRequest',
          'SMS provider configuration payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'SMS provider configured successfully',
            { type: 'object', additionalProperties: true },
          ),
          400: openApiJsonResponse('Validation failed'),
          500: openApiJsonResponse('Configuration failed'),
        },
      },
    },
    '/notifications/settings': {
      get: {
        tags: ['Notifications'],
        summary: 'List notification provider settings',
        description:
          'Returns configured email and SMS provider settings without sensitive secrets.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'Notification settings fetched successfully',
            {
              type: 'array',
              items: {
                $ref: '#/components/schemas/NotificationSettingsItem',
              },
            },
          ),
          500: openApiJsonResponse('Failed to fetch notification settings'),
        },
      },
    },
    '/notifications/smtp-config': {
      get: {
        tags: ['Notifications'],
        summary: 'Get current SMTP configuration',
        description:
          'Reads SMTP settings from guacamole.properties on the PAM core host. Password is masked in the response.',
        security: tbpamTokenSecurity,
        responses: {
          200: openApiJsonResponse(
            'SMTP configuration retrieved successfully',
            { type: 'object', additionalProperties: true },
          ),
          500: openApiJsonResponse('Failed to fetch SMTP configuration'),
        },
      },
    },
    '/notifications/events/{event_type}': {
      get: {
        tags: ['Notifications'],
        summary: 'List notification audit events',
        description:
          'Returns paginated notification events for a specific event type with optional time and text filtering.',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter(
            'event_type',
            'Notification event type to inspect.',
          ),
          pageQuery,
          limitQuery,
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
            'Notification events fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/NotificationEvent' },
            },
            { paginated: true },
          ),
          500: openApiJsonResponse('Failed to fetch notification events'),
        },
      },
    },
    '/notifications/rules': {
      get: {
        tags: ['Notifications'],
        summary: 'List notification rules',
        security: tbpamTokenSecurity,
        parameters: [
          pageQuery,
          limitQuery,
          openApiQueryParameter('event_type', 'Notification event type filter.'),
        ],
        responses: {
          200: openApiJsonResponse(
            'Notification rules fetched successfully',
            {
              type: 'array',
              items: { $ref: '#/components/schemas/NotificationRule' },
            },
            { paginated: true },
          ),
          500: openApiJsonResponse('Failed to fetch notification rules'),
        },
      },
      post: {
        tags: ['Notifications'],
        summary: 'Create a notification rule',
        security: tbpamTokenSecurity,
        requestBody: openApiRequestBody(
          '#/components/schemas/NotificationRulePayload',
          'Notification rule payload.',
        ),
        responses: {
          201: openApiJsonResponse(
            'Notification rule created successfully',
            { $ref: '#/components/schemas/NotificationRule' },
          ),
          400: openApiJsonResponse('Validation failed'),
          500: openApiJsonResponse('Failed to create notification rule'),
        },
      },
    },
    '/notifications/rules/{id}': {
      put: {
        tags: ['Notifications'],
        summary: 'Update a notification rule',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Notification rule identifier.', {
            type: 'integer',
          }),
        ],
        requestBody: openApiRequestBody(
          '#/components/schemas/NotificationRulePayload',
          'Updated notification rule payload.',
        ),
        responses: {
          200: openApiJsonResponse(
            'Notification rule updated successfully',
            { $ref: '#/components/schemas/NotificationRule' },
          ),
          404: openApiJsonResponse('Notification rule not found'),
          500: openApiJsonResponse('Failed to update notification rule'),
        },
      },
      delete: {
        tags: ['Notifications'],
        summary: 'Delete a notification rule',
        security: tbpamTokenSecurity,
        parameters: [
          openApiPathParameter('id', 'Notification rule identifier.', {
            type: 'integer',
          }),
        ],
        responses: {
          200: openApiJsonResponse('Notification rule deleted successfully'),
          404: openApiJsonResponse('Notification rule not found'),
          500: openApiJsonResponse('Failed to delete notification rule'),
        },
      },
    },
    '/notifications/test': {
      post: {
        tags: ['Notifications'],
        summary: 'Send a test notification',
        description:
          'Supports either rules-based dispatch using `event_type` or direct delivery using `channel` and `to`.',
        security: tbpamTokenSecurity,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                oneOf: [
                  {
                    $ref: '#/components/schemas/NotificationTestDispatchRequest',
                  },
                  {
                    $ref: '#/components/schemas/NotificationTestDirectRequest',
                  },
                ],
              },
            },
          },
        },
        responses: {
          200: openApiJsonResponse(
            'Test notification sent successfully',
            { type: 'object', additionalProperties: true },
          ),
          400: openApiJsonResponse('Notification request is invalid'),
          500: openApiJsonResponse('Failed to send test notification'),
        },
      },
    },
  },
};
