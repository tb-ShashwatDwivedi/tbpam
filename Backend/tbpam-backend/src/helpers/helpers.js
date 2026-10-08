import { Client } from "ssh2";
import { spawn } from "child_process";
import { runShell, runPlaybook } from "./runPlaybook.js";
import path from "path";

/**
 * Creates and returns an SSH connection
 * @param {Object} config - SSH configuration
 * @param {string} config.host - SSH host
 * @param {number} config.port - SSH port (default: 22)
 * @param {string} config.username - SSH username
 * @param {string} config.password - SSH password (optional if using key)
 * @param {string} config.privateKey - SSH private key (optional if using password)
 * @param {number} config.readyTimeout - Connection timeout in ms (default: 20000)
 * @returns {Promise} - Promise that resolves with connected SSH client
 */
export const createSSHConnection = (config) => {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let errorOccurred = false;

    const {
      host,
      port = 22,
      username,
      password,
      privateKey,
      readyTimeout = 20000,
      hostVerifier,
      ...extraConnectOptions
    } = config;

    // Validate required fields
    if (!host || !username) {
      return reject(new Error("Host and username are required"));
    }

    if (!password && !privateKey) {
      return reject(new Error("Either password or privateKey must be provided"));
    }

    // Connection timeout handler
    const timeoutHandler = setTimeout(() => {
      if (!errorOccurred) {
        errorOccurred = true;
        conn.end();
        reject(new Error("SSH connection timeout"));
      }
    }, readyTimeout + 10000);

    conn.on("ready", () => {
      clearTimeout(timeoutHandler);
      resolve(conn);
    });

    conn.on("error", (err) => {
      clearTimeout(timeoutHandler);
      if (!errorOccurred) {
        errorOccurred = true;

        let message = "SSH connection failed";

        if (err.message.includes("ENOTFOUND") || err.message.includes("ECONNREFUSED")) {
          message = `Cannot reach remote server ${host}`;
        } else if (err.message.includes("authentication")) {
          message = "Authentication failed: Invalid credentials";
        } else if (err.message.includes("ETIMEDOUT")) {
          message = "Connection timeout";
        }

        reject(new Error(`${message}: ${err.message}`));
      }
    });

    // Establish SSH connection
    const connectionConfig = {
      host,
      port,
      username,
      readyTimeout,
    };

    // Add authentication method
    if (privateKey) {
      connectionConfig.privateKey = privateKey;
    } else if (password) {
      connectionConfig.password = password;
    }

    conn.connect(connectionConfig);
  });
};

/**
 * Executes a command over SSH connection
 * @param {Client} conn - SSH client connection
 * @param {string} command - Command to execute
 * @returns {Promise} - Promise that resolves with command output
 */
export const executeSSHCommand = (conn, command) => {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) {
        return reject(err);
      }

      let stdout = "";
      let stderr = "";

      stream.on("data", (data) => {
        stdout += data.toString();
      });

      stream.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      stream.on("close", (code) => {
        resolve({
          code,
          stdout,
          stderr,
        });
      });
    });
  });
};

export const addHostToInventory = async (user , password , host) => {
    // Build the full host entry (format: IP ansible_user=X ansible_password=Y)
    const ansibleUser = user || 'root';      // from your connection/config
    const ansiblePassword = password || '';  // from your connection/config
    const hostEntry = `${host} ansible_user=${ansibleUser} ansible_password=${ansiblePassword}`;
    // Ensure [account_discovery] group exists
    await runShell(`grep -q "\\[account_discovery\\]" /etc/ansible/hosts || echo -e "\\n[account_discovery]" >> /etc/ansible/hosts`);
    // Check if this exact host entry already exists and add if not present
    try {
      await runShell(`grep -qFx "${hostEntry.replace(/"/g, '\\"')}" /etc/ansible/hosts`);
      console.log(`Host entry for ${host} already exists in ansible inventory`);
    } catch (hostNotFound) {
      await runShell(`awk -v entry="${hostEntry.replace(/"/g, '\\"')}" '/\\[account_discovery\\]$/ {print; print entry; next} 1' /etc/ansible/hosts > /tmp/hosts.tmp && mv /tmp/hosts.tmp /etc/ansible/hosts`);
      console.log(`Host ${host} added to ansible inventory under [account_discovery] group`);
    }
};

