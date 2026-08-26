import {
  openApiQueryParameter,
  xApiKeySecurity,
} from '../common.js';

const ipQuery = openApiQueryParameter(
  'ip',
  'Target host IPv4 or IPv6 address used as the Vault KV key.',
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
        'In-process Linux credential broker. Served on the same backend port at `/linux-creds` (origin) and `/v1/tbpam/linux-creds`. Uses Vault KV + Transit over HTTP (no local PKCS#11).',
    },
  ],
  schemas: {},
  paths: {
    '/linux-creds': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Fetch Linux credentials from HashiCorp Vault',
        description:
          'AppRole-authenticates to Vault and reads `{VAULT_KV_MOUNT}/data/{LINUX_MOUNT}/{ip}` (KV v2). Override with LINUX_SECRET_BASE_PATH.',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Current Linux credentials', {
            username: 'root',
            password: 'example-password',
            port: 22,
            ttl: 3600,
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Unauthorized',
          }),
          400: rawJson('IP is missing or not a valid address', {
            detail: 'Invalid IP address',
          }),
        },
      },
    },
    '/linux-rotate': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Rotate a Linux host password',
        description:
          'SSHs to the host (`sudo chpasswd` on stdin), writes the new secret to Vault KV, and stores Transit-encrypted escrow under `{VAULT_KV_MOUNT}/data/escrow/{ip}`.',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Password rotated', {
            status: 'rotated',
            ip: '10.0.0.12',
            user: 'ubuntu',
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Unauthorized',
          }),
        },
      },
    },
    '/break-glass': {
      post: {
        tags: ['Vault Broker'],
        summary: 'Recover escrowed Linux credentials via Vault Transit',
        description:
          'Reads the escrow KV record and decrypts ciphertext with Transit (`VAULT_TRANSIT_KEY`, default EscrowKey).',
        security: xApiKeySecurity,
        parameters: [ipQuery],
        responses: {
          200: rawJson('Recovered escrow payload', {
            ip: '10.0.0.12',
            username: 'root',
            password: 'escrowed-password',
          }),
          401: rawJson('Missing or invalid broker API key', {
            detail: 'Unauthorized',
          }),
        },
      },
    },
    '/vault-broker/health': {
      get: {
        tags: ['Vault Broker'],
        summary: 'Vault broker liveness (does not replace GET /health)',
        security: [],
        responses: {
          200: rawJson('Broker router is mounted', {
            status: 'ok',
            vault: 'http://127.0.0.1:8200',
            kv_mount: 'secret',
          }),
        },
      },
    },
  },
};

export default vaultBrokerSwaggerDocs;
