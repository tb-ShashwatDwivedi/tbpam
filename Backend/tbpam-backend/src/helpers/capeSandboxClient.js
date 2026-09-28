/**
 * CAPE sandbox HTTP client and report verdict compaction.
 * Uses native fetch/FormData/Blob — no extra dependencies.
 */

import { parseServerEndpoint } from './antimalwareScannerClient.js';

const DEFAULT_SUBMIT_PATH = '/apiv2/tasks/create/file/';
const DEFAULT_TASK_VIEW_PATH = '/apiv2/tasks/view/{id}/';
const DEFAULT_REPORT_PATH = '/apiv2/tasks/get/report/{id}/';

const NOISY_YARA = new Set([
  'domain',
  'url',
  'IP',
  'ip',
  'contains_base64',
  'contains_url',
  'Big_Numbers1',
  'Big_Numbers2',
  'Misc_Suspicious_Strings',
  'possible_includes_base64_packed_functions',
]);

const MALWARE_FAMILY_HINTS = new Set([
  'eicar',
  'eicar_test_file',
  'ransomware',
  'crypto',
  'stealer',
  'rat',
  'trojan',
  'worm',
  'exploit',
  'dropper',
  'backdoor',
  'keylogger',
  'spyware',
  'loader',
  'rootkit',
  'botnet',
  'cobalt',
  'emotet',
  'lockbit',
  'blackcat',
  'wannacry',
  'cerber',
  'teslacrypt',
  'ransomware_file_encryption',
  'persistence_registry',
  'cnc_communication',
  'persistence_service',
  'persistence_startup',
]);

const SIGNAL_LIST_LIMIT = 50;

const normalizePath = (path) => {
  const p = String(path || '').trim() || '/';
  return p.startsWith('/') ? p : `/${p}`;
};

const buildCapeUrls = ({
  serverEndpoint,
  useTls = false,
  scanPath = DEFAULT_SUBMIT_PATH,
}) => {
  const parsed = parseServerEndpoint(serverEndpoint);
  const baseUrl = parsed.baseUrl;

  return {
    baseUrl,
    useTls: parsed.useTls || useTls,
    submitUrl: `${baseUrl}${normalizePath(scanPath)}`,
    taskUrl: (taskId) =>
      `${baseUrl}${DEFAULT_TASK_VIEW_PATH.replace('{id}', encodeURIComponent(String(taskId)))}`,
    reportUrl: (taskId) =>
      `${baseUrl}${DEFAULT_REPORT_PATH.replace('{id}', encodeURIComponent(String(taskId)))}`,
  };
};

