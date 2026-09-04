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

    const match = trimmed.match(
      /^d[rwx-]{9}\s+\d+\s+\S+\s+\S+\s+\d+\s+\S+\s+\S+\s+\S+\s+(.+)$/,
    );
    if (!match) continue;

    const name = match[1].trim();
    if (!name || name === '.' || name === '..') continue;
    entries.push(name);
  }

  if (entries.length === 0) {
    for (const line of stdout.split('\n')) {
      const name = line.trim();
      if (!name || name === '.' || name === '..' || name.startsWith('total ')) {
        continue;
      }
      if (name.includes(' ')) continue;
      entries.push(name);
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
