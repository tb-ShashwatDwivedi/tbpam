/**
 * Commands used by HSM dashboard metrics against a remote Docker host.
 * SoftHSM and optional file escrow live in the HSM container, not on the VM host.
 */

const CONTAINER_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;

const shellSingleQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

export const dockerExecCommand = (container, command) => {
  if (!container) {
    return command;
  }
  if (!CONTAINER_NAME_RE.test(container)) {
    throw new Error('Invalid HSM_CONTAINER_NAME');
  }
  return `docker exec ${container} sh -lc ${shellSingleQuote(command)}`;
};

export const wrapTbpamCoreCommand = (command) =>
  dockerExecCommand(process.env.TBPAM_CORE_CONTAINER_NAME || '', command);

export const restartTbpamCoreCommand = () => {
  const container = process.env.TBPAM_CORE_CONTAINER_NAME || '';
  if (!container) {
    return 'systemctl restart guacd.service && echo RESTART_SUCCESS || echo RESTART_FAILED';
  }
  if (!CONTAINER_NAME_RE.test(container)) {
    throw new Error('Invalid HSM_CONTAINER_NAME');
  }
  return `docker restart ${container} && echo RESTART_SUCCESS || echo RESTART_FAILED`;
};

// Syslog is read by guacd. Restarting Tomcat/the whole container expires Guacamole tokens.
export const restartGuacdCommand = () => {
  const container = process.env.TBPAM_CORE_CONTAINER_NAME || '';
  if (!container) {
    return 'systemctl restart guacd.service && echo RESTART_SUCCESS || echo RESTART_FAILED';
  }
  const port = String(parseInt(process.env.TBPAM_CORE_GUACD_PORT || '4822', 10) || 4822);
  // ponytail: newline-separated script — dash rejects `&;` when joined with `;`
  const inner = [
    'export LD_LIBRARY_PATH=/usr/local/lib:/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}',
    'pkill -x guacd 2>/dev/null || true',
    'sleep 1',
    `/usr/local/sbin/guacd -f -b 0.0.0.0 -p ${port} >/dev/null 2>&1 &`,
    'sleep 1',
    'i=0',
    `while [ "$i" -lt 15 ]; do ss -tln | grep -q ":${port} " && echo RESTART_SUCCESS && exit 0; i=$((i+1)); sleep 1; done`,
    'echo RESTART_FAILED',
    'exit 1',
  ].join('\n');
  return wrapTbpamCoreCommand(inner);
};

export const buildSoftHsmSlotsCommand = ({ container } = {}) => (
  dockerExecCommand(container, 'softhsm2-util --show-slots')
);

export const buildEscrowListCommand = ({
  container,
  escrowDir = '/opt/escrow',
} = {}) => {
  const dir = shellSingleQuote(escrowDir);
  const inner = `ls -la ${dir}/ 2>/dev/null || ls -la ${dir} 2>/dev/null || true`;
  return dockerExecCommand(container, inner);
};

export const parseSoftHsmSlots = (stdout = '') => {
  const slots = [];
  const blocks = stdout.split(/^Slot /m).slice(1);

  for (const block of blocks) {
    const slotId = block.match(/^(\S+)/)?.[1] || null;
    const tokenPresentMatch = block.match(/Token present:\s*(yes|no)/i);
    const initializedMatch = block.match(/Initialized:\s*(yes|no)/i);
    const labelMatch = block.match(/Label:\s*(.*)$/m);

    slots.push({
      slot_id: slotId,
      token_present: tokenPresentMatch?.[1]?.toLowerCase() === 'yes',
      initialized: initializedMatch?.[1]?.toLowerCase() === 'yes',
      label: (labelMatch?.[1] || '').trim(),
    });
  }

  return slots;
};

export const parseEscrowDirectoryEntries = (stdout = '') => {
  const entries = [];

  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('total ')) continue;

    const dirMatch = trimmed.match(
      /^d[rwx-]{9}\s+\d+\s+\S+\s+\S+\s+\d+\s+\S+\s+\S+\s+\S+\s+(.+)$/,
    );
    if (dirMatch) {
      const name = dirMatch[1].trim();
      if (name && name !== '.' && name !== '..') entries.push(name);
      continue;
    }

    const fileMatch = trimmed.match(
      /^-[rwx-]{9}\s+\d+\s+\S+\s+\S+\s+\d+\s+\S+\s+\S+\s+\S+\s+(.+)$/,
    );
    if (fileMatch) {
      const name = fileMatch[1].trim();
      if (name && name !== '.' && name !== '..' && name.endsWith('.json')) {
        entries.push(name);
      }
    }
  }

  if (entries.length === 0) {
    for (const line of stdout.split('\n')) {
      const name = line.trim();
      if (!name || name === '.' || name === '..' || name.startsWith('total ')) {
        continue;
      }
      if (name.includes(' ')) continue;
      if (name.endsWith('.json')) entries.push(name);
    }
  }

  return entries;
};

export const isMissingEscrowListing = (output = '', code = 0) => {
  if (code === 0 && !String(output).trim()) {
    return true;
  }
  return /cannot access|no such file or directory/i.test(output);
};

export const hsmCommandEnv = () => ({
  container: process.env.HSM_CONTAINER_NAME || '',
  escrowDir: process.env.ESCROW_DIR || '/opt/escrow',
});