/**
 * Add multiple hosts to ansible inventory under [account_discovery].
 * @param {string} user - Ansible user (e.g. root)
 * @param {string} password - Ansible password
 * @param {string[]|string} hosts - Array of IPs/hostnames or single host
 */
export const addHostsToInventory = async (user, password, hosts) => {
  const list = Array.isArray(hosts) ? hosts : (typeof hosts === 'string' && hosts.trim() ? [hosts.trim()] : []);
  for (const host of list) {
    if (host) await addHostToInventory(user, password, host);
  }
};

/**
 * Build limit string for discover_account playbook.
 * @param {string[]|string} [ips] - Array of IPs or hostnames
 * @returns {string} Limit value for --limit
 */
function buildDiscoverLimit(ips) {
  if (ips === 'account_discovery' || ips === 'all') return 'account_discovery';
  if (Array.isArray(ips) && ips.length > 0) return ips.join(',');
  if (typeof ips === 'string' && ips.trim()) return ips.trim();
  return 'account_discovery';
}

/**
 * Run the discover_account playbook with optional host/IP limit.
 *
 * @param {string[]|string} [ips] - Array of IPs or hostnames to limit execution to.
 *   - If empty/undefined: runs against all hosts in account_discovery group
 *   - If single IP: ['192.168.0.19'] or '192.168.0.19'
 *   - If multiple: ['192.168.0.19', '192.168.0.54']
 *   - Pass 'account_discovery' to run against entire group
 * @param {Object} [options] - Additional runPlaybook options
 * @returns {Promise<string>} Raw ansible output
 */
export const runDiscoverAccountPlaybook = async (ips = [], options = {}) => {
  const playbookPath = path.resolve(process.cwd(), 'discover_account.yml');
  const inventory = options.inventory || '/etc/ansible/hosts';
  const limit = buildDiscoverLimit(ips);

  const sshCommonArgs = '-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
  return runPlaybook(playbookPath, { ansible_ssh_common_args: sshCommonArgs }, {
    ...options,
    inventory,
    limit,
  });
};

/**
 * Run discover_account playbook with streaming output.
 * @param {string[]|string} [ips] - Same as runDiscoverAccountPlaybook
 * @param {Object} [options] - runPlaybook options
 * @param {function(string): void} [options.onLine] - Callback for each line of output (stdout+stderr)
 * @returns {Promise<{ output: string, code: number }>}
 */
export const runDiscoverAccountPlaybookStreaming = async (ips = [], options = {}) => {
  const { onLine, ...runOptions } = options;
  const playbookPath = path.resolve(process.cwd(), 'discover_account.yml');
  const inventory = runOptions.inventory || '/etc/ansible/hosts';
  const limit = buildDiscoverLimit(ips);

  const sshCommonArgs = '-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
  const args = [
    playbookPath,
    '-i', inventory,
    '--limit', limit,
    '-e', JSON.stringify({ ansible_ssh_common_args: sshCommonArgs }),
  ];

  return new Promise((resolve, reject) => {
    const child = spawn('ansible-playbook', args, {
      env: { ...process.env, PYTHONUNBUFFERED: '1', ANSIBLE_SSH_COMMON_ARGS: sshCommonArgs },
      cwd: process.cwd(),
    });

    let output = '';
    const emit = (data) => {
      const str = data.toString();
      output += str;
      if (onLine && typeof onLine === 'function') {
        str.split('\n').forEach((line) => {
          if (line.trim()) onLine(line);
        });
      }
    };

    child.stdout.on('data', emit);
    child.stderr.on('data', emit);

    child.on('close', (code) => {
      resolve({ output, code: code ?? 1 });
    });
    child.on('error', (err) => {
      reject(err);
    });
  });
};

