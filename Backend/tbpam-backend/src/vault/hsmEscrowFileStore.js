import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';
import { buildEscrowListCommand, dockerExecCommand, hsmCommandEnv } from './hsmHostCommands.js';

const shellSingleQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

export const hsmEscrowFileName = (ip) => `${String(ip || '').trim().replace(/[^0-9a-fA-F:.]/g, '')}.json`;

const vaultVmSshConfig = () => {
  const host = process.env.VAULT_VM_HOST;
  const username = process.env.VAULT_VM_USERNAME;
  const password = process.env.VAULT_VM_PASSWORD;
  if (!host || !username || !password) {
    throw new Error('VAULT_VM_HOST, VAULT_VM_USERNAME, and VAULT_VM_PASSWORD must be configured');
  }
  return {
    host,
    port: Number(process.env.VAULT_VM_PORT) || 22,
    username,
    password,
    readyTimeout: 20000,
  };
};

const runOnVaultVm = async (command) => {
  const conn = await createSSHConnection(vaultVmSshConfig());
  try {
    return await executeSSHCommand(conn, command);
  } finally {
    conn.end();
  }
};

/** Last rotated / synced creds on disk in tbpam-hsm for vault-down break-glass. */
export const writeHsmEscrowSnapshot = async (ip, username, password) => {
  const { container, escrowDir } = hsmCommandEnv();
  if (!container) {
    console.warn('[hsmEscrow] HSM_CONTAINER_NAME unset; skip file escrow write');
    return false;
  }

  const file = `${escrowDir}/${hsmEscrowFileName(ip)}`;
  const payload = JSON.stringify({
    ip: String(ip).trim(),
    username,
    password,
    updated_at: new Date().toISOString(),
  });
  const b64 = Buffer.from(payload, 'utf8').toString('base64');
  const inner = [
    `mkdir -p ${shellSingleQuote(escrowDir)}`,
    `printf '%s' ${shellSingleQuote(b64)} | base64 -d > ${shellSingleQuote(file)}`,
    `chmod 600 ${shellSingleQuote(file)}`,
  ].join(' && ');
  const cmd = dockerExecCommand(container, inner);
  const { code, stderr } = await runOnVaultVm(cmd);
  if (code !== 0) {
    console.error(`[hsmEscrow] write ${file} failed:`, (stderr || '').trim());
    return false;
  }
  return true;
};

export const readHsmEscrowSnapshot = async (ip) => {
  const { container, escrowDir } = hsmCommandEnv();
  if (!container) return null;

  const file = `${escrowDir}/${hsmEscrowFileName(ip)}`;
  const inner = `cat ${shellSingleQuote(file)}`;
  const cmd = dockerExecCommand(container, inner);
  const { code, stdout } = await runOnVaultVm(cmd);
  if (code !== 0 || !stdout?.trim()) return null;

  try {
    const data = JSON.parse(stdout);
    if (!data?.username || !data?.password) return null;
    return {
      ip: data.ip || ip,
      username: data.username,
      password: data.password,
      port: Number(data.port || 22),
      ttl: 3600,
    };
  } catch {
    return null;
  }
};

export const listHsmEscrowOnVaultVm = async () => {
  const { container, escrowDir } = hsmCommandEnv();
  if (!container) return { code: 1, stdout: '', stderr: 'no container' };
  return runOnVaultVm(buildEscrowListCommand({ container, escrowDir }));
};