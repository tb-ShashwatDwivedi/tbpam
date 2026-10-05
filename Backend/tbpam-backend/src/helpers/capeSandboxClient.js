/**
 * CAPE sandbox HTTP client and report verdict compaction.
 *
 * Verdict policy:
 * - Generic/noisy YARA rules are informational only.
 * - Only non-noisy YARA rules and alerting CAPE signatures contribute
 *   to the application score.
 * - CAPE custom_score.score and report.malscore are retained as
 *   diagnostic metadata but do not override the application score.
 * - An incomplete/timeout analysis always requires review.
 */

import { parseServerEndpoint } from './antimalwareScannerClient.js';

const DEFAULT_SUBMIT_PATH = '/apiv2/tasks/create/file/';
const DEFAULT_TASK_VIEW_PATH = '/apiv2/tasks/view/{id}/';
const DEFAULT_REPORT_PATH = '/apiv2/tasks/get/report/{id}/';

/**
 * These are weak/informational indicators.
 *
 * They must NOT independently cause a malicious verdict.
 */
const NOISY_YARA = new Set([
  'invalid_trailer_structure',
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
  'multiple_filtering',
  'multiple_versions',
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
      `${baseUrl}${DEFAULT_TASK_VIEW_PATH.replace(
        '{id}',
        encodeURIComponent(String(taskId)),
      )}`,

    reportUrl: (taskId) =>
      `${baseUrl}${DEFAULT_REPORT_PATH.replace(
        '{id}',
        encodeURIComponent(String(taskId)),
      )}`,
  };
};

const fetchWithTimeout = async (url, options, timeoutSec) => {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutSec * 1000);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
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
      // Keep raw text snippet.
    }

    const error = new Error(
      `CAPE ${context} HTTP ${res.status}: ${detail}`,
    );

    error.statusCode = res.status;
    throw error;
  }

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      `Invalid JSON from CAPE ${context} ` +
      `(HTTP ${res.status}): ${text.slice(0, 200)}`,
    );
  }
};

const extractName = (entry) => {
  if (!entry) {
    return null;
  }

  if (typeof entry === 'string') {
    return entry.trim() || null;
  }

  if (typeof entry.name === 'string') {
    return entry.name.trim() || null;
  }

  return null;
};

const uniqueBoundedNames = (entries) => {
  const seen = new Set();
  const names = [];

  for (const entry of entries || []) {
    const name = extractName(entry);

    if (!name || seen.has(name)) {
      continue;
    }

    seen.add(name);
    names.push(name);

    if (names.length >= SIGNAL_LIST_LIMIT) {
      break;
    }
  }

  return names;
};

/**
 * Removes informational/noisy YARA rules from the
 * application-level security signal list.
 */
const filterYaraNames = (entries) => {
  const filtered = (entries || []).filter((entry) => {
    const name = extractName(entry);

    return name && !NOISY_YARA.has(name);
  });

  return uniqueBoundedNames(filtered);
};

/**
 * CAPE signature severity.
 */
const signatureScore = (signature) => {
  const severity = Number(signature?.severity);

  return Number.isFinite(severity) && severity > 0
    ? severity
    : 1;
};

/**
 * CAPE sets alert:false on informational signatures.
 *
 * Only alerting signatures should affect our score.
 */
const isAlertingCapeSignature = (signature) => {
  return signature?.alert !== false;
};

export const getCapeTaskStatus = (payload) => {
  const status = payload?.data?.status;

  return typeof status === 'string' && status.length > 0
    ? status
    : null;
};

const isIncompleteAnalysis = (report) => {
  const duration = report?.info?.duration;

  const hasDuration =
    duration !== undefined &&
    duration !== null &&
    duration !== '';

  return !hasDuration || Boolean(report?.info?.timeout);
};

/**
 * Calculate application-level score.
 *
 * IMPORTANT:
 * CAPE's custom_score.score and report.malscore are NOT used
 * as the final application score.
 */
const calculateApplicationScore = ({
  rawCapeYara,
  rawYara,
  rawSignatures,
}) => {
  let total = 0;

  /**
   * CAPE YARA:
   * Only non-noisy rules count.
   */
  const seenCapeYara = new Set();

  for (const entry of rawCapeYara || []) {
    const name = extractName(entry);

    if (
      !name ||
      NOISY_YARA.has(name) ||
      seenCapeYara.has(name)
    ) {
      continue;
    }

    seenCapeYara.add(name);

    // CAPE YARA receives higher weight.
    total += 5;
  }

  /**
   * Normal YARA:
   * Only non-noisy rules count.
   */
  const seenYara = new Set();

  for (const entry of rawYara || []) {
    const name = extractName(entry);

    if (
      !name ||
      NOISY_YARA.has(name) ||
      seenYara.has(name)
    ) {
      continue;
    }

    seenYara.add(name);

    // Normal YARA receives lower weight.
    total += 2;
  }

  /**
   * CAPE signatures:
   * Only alerting signatures count.
   */
  const seenSignatures = new Set();

  for (const signature of rawSignatures || []) {
    if (!isAlertingCapeSignature(signature)) {
      continue;
    }

    const name = extractName(signature);

    if (!name || seenSignatures.has(name)) {
      continue;
    }

    seenSignatures.add(name);

    total += signatureScore(signature);
  }

  return total;
};