// ── Account discovery parser (ansible output -> account records) ─────────────
function _parseLastLogin(line) {
  if (!line || typeof line !== 'string') return null;
  const parts = line.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const username = parts[0];
  const ip = parts[1];
  let time = null;
  if (parts.length >= 3) {
    try { time = new Date(parts[2]).toISOString(); } catch (_) {}
  }
  return { username, ip, time, raw: line };
}
function _parsePasswdDate(line) {
  if (!line || typeof line !== 'string') return null;
  const [userPart, rest] = line.split(':');
  if (!userPart) return null;
  const username = userPart.trim();
  const [changeDate, expiry] = (rest || '').trim().split(/\s+/);
  return {
    username,
    passwd_change_date: changeDate ? parseInt(changeDate, 10) : null,
    passwd_expiry: expiry ? parseInt(expiry, 10) : null,
  };
}
function _parseUserGroups(line) {
  if (!line || typeof line !== 'string') return null;
  const idx = line.indexOf(':');
  if (idx < 0) return null;
  return { username: line.substring(0, idx).trim(), user_groups: line.substring(idx + 1).trim() };
}
function _parseUserSudo(line) {
  if (!line || typeof line !== 'string') return null;
  const idx = line.indexOf(':');
  if (idx < 0) return null;
  return { username: line.substring(0, idx).trim(), sudoers: line.substring(idx + 1).trim() };
}
function _parseUserAuthorized(line) {
  if (!line || typeof line !== 'string') return null;
  const idx = line.indexOf(':');
  if (idx < 0) return null;
  return { username: line.substring(0, idx).trim(), authorized_keys: line.substring(idx + 1).trim() };
}
function _extractHostInfoBlocks(output) {
  if (!output || typeof output !== 'string') return [];
  const blocks = [];
  const parts = output.split(/ok:\s*\[/);
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    if (!part.includes('=>')) continue;
    const hostEnd = part.indexOf(']');
    if (hostEnd < 0) continue;
    const hostname = part.substring(0, hostEnd).trim();
    const rest = part.substring(hostEnd + 1);
    const jsonStart = rest.indexOf('{', rest.indexOf('=>'));
    if (jsonStart < 0) continue;
    let depth = 0;
    let jsonEnd = -1;
    for (let j = jsonStart; j < rest.length; j++) {
      if (rest[j] === '{') depth++;
      else if (rest[j] === '}') { depth--; if (depth === 0) { jsonEnd = j; break; } }
    }
    if (jsonEnd < 0) continue;
    try {
      const parsed = JSON.parse(rest.substring(jsonStart, jsonEnd + 1));
      if (parsed?.info) blocks.push({ hostname, info: parsed.info });
    } catch (_) {}
  }
  return blocks;
}
function _buildAccountRecords(hostname, info) {
  const users = info.users || [];
  const lastLoginMap = {};
  (info.last_login || []).forEach((line) => { const p = _parseLastLogin(line); if (p) lastLoginMap[p.username] = p; });
  const passwdMap = {};
  (info.passwd_date || []).forEach((line) => { const p = _parsePasswdDate(line); if (p) passwdMap[p.username] = p; });
  const groupsMap = {};
  (info.user_groups || []).forEach((line) => { const p = _parseUserGroups(line); if (p) groupsMap[p.username] = p.user_groups; });
  const sudoMap = {};
  (info.user_sudo || []).forEach((line) => { const p = _parseUserSudo(line); if (p) sudoMap[p.username] = p.sudoers; });
  const authMap = {};
  (info.user_authorized || []).forEach((line) => { const p = _parseUserAuthorized(line); if (p) authMap[p.username] = p.authorized_keys; });
  return users.map((username) => {
    const lastLogin = lastLoginMap[username];
    const passwd = passwdMap[username];
    return {
      username,
      asset_hostname: hostname,
      last_login: lastLogin?.raw || null,
      last_login_ip: lastLogin?.ip || null,
      last_login_time: lastLogin?.time || null,
      passwd_change_date: passwd?.passwd_change_date ?? null,
      passwd_expiry: passwd?.passwd_expiry ?? null,
      user_groups: groupsMap[username] || null,
      sudoers: sudoMap[username] || null,
      authorized_keys: authMap[username] || null,
    };
  });
}
export const parseDiscoverAccountOutput = (output) => {
  return _extractHostInfoBlocks(output).map(({ hostname, info }) => ({
    hostname,
    records: _buildAccountRecords(hostname, info),
  }));
};

