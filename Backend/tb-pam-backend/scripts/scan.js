#!/usr/bin/env node
/**
 * Scan a file via remote ICAP server over TCP (no SSH / no c-icap-client needed).
 *
 * VM equivalent:
 *   c-icap-client -i <host> -p 1344 -s virus_scan -f <file> \
 *     -req http://example.com/upload -method POST -no204 -v
 *
 * Usage:
 *   node scripts/scan.js <file-path>
 *   node scripts/scan.js ./eicar.txt --host 192.168.0.236 --port 1344
 *
 * Env: ICAP_HOST, ICAP_PORT, ICAP_SERVICE, ICAP_REQ_URL, ICAP_TIMEOUT_MS
 */

import fs from 'fs';
import net from 'net';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const PREVIEW_MAX = 1024;

const DEFAULTS = {
  host: process.env.ICAP_HOST || '192.168.0.236',
  port: Number(process.env.ICAP_PORT || 1344),
  service: process.env.ICAP_SERVICE || 'virus_scan',
  reqUrl: process.env.ICAP_REQ_URL || 'http://example.com/upload',
  timeoutMs: Number(process.env.ICAP_TIMEOUT_MS || 30000),
  method: 'tcp',
};

const usage = () => {
  console.error(`Usage: node scripts/scan.js <file-path> [options]

Options:
  --host <ip>         ICAP server (default: ${DEFAULTS.host})
  --port <port>       ICAP port (default: ${DEFAULTS.port})
  --service <name>    ICAP service (default: ${DEFAULTS.service})
  --req <url>         Simulated HTTP URL (default: ${DEFAULTS.reqUrl})
  --method <tcp|cli>  tcp = native ICAP (default), cli = c-icap-client on this machine
  --timeout <ms>      Socket timeout (default: ${DEFAULTS.timeoutMs})

Example:
  node scripts/scan.js ./eicar.txt --host 192.168.0.236 --port 1344
`);
  process.exit(1);
};