/**
 * Returns the verdict from a CAPE report.
 */
export const verdictFromCapeReport = (report) => {
  const customScore = report?.custom_score || {};

  const rawYara = [
    ...(report?.target?.file?.yara || []),
    ...(customScore.yara || []),
  ];

  const rawCapeYara = [
    ...(report?.target?.file?.cape_yara || []),
    ...(customScore.cape_yara || []),
  ];

  const rawSignatures = [
    ...(report?.signatures || []),
    ...(customScore.signatures || []),
  ];

  /**
   * These are what we expose to the caller.
   *
   * Noisy rules are intentionally excluded.
   */
  const signals = {
    capeYara: filterYaraNames(rawCapeYara),

    yara: filterYaraNames(rawYara),

    signatures: uniqueBoundedNames(
      rawSignatures.filter(isAlertingCapeSignature),
    ),
  };

  /**
   * Application score.
   *
   * This deliberately ignores:
   *
   *   custom_score.score
   *   report.malscore
   *
   * so that CAPE's generic heuristic score cannot override
   * our configured noisy-rule filtering.
   */
  const score = calculateApplicationScore({
    rawCapeYara,
    rawYara,
    rawSignatures,
  });

  /**
   * Preserve CAPE's original values for diagnostics.
   *
   * These are NOT used to determine our final verdict.
   */
  const capeReportedScore = Number(report?.malscore);

  const customReportedScore = Number(customScore.score);

  const hasCapeReportedScore =
    report?.malscore !== undefined &&
    report?.malscore !== null &&
    report?.malscore !== '' &&
    Number.isFinite(capeReportedScore);

  const hasCustomReportedScore =
    customScore.score !== undefined &&
    customScore.score !== null &&
    customScore.score !== '' &&
    Number.isFinite(customReportedScore);

  const malstatus = String(
    customScore.malstatus ||
    report?.malstatus ||
    '',
  )
    .trim()
    .toLowerCase();

  const customVerdict = String(
    customScore.verdict || '',
  )
    .trim()
    .toLowerCase();

  const incomplete = isIncompleteAnalysis(report);

  /**
   * IMPORTANT:
   *
   * We don't treat:
   *
   *   malstatus === "malicious"
   *
   * as sufficient by itself.
   *
   * We require our own application score to meet
   * the malicious threshold.
   */
  const MALICIOUS_THRESHOLD = 7;
  const SUSPICIOUS_THRESHOLD = 4;

  const isMalicious =
    !incomplete &&
    score >= MALICIOUS_THRESHOLD;

  const isSuspicious =
    !incomplete &&
    !isMalicious &&
    (
      score >= SUSPICIOUS_THRESHOLD ||
      customVerdict === 'review'
    );

  let action;
  let scanResult;
  let reason;

  if (incomplete) {
    action = 'review';
    scanResult = 'scan_error';

    reason = report?.info?.timeout
      ? 'CAPE analysis timeout before completion'
      : 'CAPE analysis incomplete (missing duration)';
  } else if (isMalicious) {
    action = 'block';
    scanResult = 'malicious';

    reason =
      `Application security score ${score} ` +
      `meets malicious threshold ${MALICIOUS_THRESHOLD}`;
  } else if (isSuspicious) {
    action = 'allow';
    scanResult = 'suspicious';

    reason =
      `Application security score ${score} ` +
      `meets suspicious threshold ${SUSPICIOUS_THRESHOLD}, ` +
      `but does not meet malicious threshold ${MALICIOUS_THRESHOLD}`;
  } else {
    action = 'allow';
    scanResult = 'clean';

    reason =
      `Application security score ${score} ` +
      `is below suspicious threshold ${SUSPICIOUS_THRESHOLD}`;
  }

  /**
   * Only expose non-noisy signals as the primary threat.
   */
  const threat =
    signals.capeYara[0] ||
    signals.signatures[0] ||
    signals.yara[0] ||
    null;

  const fileInfo = report?.target?.file || {};

  return {
    action,
    scanResult,

    /**
     * Application-calculated score.
     */
    score,

    /**
     * CAPE's original values are retained for debugging/auditing.
     * They DO NOT override `score`.
     */
    capeReportedScore:
      hasCapeReportedScore
        ? capeReportedScore
        : null,

    customReportedScore:
      hasCustomReportedScore
        ? customReportedScore
        : null,

    malstatus,

    customVerdict,

    threat,

    reason,

    signals,

    file: {
      name: fileInfo.name || null,
      sha256: fileInfo.sha256 || null,
      type: fileInfo.type || null,
    },

    duration:
      report?.info?.duration ?? null,

    platform:
      report?.info?.machine?.platform || null,
  };
};

