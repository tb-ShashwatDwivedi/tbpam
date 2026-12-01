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
          'AppRole-authenticates to Vault and reads KV. On failure: HSM file escrow in `tbpam-hsm` (`ESCROW_DIR`, default `/opt/escrow/<ip>.json`), then Guacamole-synced credentials.',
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
          'SSHs as `VAULT_SSH_USER` with `VAULT_SSH_KEY`, runs `sudo /usr/sbin/chpasswd` (NOPASSWD per endpoint sudoers), updates Vault KV `secret/linux/<ip>`, and writes Transit escrow. Returns HTTP 503 with `VAULT_OFFLINE_SKIP` when Vault is down (no HSM failure row; Guacamole keeps last-synced creds). Docker: mount `Infra/tbpam-backend/vaultsvc_key` at `VAULT_SSH_KEY`.',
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
          'Transit decrypt from Vault escrow KV when online; otherwise reads HSM file escrow snapshot, then Guacamole sync.',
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
