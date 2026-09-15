#!/usr/bin/env node
/**
 * Scan a file via ICAP HTTP wrapper.
 *
 * Equivalent to:
 *   curl -s -X POST --data-binary @<file> http://192.168.0.236:8088/scan
 *
 * Usage:
 *   node scripts/scan.js /root/eicar.txt
 *   node scripts/scan.js /tmp/clean.txt --url http://192.168.0.236:8088/scan
 *
 * Env: SCAN_URL
 */

import fs from 'fs';
import path from 'path';

const DEFAULT_SCAN_URL = process.env.SCAN_URL || 'http://192.168.0.236:8088/scan';

const usage = () => {
  console.error(`Usage: node scripts/scan.js <file-path> [--url ${DEFAULT_SCAN_URL}]`);
  process.exit(1);
};

const parseArgs = () => {
  const argv = process.argv.slice(2);
  let filePath = null;
  let scanUrl = DEFAULT_SCAN_URL;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--url' && argv[i + 1]) {
      scanUrl = argv[++i];
    } else if (!argv[i].startsWith('-')) {
      filePath = argv[i];
    }
  }

  if (!filePath) usage();
  return { filePath, scanUrl };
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

async function scanFile(filePath, scanUrl) {
  const body = fs.readFileSync(filePath);

  const res = await fetch(scanUrl, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/octet-stream' },
  });

  const text = await res.text();
  let verdict;
  try {
    verdict = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    throw new Error(`Scanner HTTP ${res.status}: ${JSON.stringify(verdict)}`);
  }

  return verdict;
}

async function main() {
  const { filePath, scanUrl } = parseArgs();
  const resolved = resolveExistingFile(filePath);

  console.log(`Scanning: ${resolved}`);
  console.log(`URL:      ${scanUrl}`);
  console.log('---');

  const verdict = await scanFile(resolved, scanUrl);
  console.log('Response:', JSON.stringify(verdict, null, 2));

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
