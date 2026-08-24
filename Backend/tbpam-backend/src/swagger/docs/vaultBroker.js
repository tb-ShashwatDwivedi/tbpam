import {
  openApiQueryParameter,
  xApiKeySecurity,
} from '../common.js';

const ipQuery = openApiQueryParameter(
  'ip',
  'Target host IP or hostname used as the Vault KV key.',
  {
    type: 'string',
    example: '10.0.0.12',
  },
);
ipQuery.required = true;

const rawJson = (description, example) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        additionalProperties: true,
      },
      example,
    },
  },
});

export const vaultBrokerSwaggerDocs = {
  tags: [
    {
      name: 'Vault Broker',
      description:
        'In-process Linux credential broker (converted from the FastAPI vault-broker). Served on VAULT_BROKER_PORT (default 8000), not under /v1/tbpam. Select the Vault Broker server in Swagger UI.',
    },
  ],
  schemas: {},
  paths: {
    '/linux-creds': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Fetch Linux credentials from HashiCorp Vault',
        description:
          'AppRole-authenticates to Vault and reads `secret/data/{LINUX_MOUNT}/{ip}`.',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Current Linux credentials', {
            username: 'root',
            password: 'example-password',
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Invalid API Key',
          }),
          500: rawJson('Vault authentication or read failed', {
            detail: 'Vault read failed',
          }),
        },
      },
    },
    '/linux-rotate': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Rotate a Linux host password',
        description:
          'Reads current credentials, SSHs to the host to run `chpasswd`, writes the new secret to Vault, and creates an HSM-wrapped escrow copy.',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Password rotated', {
            status: 'rotated',
            new_password: 'generated-32-char-password',
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Invalid API Key',
          }),
          500: rawJson('Rotation, Vault write, or escrow failed', {
            detail: 'Linux password rotation failed',
          }),
        },
      },
    },
    '/break-glass': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Recover escrowed Linux credentials via HSM',
        description:
          'Decrypts the host DEK with pkcs11-tool / SoftHSM and returns the escrowed username and password.',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Recovered escrow payload', {
            ip: '10.0.0.12',
            username: 'root',
            password: 'escrowed-password',
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Invalid API Key',
          }),
          500: rawJson('Escrow files missing or HSM decrypt failed', {
            detail: 'Escrow recovery failed',
          }),
        },
      },
    },
  },
};

export default vaultBrokerSwaggerDocs;
