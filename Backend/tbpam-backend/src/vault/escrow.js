import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { VaultBrokerError } from './errors.js';

const execFileAsync = promisify(execFile);
const PKCS11_ZERO_IV = '00000000000000000000000000000000';

const hsmEnv = (config) => ({
  ...process.env,
  SOFTHSM2_CONF: config.softhsmConf,
});

const runPkcs11 = async (config, args) => {
  try {
    await execFileAsync('pkcs11-tool', args, {
      env: hsmEnv(config),
      timeout: 20000,
    });
  } catch (error) {
    throw new VaultBrokerError(500, `HSM operation failed: ${error.message}`);
  }
};

export const createEscrow = async (config, ip, user, password) => {
  const folder = path.join(config.escrowDir, ip);
  await fs.mkdir(folder, { recursive: true });

  const dek = crypto.randomBytes(32);
  const iv = crypto.randomBytes(16);
  const payload = Buffer.from(JSON.stringify({
    ip,
    username: user,
    password,
  }), 'utf8');

  const cipher = crypto.createCipheriv('aes-256-cbc', dek, iv);
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);

  await fs.writeFile(path.join(folder, 'iv.txt'), iv.toString('hex'));
  await fs.writeFile(path.join(folder, 'data.enc'), encrypted);

  const dekPath = path.join(os.tmpdir(), `${ip}.dek`);
  await fs.writeFile(dekPath, dek);

  try {
    await runPkcs11(config, [
      '--module', config.hsmModule,
      '--login',
      '--pin', config.hsmPin,
      '--mechanism', 'AES-CBC',
      '--encrypt',
      '--label', config.hsmKeyLabel,
      '--input-file', dekPath,
      '--output-file', path.join(folder, 'dek.enc'),
      '--iv', PKCS11_ZERO_IV,
    ]);
  } finally {
    await fs.rm(dekPath, { force: true });
  }
};

export const recoverEscrow = async (config, ip) => {
  const folder = path.join(config.escrowDir, ip);
  const dekPath = path.join(os.tmpdir(), 'recover.dek');

  let ivHex;
  try {
    ivHex = (await fs.readFile(path.join(folder, 'iv.txt'), 'utf8')).trim();
  } catch {
    throw new VaultBrokerError(500, 'Escrow recovery failed');
  }

  try {
    await runPkcs11(config, [
      '--module', config.hsmModule,
      '--login',
      '--pin', config.hsmPin,
      '--mechanism', 'AES-CBC',
      '--decrypt',
      '--label', config.hsmKeyLabel,
      '--input-file', path.join(folder, 'dek.enc'),
      '--output-file', dekPath,
      '--iv', PKCS11_ZERO_IV,
    ]);

    const dek = await fs.readFile(dekPath);
    const encrypted = await fs.readFile(path.join(folder, 'data.enc'));
    const decipher = crypto.createDecipheriv(
      'aes-256-cbc',
      dek,
      Buffer.from(ivHex, 'hex'),
    );
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch (error) {
    if (error instanceof VaultBrokerError) {
      throw error;
    }
    throw new VaultBrokerError(500, 'Escrow recovery failed');
  } finally {
    await fs.rm(dekPath, { force: true });
  }
};

export default {
  createEscrow,
  recoverEscrow,
};
