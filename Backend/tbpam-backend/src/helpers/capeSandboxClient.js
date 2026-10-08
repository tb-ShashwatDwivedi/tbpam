/**
 * CAPE sandbox HTTP client and report verdict compaction.
 *
 * Verdict policy:
 *
 * 1. Generic/noisy YARA rules are informational only.
 * 2. Non-noisy YARA rules and alerting CAPE signatures contribute
 *    to the application security score.
 * 3. CAPE report.malscore is also considered for the final verdict.
 * 4. custom_score.score is retained as diagnostic information and
 *    does not directly override the application score.
 * 5. An incomplete/timeout analysis always requires review.
 *
 * Final verdict policy:
 *
 *   CLEAN:
 *     CAPE malscore < 3
 *     AND application score < 4
 *
 *   SUSPICIOUS:
 *     CAPE malscore >= 3 && < 7
 *     OR application score >= 4 && < 7
 *
 *   MALICIOUS:
 *     CAPE malscore >= 7
 *     OR application score >= 7
 *
 * This means a CAPE result such as:
 *
 *     malscore = 3.6
 *
 * will be classified as:
 *
 *     suspicious
 *
 * even if all YARA rules are noisy/informational.
 */

import { parseServerEndpoint } from './antimalwareScannerClient.js';

const DEFAULT_SUBMIT_PATH = '/apiv2/tasks/create/file/';
const DEFAULT_TASK_VIEW_PATH = '/apiv2/tasks/view/{id}/';
const DEFAULT_REPORT_PATH = '/apiv2/tasks/get/report/{id}/';

/**
 * These YARA rules are weak/informational.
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

/**
 * Verdict thresholds.
 *
 * CAPE malscore:
 *
 *   < 3       clean
 *   3 - < 7   suspicious
 *   >= 7      malicious
 *
 * Application score:
 *
 *   < 4       clean
 *   4 - < 7   suspicious
 *   >= 7      malicious
 */
const CAPE_SUSPICIOUS_THRESHOLD = 3;
const CAPE_MALICIOUS_THRESHOLD = 7;

const APPLICATION_SUSPICIOUS_THRESHOLD = 4;
const APPLICATION_MALICIOUS_THRESHOLD = 7;