const fetchWithTimeout = async (url, options, timeoutSec) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutSec * 1000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutSec}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const parseCapeResponse = async (res, context) => {
  const text = await res.text();

  if (!res.ok) {
    let detail = text.slice(0, 200);
    try {
      detail = JSON.stringify(text ? JSON.parse(text) : {});
    } catch {
      /* keep raw text snippet */
    }
    const error = new Error(`CAPE ${context} HTTP ${res.status}: ${detail}`);
    error.statusCode = res.status;
    throw error;
  }

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid JSON from CAPE ${context} (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
};

const extractName = (entry) => {
  if (!entry) return null;
  if (typeof entry === 'string') return entry.trim() || null;
  if (typeof entry.name === 'string') return entry.name.trim() || null;
  return null;
};

const uniqueBoundedNames = (entries) => {
  const seen = new Set();
  const names = [];
  for (const entry of entries || []) {
    const name = extractName(entry);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    if (names.length >= SIGNAL_LIST_LIMIT) break;
  }
  return names;
};

const flattenYaraText = (entry) => {
  if (!entry || typeof entry !== 'object') return [];
  const chunks = [];
  if (typeof entry.name === 'string') chunks.push(entry.name);
  if (typeof entry.meta?.description === 'string') chunks.push(entry.meta.description);
  if (typeof entry.meta?.cape_type === 'string') chunks.push(entry.meta.cape_type);
  const strings = Array.isArray(entry.strings) ? entry.strings : [];
  for (const value of strings) {
    if (typeof value === 'string') chunks.push(value);
  }
  return chunks;
};

const filterYaraNames = (entries) => {
  const filtered = (entries || []).filter((entry) => {
    const name = extractName(entry);
    return name && !NOISY_YARA.has(name);
  });
  return uniqueBoundedNames(filtered);
};

const signatureScore = (signature) => {
  const severity = Number(signature?.severity);
  return Number.isFinite(severity) && severity > 0 ? severity : 1;
};

/** CAPE sets alert:false on informational matches; only alerting sigs affect score/threat. */
const isAlertingCapeSignature = (signature) => signature?.alert !== false;

export const getCapeTaskStatus = (payload) => {
  const status = payload?.data?.status;
  return typeof status === 'string' && status.length > 0 ? status : null;
};

const isIncompleteAnalysis = (report) => {
  const duration = report?.info?.duration;
  const hasDuration = duration !== undefined && duration !== null && duration !== '';
  return !hasDuration || Boolean(report?.info?.timeout);
};

export const verdictFromCapeReport = (report) => {
  const rawYara = report?.target?.file?.yara || [];
  const rawCapeYara = report?.target?.file?.cape_yara || [];
  const rawSignatures = report?.signatures || [];

  const signals = {
    capeYara: filterYaraNames(rawCapeYara),
    yara: filterYaraNames(rawYara),
    signatures: uniqueBoundedNames(rawSignatures.filter(isAlertingCapeSignature)),
  };

  const allSignalNames = [
    ...signals.capeYara,
    ...signals.yara,
    ...signals.signatures,
  ];
  const extraYaraTexts = [...(rawCapeYara || []), ...(rawYara || [])]
    .flatMap((entry) => flattenYaraText(entry));

  const malwareFamilyHit = [...allSignalNames, ...extraYaraTexts].some((name) => {
    const normalized = String(name).toLowerCase();
    return MALWARE_FAMILY_HINTS.has(normalized)
      || normalized.includes('eicar')
      || normalized.includes('malware')
      || normalized.includes('ransom');
  });

  const scoreYara = (entries, weight) => {
    const seen = new Set();
    let total = 0;
    for (const entry of entries || []) {
      const name = extractName(entry);
      if (!name || NOISY_YARA.has(name) || seen.has(name)) continue;
      seen.add(name);
      total += weight;
    }
    return total;
  };

  const scoreSignatures = (entries) => {
    const seen = new Set();
    let total = 0;
    for (const entry of entries || []) {
      if (!isAlertingCapeSignature(entry)) continue;
      const name = extractName(entry);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      total += signatureScore(entry);
    }
    return total;
  };

  const computedScore =
    scoreYara(rawCapeYara, 5) +
    scoreYara(rawYara, 2) +
    scoreSignatures(rawSignatures);

  const capeMalscore = Number(report?.malscore);
  const hasRealSignals = computedScore > 0 || malwareFamilyHit;
  const fallbackToMalscore = Number.isFinite(capeMalscore) && capeMalscore >= 8;
  let score = (hasRealSignals || fallbackToMalscore)
    && Number.isFinite(capeMalscore)
    && capeMalscore >= 0
    ? Math.max(computedScore, capeMalscore)
    : computedScore;

  if (malwareFamilyHit && score < 8) {
    score = 8;
  }

  const incomplete = isIncompleteAnalysis(report);
  let action;
  let scanResult;
  let reason;

  if (incomplete) {
    action = 'review';
    scanResult = 'suspicious';
    reason = report?.info?.timeout
      ? 'CAPE analysis timeout before completion'
      : 'CAPE analysis incomplete (missing duration)';
  } else if (score >= 8) {
    action = 'block';
    scanResult = 'malicious';
    reason = `CAPE score ${score} indicates malware`;
  } else if (score >= 4) {
    action = 'review';
    scanResult = 'suspicious';
    reason = `CAPE score ${score} requires review`;
  } else {
    action = 'allow';
    scanResult = 'clean';
    reason = `CAPE score ${score} is below review threshold`;
  }

  const threat =
    signals.capeYara[0] ||
    signals.signatures[0] ||
    signals.yara[0] ||
    null;

  const fileInfo = report?.target?.file || {};

  return {
    action,
    scanResult,
    score,
    threat,
    reason,
    signals,
    file: {
      name: fileInfo.name || null,
      sha256: fileInfo.sha256 || null,
      type: fileInfo.type || null,
    },
    duration: report?.info?.duration ?? null,
    platform: report?.info?.machine?.platform || null,
  };
};

export const submitCapeFile = async (buffer, filename, config) => {
  const {
    serverEndpoint,
    useTls = false,
    scanPath = DEFAULT_SUBMIT_PATH,
    scanTimeoutSec = 300,
  } = config || {};

  const { submitUrl } = buildCapeUrls({ serverEndpoint, useTls, scanPath });
  const form = new FormData();
  const blob = new Blob([buffer]);
  form.append('file', blob, filename || 'upload.bin');
  form.append('platform', 'linux');
  form.append('tags', 'linux');

  const res = await fetchWithTimeout(
    submitUrl,
    { method: 'POST', body: form },
    scanTimeoutSec,
  );

  const body = await parseCapeResponse(res, 'submission');

  const taskId = body?.data?.task_ids?.[0];
  if (taskId === undefined || taskId === null || taskId === '') {
    throw new Error('CAPE submission response missing task ID');
  }

  return { taskId, statusCode: res.status };
};

export const getCapeTask = async (taskId, config) => {
  const { serverEndpoint, useTls = false, scanPath, connectionTimeoutSec = 30 } = config || {};
  const { taskUrl } = buildCapeUrls({ serverEndpoint, useTls, scanPath });

  const res = await fetchWithTimeout(
    taskUrl(taskId),
    { method: 'GET', headers: { Accept: 'application/json' } },
    connectionTimeoutSec,
  );

  const body = await parseCapeResponse(res, 'task view');

  return { body, statusCode: res.status };
};

export const getCapeReport = async (taskId, config) => {
  const { serverEndpoint, useTls = false, scanPath, scanTimeoutSec = 300 } = config || {};
  const { reportUrl } = buildCapeUrls({ serverEndpoint, useTls, scanPath });

  const res = await fetchWithTimeout(
    reportUrl(taskId),
    { method: 'GET', headers: { Accept: 'application/json' } },
    scanTimeoutSec,
  );

  const body = await parseCapeResponse(res, 'report');

  return { body, statusCode: res.status };
};

// ponytail: self-check only — run `node src/helpers/capeSandboxClient.js`
if (process.argv[1]?.endsWith('capeSandboxClient.js')) {
  const sample = verdictFromCapeReport({
    info: { duration: 30, machine: { platform: 'linux' } },
    target: {
      file: {
        yara: [{ name: 'contains_base64' }, { name: 'real_hit' }],
        cape_yara: [{ name: 'cape_hit' }],
      },
    },
    signatures: [{ name: 'network_cnc', severity: 2 }],
    statistics: { signatures: [{ name: 'timing_only' }] },
  });
  console.log(JSON.stringify(sample, null, 2));
  console.assert(getCapeTaskStatus({ data: { status: 'reported', guest: { status: 'stopping' } } }) === 'reported');
}