export const submitCapeFile = async (
  buffer,
  filename,
  config,
) => {
  const {
    serverEndpoint,
    useTls = false,
    scanPath = DEFAULT_SUBMIT_PATH,
    scanTimeoutSec = 300,
  } = config || {};

  const { submitUrl } = buildCapeUrls({
    serverEndpoint,
    useTls,
    scanPath,
  });

  const form = new FormData();

  const blob = new Blob([buffer]);

  form.append(
    'file',
    blob,
    filename || 'upload.bin',
  );

  form.append('platform', 'linux');
  form.append('tags', 'linux');

  const res = await fetchWithTimeout(
    submitUrl,
    {
      method: 'POST',
      body: form,
    },
    scanTimeoutSec,
  );

  const body = await parseCapeResponse(
    res,
    'submission',
  );

  const taskId = body?.data?.task_ids?.[0];

  if (
    taskId === undefined ||
    taskId === null ||
    taskId === ''
  ) {
    throw new Error(
      'CAPE submission response missing task ID',
    );
  }

  return {
    taskId,
    statusCode: res.status,
  };
};

export const getCapeTask = async (
  taskId,
  config,
) => {
  const {
    serverEndpoint,
    useTls = false,
    scanPath,
    connectionTimeoutSec = 30,
  } = config || {};

  const { taskUrl } = buildCapeUrls({
    serverEndpoint,
    useTls,
    scanPath,
  });

  const res = await fetchWithTimeout(
    taskUrl(taskId),
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
    connectionTimeoutSec,
  );

  const body = await parseCapeResponse(
    res,
    'task view',
  );

  return {
    body,
    statusCode: res.status,
  };
};

export const getCapeReport = async (
  taskId,
  config,
) => {
  const {
    serverEndpoint,
    useTls = false,
    scanPath,
    scanTimeoutSec = 300,
  } = config || {};

  const { reportUrl } = buildCapeUrls({
    serverEndpoint,
    useTls,
    scanPath,
  });

  const res = await fetchWithTimeout(
    reportUrl(taskId),
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    },
    scanTimeoutSec,
  );

  const body = await parseCapeResponse(
    res,
    'report',
  );

  return {
    body,
    statusCode: res.status,
  };
};

/**
 * Self-check.
 *
 * Run:
 *
 *   node src/helpers/capeSandboxClient.js
 *
 * Expected result:
 *
 *   score = 2
 *   scanResult = suspicious
 *
 * because "real_hit" is intentionally included.
 *
 * The noisy indicators must contribute ZERO points.
 */
if (
  process.argv[1]?.endsWith(
    'capeSandboxClient.js',
  )
) {
  const sample = verdictFromCapeReport({
    info: {
      duration: 30,
      machine: {
        platform: 'linux',
      },
    },

    target: {
      file: {
        yara: [
          {
            name: 'contains_base64',
          },
          {
            name: 'domain',
          },
          {
            name: 'Big_Numbers1',
          },
          {
            name: 'invalid_trailer_structure',
          },
          {
            name: 'real_hit',
          },
        ],

        cape_yara: [
          {
            name: 'multiple_filtering',
          },
          {
            name: 'cape_hit',
          },
        ],
      },
    },

    signatures: [
      {
        name: 'network_cnc',
        severity: 2,
        alert: true,
      },
      {
        name: 'informational_signature',
        severity: 10,
        alert: false,
      },
    ],

    /**
     * Deliberately set high to verify that CAPE's
     * reported score does not override our score.
     */
    malscore: 10,

    malstatus: 'malicious',

    custom_score: {
      score: 10,
      malstatus: 'malicious',

      yara: [
        {
          name: 'contains_base64',
        },
      ],

      cape_yara: [
        {
          name: 'Big_Numbers1',
        },
      ],
    },
  });

  console.log(
    JSON.stringify(sample, null, 2),
  );

  console.assert(
    sample.score === 9,
    `Expected application score 9, got ${sample.score}`,
  );

  console.assert(
    sample.capeReportedScore === 10,
    'Expected CAPE reported score to remain 10',
  );

  console.assert(
    sample.customReportedScore === 10,
    'Expected custom reported score to remain 10',
  );

  console.assert(
    sample.scanResult === 'malicious',
    `Expected malicious, got ${sample.scanResult}`,
  );

  console.assert(
    !sample.signals.yara.includes(
      'contains_base64',
    ),
    'contains_base64 should be filtered',
  );

  console.assert(
    !sample.signals.yara.includes('domain'),
    'domain should be filtered',
  );

  console.assert(
    !sample.signals.yara.includes(
      'Big_Numbers1',
    ),
    'Big_Numbers1 should be filtered',
  );

  console.assert(
    !sample.signals.capeYara.includes(
      'multiple_filtering',
    ),
    'multiple_filtering should be filtered',
  );
}