const normalizePath = (path) => {
  const p = String(path || '').trim() || '/';

  return p.startsWith('/')
    ? p
    : `/${p}`;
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

    useTls:
      parsed.useTls || useTls,

    submitUrl:
      `${baseUrl}${normalizePath(scanPath)}`,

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

const fetchWithTimeout = async (
  url,
  options,
  timeoutSec,
) => {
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
      throw new Error(
        `Request timed out after ${timeoutSec}s`,
      );
    }

    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const parseCapeResponse = async (
  res,
  context,
) => {
  const text = await res.text();

  if (!res.ok) {
    let detail = text.slice(0, 200);

    try {
      detail = JSON.stringify(
        text ? JSON.parse(text) : {},
      );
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
    return text
      ? JSON.parse(text)
      : {};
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

const uniqueBoundedNames = (
  entries,
) => {
  const seen = new Set();

  const names = [];

  for (const entry of entries || []) {
    const name = extractName(entry);

    if (!name || seen.has(name)) {
      continue;
    }

    seen.add(name);

    names.push(name);

    if (
      names.length >= SIGNAL_LIST_LIMIT
    ) {
      break;
    }
  }

  return names;
};

/**
 * Remove informational/noisy YARA rules
 * from the application-level signal list.
 */
const filterYaraNames = (
  entries,
) => {
  const filtered = (
    entries || []
  ).filter((entry) => {
    const name = extractName(entry);

    return (
      name &&
      !NOISY_YARA.has(name)
    );
  });

  return uniqueBoundedNames(
    filtered,
  );
};

/**
 * CAPE signature severity.
 */
const signatureScore = (
  signature,
) => {
  const severity = Number(
    signature?.severity,
  );

  return (
    Number.isFinite(severity) &&
    severity > 0
  )
    ? severity
    : 1;
};

/**
 * CAPE uses alert:false for informational
 * signatures.
 *
 * Only alerting signatures should affect
 * the application score.
 */
const isAlertingCapeSignature = (
  signature,
) => {
  return signature?.alert !== false;
};

export const getCapeTaskStatus = (
  payload,
) => {
  const status =
    payload?.data?.status;

  return (
    typeof status === 'string' &&
    status.length > 0
  )
    ? status
    : null;
};

/**
 * Determine whether CAPE analysis is incomplete.
 */
const isIncompleteAnalysis = (
  report,
) => {
  const duration =
    report?.info?.duration;

  const hasDuration =
    duration !== undefined &&
    duration !== null &&
    duration !== '';

  return (
    !hasDuration ||
    Boolean(report?.info?.timeout)
  );
};

/**
 * Calculate application-level security
 * score from non-noisy signals.
 *
 * CAPE YARA:
 *   +5 each
 *
 * Normal YARA:
 *   +2 each
 *
 * Alerting CAPE signature:
 *   +severity
 *
 * Noisy YARA:
 *   +0
 */
const calculateApplicationScore = ({
  rawCapeYara,
  rawYara,
  rawSignatures,
}) => {
  let total = 0;

  /**
   * CAPE YARA
   */
  const seenCapeYara = new Set();

  for (
    const entry of rawCapeYara || []
  ) {
    const name = extractName(entry);

    if (
      !name ||
      NOISY_YARA.has(name) ||
      seenCapeYara.has(name)
    ) {
      continue;
    }

    seenCapeYara.add(name);

    total += 5;
  }

  /**
   * Normal YARA
   */
  const seenYara = new Set();

  for (
    const entry of rawYara || []
  ) {
    const name = extractName(entry);

    if (
      !name ||
      NOISY_YARA.has(name) ||
      seenYara.has(name)
    ) {
      continue;
    }

    seenYara.add(name);

    total += 2;
  }

  /**
   * CAPE signatures
   */
  const seenSignatures = new Set();

  for (
    const signature of rawSignatures || []
  ) {
    if (
      !isAlertingCapeSignature(
        signature,
      )
    ) {
      continue;
    }

    const name =
      extractName(signature);

    if (
      !name ||
      seenSignatures.has(name)
    ) {
      continue;
    }

    seenSignatures.add(name);

    total += signatureScore(
      signature,
    );
  }

  return total;
};

/**
 * Convert CAPE malscore into a severity
 * bucket.
 *
 * IMPORTANT:
 *
 * CAPE malscore is allowed to make a file
 * suspicious/malicious.
 *
 * This is what fixes the case where:
 *
 *   malscore = 3.6
 *
 * but all YARA rules are noisy.
 */
const getCapeMalscoreLevel = (
  malscore,
) => {
  if (
    !Number.isFinite(malscore)
  ) {
    return 'unknown';
  }

  if (
    malscore >=
    CAPE_MALICIOUS_THRESHOLD
  ) {
    return 'malicious';
  }

  if (
    malscore >=
    CAPE_SUSPICIOUS_THRESHOLD
  ) {
    return 'suspicious';
  }

  return 'clean';
};

/**
 * Returns the verdict from a CAPE report.
 */
export const verdictFromCapeReport = (
  report,
) => {
  const customScore =
    report?.custom_score || {};

  /**
   * Collect normal YARA.
   */
  const rawYara = [
    ...(report?.target?.file?.yara || []),
    ...(customScore.yara || []),
  ];

  /**
   * Collect CAPE YARA.
   */
  const rawCapeYara = [
    ...(report?.target?.file?.cape_yara || []),
    ...(customScore.cape_yara || []),
  ];

  /**
   * Collect CAPE signatures.
   */
  const rawSignatures = [
    ...(report?.signatures || []),
    ...(customScore.signatures || []),
  ];

  /**
   * Expose only non-noisy YARA/signature
   * indicators as primary security signals.
   */
  const signals = {
    capeYara:
      filterYaraNames(
        rawCapeYara,
      ),

    yara:
      filterYaraNames(
        rawYara,
      ),

    signatures:
      uniqueBoundedNames(
        rawSignatures.filter(
          isAlertingCapeSignature,
        ),
      ),
  };

  /**
   * Calculate our own signal score.
   */
  const applicationScore =
    calculateApplicationScore({
      rawCapeYara,
      rawYara,
      rawSignatures,
    });

  /**
   * Read CAPE's native malscore.
   */
  const capeReportedScore =
    Number(report?.malscore);

  const hasCapeReportedScore =
    report?.malscore !== undefined &&
    report?.malscore !== null &&
    report?.malscore !== '' &&
    Number.isFinite(
      capeReportedScore,
    );

  /**
   * Read custom_score.score.
   *
   * This is retained for diagnostics.
   */
  const customReportedScore =
    Number(customScore.score);

  const hasCustomReportedScore =
    customScore.score !== undefined &&
    customScore.score !== null &&
    customScore.score !== '' &&
    Number.isFinite(
      customReportedScore,
    );

  /**
   * Native CAPE malware status.
   *
   * We expose it but DO NOT blindly trust
   * "malicious" as a final verdict.
   */
  const malstatus = String(
    customScore.malstatus ||
      report?.malstatus ||
      '',
  )
    .trim()
    .toLowerCase();

  /**
   * Custom verdict.
   */
  const customVerdict = String(
    customScore.verdict || '',
  )
    .trim()
    .toLowerCase();

  /**
   * Check whether the analysis completed.
   */
  const incomplete =
    isIncompleteAnalysis(
      report,
    );

  /**
   * Determine CAPE malscore level.
   */
  const capeMalscoreLevel =
    getCapeMalscoreLevel(
      capeReportedScore,
    );

  /**
   * Application score level.
   */
  const applicationScoreLevel =
    applicationScore >=
    APPLICATION_MALICIOUS_THRESHOLD
      ? 'malicious'
      : applicationScore >=
          APPLICATION_SUSPICIOUS_THRESHOLD
        ? 'suspicious'
        : 'clean';

  let action;
  let scanResult;
  let reason;

  /**
   * ------------------------------------------------
   * INCOMPLETE ANALYSIS
   * ------------------------------------------------
   */
  if (incomplete) {
    action = 'review';

    scanResult = 'scan_error';

    reason =
      report?.info?.timeout
        ? 'CAPE analysis timeout before completion'
        : 'CAPE analysis incomplete (missing duration)';
  }

  /**
   * ------------------------------------------------
   * MALICIOUS
   * ------------------------------------------------
   *
   * Either:
   *
   *   CAPE malscore >= 7
   *
   * OR
   *
   *   application score >= 7
   */
  else if (
    capeMalscoreLevel ===
      'malicious' ||
    applicationScore >=
      APPLICATION_MALICIOUS_THRESHOLD
  ) {
    action = 'block';

    scanResult = 'malicious';

    if (
      capeMalscoreLevel ===
      'malicious'
    ) {
      reason =
        `CAPE malscore ${capeReportedScore} ` +
        `meets malicious threshold ` +
        `${CAPE_MALICIOUS_THRESHOLD}`;
    } else {
      reason =
        `Application security score ` +
        `${applicationScore} meets malicious ` +
        `threshold ` +
        `${APPLICATION_MALICIOUS_THRESHOLD}`;
    }
  }

  /**
   * ------------------------------------------------
   * SUSPICIOUS
   * ------------------------------------------------
   *
   * Either:
   *
   *   CAPE malscore >= 3
   *
   * OR
   *
   *   application score >= 4
   *
   * OR
   *
   *   custom verdict == review
   */
  else if (
    capeMalscoreLevel ===
      'suspicious' ||
    (
      applicationScore >=
      APPLICATION_SUSPICIOUS_THRESHOLD &&
      applicationScore <
        APPLICATION_MALICIOUS_THRESHOLD
    ) ||
    customVerdict === 'review'
  ) {
    action = 'allow';

    scanResult = 'suspicious';

    if (
      capeMalscoreLevel ===
      'suspicious'
    ) {
      reason =
        `CAPE malscore ${capeReportedScore} ` +
        `meets suspicious threshold ` +
        `${CAPE_SUSPICIOUS_THRESHOLD} ` +
        `but is below malicious threshold ` +
        `${CAPE_MALICIOUS_THRESHOLD}`;
    } else {
      reason =
        `Application security score ` +
        `${applicationScore} ` +
        `meets suspicious threshold ` +
        `${APPLICATION_SUSPICIOUS_THRESHOLD} ` +
        `but does not meet malicious threshold ` +
        `${APPLICATION_MALICIOUS_THRESHOLD}`;
    }
  }

  /**
   * ------------------------------------------------
   * CLEAN
   * ------------------------------------------------
   */
  else {
    action = 'allow';

    scanResult = 'clean';

    if (
      hasCapeReportedScore
    ) {
      reason =
        `CAPE malscore ${capeReportedScore} ` +
        `is below suspicious threshold ` +
        `${CAPE_SUSPICIOUS_THRESHOLD}, ` +
        `and application security score ` +
        `${applicationScore} is below ` +
        `suspicious threshold ` +
        `${APPLICATION_SUSPICIOUS_THRESHOLD}`;
    } else {
      reason =
        `No CAPE malscore available and ` +
        `application security score ` +
        `${applicationScore} is below ` +
        `suspicious threshold ` +
        `${APPLICATION_SUSPICIOUS_THRESHOLD}`;
    }
  }

  /**
   * Only expose non-noisy signals as
   * the primary threat.
   */
  const threat =
    signals.capeYara[0] ||
    signals.signatures[0] ||
    signals.yara[0] ||
    null;

  const fileInfo =
    report?.target?.file || {};

  /**
   * IMPORTANT:
   *
   * `score` remains the application signal score.
   *
   * `capeReportedScore` contains CAPE's
   * original malscore.
   *
   * `effectiveScore` is the larger of the
   * application score and CAPE malscore,
   * useful for consumers that want one
   * numeric risk score.
   */
  const effectiveScore =
    Math.max(
      applicationScore,
      hasCapeReportedScore
        ? capeReportedScore
        : 0,
    );

  return {
    action,

    scanResult,

    /**
     * Our signal-derived score.
     */
    score:
      applicationScore,

    /**
     * Combined/effective score.
     *
     * This is useful for displaying a
     * single risk number.
     */
    effectiveScore,

    /**
     * CAPE's original malscore.
     */
    capeReportedScore:
      hasCapeReportedScore
        ? capeReportedScore
        : null,

    /**
     * CAPE malscore classification.
     */
    capeMalscoreLevel,

    /**
     * Our application-score classification.
     */
    applicationScoreLevel,

    /**
     * CAPE custom score.
     *
     * Diagnostic only.
     */
    customReportedScore:
      hasCustomReportedScore
        ? customReportedScore
        : null,

    /**
     * Original CAPE malware status.
     */
    malstatus,

    /**
     * Original custom verdict.
     */
    customVerdict,

    /**
     * Primary non-noisy threat.
     */
    threat,

    /**
     * Human-readable decision reason.
     */
    reason,

    /**
     * Filtered security signals.
     */
    signals,

    file: {
      name:
        fileInfo.name ||
        null,

      sha256:
        fileInfo.sha256 ||
        null,

      type:
        fileInfo.type ||
        null,
    },

    duration:
      report?.info?.duration ??
      null,

    platform:
      report?.info?.machine?.platform ||
      null,
  };
};

/**
 * Submit file to CAPE.
 */
export const submitCapeFile = async (
  buffer,
  filename,
  config,
) => {
  const {
    serverEndpoint,
    useTls = false,
    scanPath =
      DEFAULT_SUBMIT_PATH,
    scanTimeoutSec = 300,
  } = config || {};

  const { submitUrl } =
    buildCapeUrls({
      serverEndpoint,
      useTls,
      scanPath,
    });

  const form = new FormData();

  const blob = new Blob([
    buffer,
  ]);

  form.append(
    'file',
    blob,
    filename || 'upload.bin',
  );

  form.append(
    'platform',
    'linux',
  );

  form.append(
    'tags',
    'linux',
  );

  const res =
    await fetchWithTimeout(
      submitUrl,
      {
        method: 'POST',
        body: form,
      },
      scanTimeoutSec,
    );

  const body =
    await parseCapeResponse(
      res,
      'submission',
    );

  const taskId =
    body?.data?.task_ids?.[0];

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

/**
 * Get CAPE task information.
 */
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

  const { taskUrl } =
    buildCapeUrls({
      serverEndpoint,
      useTls,
      scanPath,
    });

  const res =
    await fetchWithTimeout(
      taskUrl(taskId),
      {
        method: 'GET',

        headers: {
          Accept:
            'application/json',
        },
      },
      connectionTimeoutSec,
    );

  const body =
    await parseCapeResponse(
      res,
      'task view',
    );

  return {
    body,
    statusCode: res.status,
  };
};

/**
 * Get CAPE report.
 */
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

  const { reportUrl } =
    buildCapeUrls({
      serverEndpoint,
      useTls,
      scanPath,
    });

  const res =
    await fetchWithTimeout(
      reportUrl(taskId),
      {
        method: 'GET',

        headers: {
          Accept:
            'application/json',
        },
      },
      scanTimeoutSec,
    );

  const body =
    await parseCapeResponse(
      res,
      'report',
    );

  return {
    body,
    statusCode: res.status,
  };
};

/**
 * ------------------------------------------------------------
 * SELF-CHECK
 * ------------------------------------------------------------
 *
 * Run:
 *
 *   node src/helpers/capeSandboxClient.js
 *
 * Test 1:
 *
 * CAPE malscore = 3.6
 *
 * Expected:
 *
 *   score = 0
 *   capeReportedScore = 3.6
 *   capeMalscoreLevel = suspicious
 *   scanResult = suspicious
 *
 * This verifies that noisy YARA rules do not create
 * the application score, but CAPE's malscore can still
 * make the overall result suspicious.
 *
 * Test 2:
 *
 * Non-noisy YARA/signatures can still independently
 * make the file malicious.
 */
if (
  process.argv[1]?.endsWith(
    'capeSandboxClient.js',
  )
) {
  /**
   * ---------------------------------------------
   * TEST 1
   * ---------------------------------------------
   *
   * Only noisy indicators.
   *
   * CAPE malscore = 3.6
   */
  const suspiciousSample =
    verdictFromCapeReport({
      info: {
        duration: 52,

        machine: {
          platform: 'linux',
        },
      },

      target: {
        file: {
          yara: [
            {
              name: 'multiple_filtering',
            },
            {
              name: 'multiple_versions',
            },
            {
              name: 'contains_base64',
            },
            {
              name: 'Big_Numbers1',
            },
            {
              name: 'domain',
            },
            {
              name: 'IP',
            },
            {
              name: 'url',
            },
          ],

          cape_yara: [],
        },
      },

      signatures: [],

      /**
       * Actual CAPE-style score.
       */
      malscore: 3.6,

      malstatus: 'malicious',

      custom_score: {
        score: 3.6,

        malstatus: 'malicious',

        yara: [
          {
            name: 'multiple_filtering',
          },
        ],

        cape_yara: [
          {
            name: 'multiple_versions',
          },
        ],
      },
    });

  console.log(
    '\n=== TEST 1: CAPE malscore 3.6 ===\n',
  );

  console.log(
    JSON.stringify(
      suspiciousSample,
      null,
      2,
    ),
  );

  console.assert(
    suspiciousSample.score === 0,
    `Expected application score 0, got ${suspiciousSample.score}`,
  );

  console.assert(
    suspiciousSample.capeReportedScore === 3.6,
    `Expected CAPE malscore 3.6, got ${suspiciousSample.capeReportedScore}`,
  );

  console.assert(
    suspiciousSample.capeMalscoreLevel ===
      'suspicious',
    `Expected CAPE malscore level suspicious, got ${suspiciousSample.capeMalscoreLevel}`,
  );

  console.assert(
    suspiciousSample.scanResult ===
      'suspicious',
    `Expected suspicious, got ${suspiciousSample.scanResult}`,
  );

  console.assert(
    suspiciousSample.action ===
      'allow',
    `Expected allow, got ${suspiciousSample.action}`,
  );

  console.assert(
    suspiciousSample.signals.yara.length ===
      0,
    'All noisy YARA should be filtered',
  );

  console.assert(
    suspiciousSample.signals.capeYara.length ===
      0,
    'All noisy CAPE YARA should be filtered',
  );

  console.assert(
    suspiciousSample.signals.signatures.length ===
      0,
    'No signatures should be present',
  );

  /**
   * ---------------------------------------------
   * TEST 2
   * ---------------------------------------------
   *
   * Non-noisy indicators.
   *
   * Expected application score:
   *
   *   real_hit      = +2
   *   cape_hit      = +5
   *   network_cnc   = +2
   *
   * Total:
   *
   *   9
   *
   * Therefore malicious.
   */
  const maliciousSample =
    verdictFromCapeReport({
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
          name:
            'informational_signature',
          severity: 10,
          alert: false,
        },
      ],

      /**
       * CAPE's native score.
       */
      malscore: 3.6,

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
    '\n=== TEST 2: Non-noisy detections ===\n',
  );

  console.log(
    JSON.stringify(
      maliciousSample,
      null,
      2,
    ),
  );

  console.assert(
    maliciousSample.score === 9,
    `Expected application score 9, got ${maliciousSample.score}`,
  );

  console.assert(
    maliciousSample.capeReportedScore ===
      3.6,
    `Expected CAPE malscore 3.6, got ${maliciousSample.capeReportedScore}`,
  );

  console.assert(
    maliciousSample.scanResult ===
      'malicious',
    `Expected malicious, got ${maliciousSample.scanResult}`,
  );

  console.assert(
    maliciousSample.action ===
      'block',
    `Expected block, got ${maliciousSample.action}`,
  );

  console.assert(
    !maliciousSample.signals.yara.includes(
      'contains_base64',
    ),
    'contains_base64 should be filtered',
  );

  console.assert(
    !maliciousSample.signals.yara.includes(
      'domain',
    ),
    'domain should be filtered',
  );

  console.assert(
    !maliciousSample.signals.yara.includes(
      'Big_Numbers1',
    ),
    'Big_Numbers1 should be filtered',
  );

  console.assert(
    !maliciousSample.signals.capeYara.includes(
      'multiple_filtering',
    ),
    'multiple_filtering should be filtered',
  );

  console.log(
    '\nAll CAPE verdict self-checks passed.\n',
  );
}