const parseArgs = () => {
  const argv = process.argv.slice(2);
  const opts = { ...DEFAULTS };
  let filePath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--service' && argv[i + 1]) opts.service = argv[++i];
    else if (arg === '--req' && argv[i + 1]) opts.reqUrl = argv[++i];
    else if (arg === '--method' && argv[i + 1]) opts.method = argv[++i];
    else if (arg === '--timeout' && argv[i + 1]) opts.timeoutMs = Number(argv[++i]);
    else if (!arg.startsWith('-')) filePath = arg;
  }

  if (!filePath) usage();
  if (!Number.isFinite(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error('Invalid port');
  }
  if (!['tcp', 'cli'].includes(opts.method)) {
    throw new Error('--method must be tcp or cli');
  }
  return { filePath, ...opts };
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

const parseIcapResponse = (output) => {
  const text = String(output || '');

  const infectionMatch = text.match(/X-Infection-Found:[^;\r\n]*Threat=([^;\r\n]+)/i);
  if (infectionMatch) {
    return { infected: true, threat: infectionMatch[1].trim() };
  }

  const virusId = text.match(/X-Virus-ID:\s*(\S.+)/i);
  if (virusId) {
    return { infected: true, threat: virusId[1].trim() };
  }

  if (/X-Infection-Found:\s*YES/i.test(text)) {
    return { infected: true, threat: 'malware detected' };
  }

  const violation = text.match(/X-Violations-Found:[\s\S]*?\t([^\t\r\n]+)/i);
  if (violation && !/^0$/m.test(violation[1].trim())) {
    return { infected: true, threat: violation[1].trim() };
  }

  if (/HTTP\/1\.[01]\s+403\b/i.test(text) || /ICAP\/1\.0\s+403\b/i.test(text)) {
    return { infected: true, threat: 'blocked by ICAP (403)' };
  }

  if (/ICAP\/1\.0\s+204\b/i.test(text)) {
    return { infected: false, icapStatus: 204 };
  }

  if (/ICAP\/1\.0\s+200\b/i.test(text) && !/X-Infection-Found/i.test(text)) {
    return { infected: false, icapStatus: 200 };
  }

  return { infected: false, raw: text.slice(0, 500) };
};

const icapChunkPart = (data) =>
  Buffer.concat([
    Buffer.from(`${data.length.toString(16)}\r\n`, 'latin1'),
    data,
    Buffer.from('\r\n', 'latin1'),
  ]);

const icapEndChunk = () => Buffer.from('0\r\n\r\n', 'latin1');

const buildInitialReqmodPayload = ({ host, port, service, reqUrl, fileBuffer, previewSize }) => {
  const req = new URL(reqUrl);
  const hostHeader = req.host || req.hostname;

  const httpReqHdr = [
    `POST ${reqUrl} HTTP/1.1`,
    `Host: ${hostHeader}`,
    `Content-Length: ${fileBuffer.length}`,
    '',
    '',
  ].join('\r\n');

  const reqBodyOffset = Buffer.byteLength(httpReqHdr, 'latin1');
  const preview = fileBuffer.subarray(0, previewSize);
  const hasMore = previewSize < fileBuffer.length;

  const icapHdr = [
    `REQMOD icap://${host}:${port}/${service} ICAP/1.0`,
    `Host: ${host}:${port}`,
    'User-Agent: tb-pam-scan/1.0',
    'Allow: 204',
    `Preview: ${previewSize}`,
    'Encapsulated: req-hdr=0, req-body=' + reqBodyOffset,
    '',
    '',
  ].join('\r\n');

  const bodyChunks = [icapChunkPart(preview)];
  if (!hasMore) {
    bodyChunks.push(icapEndChunk());
  }

  return Buffer.concat([
    Buffer.from(icapHdr, 'latin1'),
    Buffer.from(httpReqHdr, 'latin1'),
    ...bodyChunks,
  ]);
};

const buildRemainderChunks = (fileBuffer, previewSize) => {
  const remainder = fileBuffer.subarray(previewSize);
  if (!remainder.length) {
    return icapEndChunk();
  }

  const chunks = [];
  let offset = 0;
  while (offset < remainder.length) {
    const slice = remainder.subarray(offset, offset + PREVIEW_MAX);
    chunks.push(icapChunkPart(slice));
    offset += slice.length;
  }
  chunks.push(icapEndChunk());
  return Buffer.concat(chunks);
};

const scanFileViaTcp = ({ host, port, service, reqUrl, fileBuffer, timeoutMs }) =>
  new Promise((resolve, reject) => {
    const previewSize = Math.min(fileBuffer.length, PREVIEW_MAX);
    const initialPayload = buildInitialReqmodPayload({
      host,
      port,
      service,
      reqUrl,
      fileBuffer,
      previewSize,
    });

    const socket = net.connect({ host, port });
    let buffer = '';
    let sentContinuation = false;

    const finish = (err, result) => {
      socket.destroy();
      if (err) reject(err);
      else resolve(result);
    };

    socket.setTimeout(timeoutMs, () => {
      finish(new Error(`ICAP timeout after ${timeoutMs}ms (${host}:${port})`));
    });

    socket.on('error', (err) => {
      finish(new Error(`TCP connect failed (${host}:${port}): ${err.message}`));
    });

    socket.on('connect', () => {
      socket.write(initialPayload);
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('latin1');

      if (!sentContinuation && buffer.includes('100 Continue')) {
        sentContinuation = true;
        socket.write(buildRemainderChunks(fileBuffer, previewSize));
        return;
      }

      const hasFinalStatus = (() => {
        const matches = [...buffer.matchAll(/ICAP\/1\.0\s+(\d+)/gi)];
        return matches.some((m) => Number(m[1]) !== 100);
      })();

      if (hasFinalStatus) {
        finish(null, buffer);
      }
    });

    socket.on('close', () => {
      if (buffer) finish(null, buffer);
    });
  });

async function scanFileViaCli(filePath, opts) {
  const args = [
    '-i', opts.host,
    '-p', String(opts.port),
    '-s', opts.service,
    '-f', filePath,
    '-req', opts.reqUrl,
    '-method', 'POST',
    '-no204',
    '-v',
  ];

  try {
    const { stdout, stderr } = await execFileAsync('c-icap-client', args, {
      maxBuffer: 10 * 1024 * 1024,
    });
    return `${stdout}\n${stderr}`;
  } catch (err) {
    const output = `${err.stdout || ''}\n${err.stderr || ''}`.trim();
    if (err.code === 'ENOENT') {
      throw new Error('c-icap-client not found — use default --method tcp');
    }
    if (parseIcapResponse(output).infected) return output;
    throw new Error(output || err.message || 'c-icap-client failed');
  }
}

async function main() {
  const opts = parseArgs();
  const resolved = resolveExistingFile(opts.filePath);
  const fileBuffer = fs.readFileSync(resolved);

  console.log(`Scanning:    ${resolved} (${fileBuffer.length} bytes)`);
  console.log(`ICAP server: ${opts.host}:${opts.port}`);
  console.log(`Service:     ${opts.service}`);
  console.log(`Method:      ${opts.method} (remote TCP — no need to SSH into ICAP VM)`);
  console.log('---');

  const output = opts.method === 'cli'
    ? await scanFileViaCli(resolved, opts)
    : await scanFileViaTcp({ ...opts, fileBuffer });

  if (output) {
    console.log(String(output).trim());
    console.log('---');
  }

  const verdict = parseIcapResponse(output);
  console.log('Verdict:', JSON.stringify(verdict, null, 2));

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
