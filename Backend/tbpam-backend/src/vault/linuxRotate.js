import { execFile } from 'child_process';
import { promisify } from 'util';
import { VaultBrokerError } from './errors.js';

const execFileAsync = promisify(execFile);

export const rotateLinuxPassword = async (config, ip, username, password) => {
  try {
    await execFileAsync(
      'ssh',
      [
        '-i',
        config.sshKey,
        '-o',
        'StrictHostKeyChecking=no',
        `${config.sshUser}@${ip}`,
        `echo '${username}:${password}' | sudo chpasswd`,
      ],
      { timeout: 30000 },
    );
  } catch (error) {
    throw new VaultBrokerError(500, `Linux password rotation failed: ${error.message}`);
  }
};

export default rotateLinuxPassword;
