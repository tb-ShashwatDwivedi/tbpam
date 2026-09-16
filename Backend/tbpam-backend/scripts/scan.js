#!/usr/bin/env node
/**
 * Scan a file via antimalware HTTP wrapper.
 *
 * Usage:
 *   node scripts/scan.js /root/eicar.txt
 *   node scripts/scan.js /tmp/clean.txt --endpoint 192.168.0.236:8088
 *   node scripts/scan.js --verify --endpoint 192.168.0.236:8088
 *
 * Env: SCANNER_ENDPOINT (host:port, default 192.168.0.236:8088)
 */

import fs from 'fs';
import path from 'path';
import { scanBuffer, verifyAntimalwareScanner } from '../src/helpers/antimalwareScannerClient.js';

const DEFAULT_ENDPOINT = process.env.SCANNER_ENDPOINT || 'http://192.168.0.236:8088';

const usage = () => {
  console.error(`Usage: node scripts/scan.js <file-path> [--endpoint ${DEFAULT_ENDPOINT}]`);
  console.error('  Endpoint: full base URL (https://host:port) or host:port shorthand');
  process.exit(1);
};

const parseArgs = () => {
  const argv = process.argv.slice(2);
  let filePath = null;
  let serverEndpoint = DEFAULT_ENDPOINT;
  let verifyOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--endpoint' && argv[i + 1]) {
      serverEndpoint = argv[++i];
    } else if (argv[i] === '--verify') {
      verifyOnly = true;
    } else if (!argv[i].startsWith('-')) {
      filePath = argv[i];
    }
  }

  if (!verifyOnly && !filePath) usage();
  return { filePath, serverEndpoint, verifyOnly };
};

const resolveExistingFile = (inputPath) => {
  const resolved = path.resolve(inputPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }
  if (!fs.statSync(resolved).isFile()) {
    throw new Error(`Not a file: ${resolved}`);
  }
  return resolved;
};

async function main() {
  const { filePath, serverEndpoint, verifyOnly } = parseArgs();

  if (verifyOnly) {
    console.log(`Verifying scanner at: ${serverEndpoint}`);
    console.log('(GET /health + clean scan probe + EICAR detection probe)');
    console.log('---');
    const result = await verifyAntimalwareScanner({ serverEndpoint });
    console.log(JSON.stringify(result, null, 2));
    if (!result.operational) {
      console.log(`NOT OPERATIONAL — ${result.message}`);
      process.exit(result.healthStatus === 'degraded' ? 3 : 1);
    }
    console.log('OPERATIONAL');
    return;
  }

  const resolved = resolveExistingFile(filePath);
  const body = fs.readFileSync(resolved);

  console.log(`Scanning:  ${resolved}`);
  console.log(`Endpoint:  ${serverEndpoint}`);
  console.log('---');

  const verdict = await scanBuffer(body, { serverEndpoint });
  console.log('Response:', JSON.stringify(verdict.raw, null, 2));

  if (verdict.infected) {
    console.log(`BLOCKED — ${verdict.threat || 'malware detected'}`);
    process.exit(2);
  }

  console.log('CLEAN');
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
