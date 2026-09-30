import { afterEach, describe, expect, it, jest } from '@jest/globals';

const {
  getCapeTaskStatus,
  verdictFromCapeReport,
  submitCapeFile,
  getCapeTask,
  getCapeReport,
} = await import('../../src/helpers/capeSandboxClient.js');

const originalFetch = global.fetch;

const jsonResponse = (status, body, textOverride) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => textOverride ?? JSON.stringify(body),
});

const baseConfig = {
  serverEndpoint: 'http://192.168.0.10:8000',
  useTls: false,
  scanPath: '/apiv2/tasks/create/file/',
  connectionTimeoutSec: 5,
  scanTimeoutSec: 300,
};

describe('getCapeTaskStatus', () => {
  it('reads data.status and ignores guest.status stopping', () => {
    expect(getCapeTaskStatus({ data: { status: 'reported', guest: { status: 'stopping' } } })).toBe(
      'reported',
    );
    expect(getCapeTaskStatus({ data: { status: 'running', guest: { status: 'stopping' } } })).toBe(
      'running',
    );
  });

  it('returns null when status is missing', () => {
    expect(getCapeTaskStatus({})).toBeNull();
    expect(getCapeTaskStatus({ data: {} })).toBeNull();
    expect(getCapeTaskStatus(null)).toBeNull();
  });
});

describe('verdictFromCapeReport', () => {
  it('filters noisy YARA, ignores statistics.signatures, and deduplicates', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 30, machine: { platform: 'linux' } },
      target: {
        file: {
          name: 'sample.bin',
          sha256: 'abc123',
          type: 'PE32',
          yara: [
            { name: 'contains_base64' },
            { name: 'real_hit' },
            { name: 'real_hit' },
            { name: 'domain' },
          ],
          cape_yara: [{ name: 'cape_hit' }, { name: 'url' }],
        },
      },
      signatures: [{ name: 'network_cnc', severity: 2 }],
      malscore: 9,
      custom_score: { score: 9, verdict: 'block', malstatus: 'Malicious' },
      statistics: { signatures: [{ name: 'timing_only' }] },
    });

    expect(verdict.signals).toEqual({
      capeYara: ['cape_hit'],
      yara: ['real_hit'],
      signatures: ['network_cnc'],
    });
    expect(verdict.score).toBe(9);
    expect(verdict.action).toBe('block');
    expect(verdict.scanResult).toBe('malicious');
    expect(verdict.file).toEqual({ name: 'sample.bin', sha256: 'abc123', type: 'PE32' });
    expect(verdict.duration).toBe(30);
    expect(verdict.platform).toBe('linux');
  });

  it('filters noisy YARA before capping so real hits are not displaced', () => {
    const noisyNames = [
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
    ];
    const yara = [
      ...noisyNames.map((name) => ({ name })),
      ...Array.from({ length: 40 }, (_, i) => ({ name: `keeper_${i}` })),
      { name: 'real_hit' },
    ];
    const verdict = verdictFromCapeReport({
      info: { duration: 10, machine: { platform: 'linux' } },
      target: { file: { yara } },
      signatures: [],
    });

    expect(verdict.signals.yara).toContain('real_hit');
    expect(verdict.signals.yara.at(-1)).toBe('real_hit');
    expect(verdict.score).toBe(82);
  });

  it('caps each signal list at 50 names', () => {
    const yara = Array.from({ length: 60 }, (_, i) => ({ name: `yara_${i}` }));
    const capeYara = Array.from({ length: 55 }, (_, i) => ({ name: `cape_${i}` }));
    const signatures = Array.from({ length: 70 }, (_, i) => ({ name: `sig_${i}`, severity: 1 }));

    const verdict = verdictFromCapeReport({
      info: { duration: 10, machine: { platform: 'linux' } },
      target: { file: { yara, cape_yara: capeYara } },
      signatures,
    });

    expect(verdict.signals.yara).toHaveLength(50);
    expect(verdict.signals.capeYara).toHaveLength(50);
    expect(verdict.signals.signatures).toHaveLength(50);
  });

  it('scores behavioral signatures but allows suspicious results without malicious status', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 20, machine: { platform: 'linux' } },
      target: { file: {} },
      signatures: [
        { name: 'low', severity: 0 },
        { name: 'high', severity: 3 },
      ],
    });

    expect(verdict.score).toBe(4);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('suspicious');
  });

  it('ignores CAPE informational signatures (alert:false) such as benign text uploads', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 17, machine: { platform: 'linux' } },
      malscore: 4.6,
      target: {
        file: {
          name: 'api-template.http',
          type: 'ASCII text, with no line terminators',
          yara: [{ name: 'domain', meta: { author: 'test' } }],
          cape_yara: [],
        },
      },
      signatures: [
        { name: 'stealth_network', severity: 1, alert: false },
        { name: 'reads_files', severity: 1, alert: false },
        { name: 'drops_files', severity: 2, alert: false, data: [] },
        { name: 'writes_files', severity: 2, alert: false },
        { name: 'binary_yara', severity: 3, alert: false },
      ],
    });

    expect(verdict.signals.signatures).toEqual([]);
    expect(verdict.score).toBe(0);
    expect(verdict.scanResult).toBe('clean');
    expect(verdict.action).toBe('allow');
  });

  it('allows low-malscore reports containing only the specified noisy CAPE YARA hits', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 0.19, machine: { platform: 'linux' } },
      malscore: 5,
      malstatus: 'Suspicious',
      target: {
        file: {
          cape_yara: [
            { name: 'invalid_trailer_structure' },
            { name: 'contains_base64' },
            { name: 'Big_Numbers1' },
            { name: 'domain' },
          ],
        },
      },
      signatures: [],
    });

    expect(verdict.score).toBe(0);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('suspicious');
    expect(verdict.signals.capeYara).toEqual([]);
  });

  it('blocks alert:true signatures only when CAPE marks the result malicious at score 7+', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 17, machine: { platform: 'linux' } },
      malscore: 4.6,
      custom_score: { score: 7, verdict: 'block', malstatus: 'Malicious' },
      target: { file: { name: 'evil.bin' } },
      signatures: [
        { name: 'stealth_network', severity: 1, alert: false },
        { name: 'cnc_communication', severity: 3, alert: true },
        { name: 'persistence_registry', severity: 3, alert: true },
        { name: 'ransomware_file_encryption', severity: 3, alert: true },
      ],
    });

    expect(verdict.scanResult).toBe('malicious');
    expect(verdict.action).toBe('block');
    expect(verdict.score).toBeGreaterThanOrEqual(7);
  });

  it('returns clean for score below 4', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 15, machine: { platform: 'linux' } },
      target: { file: { yara: [{ name: 'minor' }] } },
      signatures: [],
    });

    expect(verdict.score).toBe(2);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('clean');
  });

  it('uses malscore even when no YARA or signature hits are present', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 15, machine: { platform: 'linux' } },
      malscore: 8,
      malstatus: 'Malicious',
      target: { file: { name: 'sample.bin' } },
      signatures: [],
    });

    expect(verdict.score).toBe(8);
    expect(verdict.action).toBe('block');
    expect(verdict.scanResult).toBe('malicious');
  });

  it('allows a completed Suspicious CAPE report with score 5', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 0.19, machine: { platform: 'windows' } },
      malscore: 5,
      malstatus: 'Suspicious',
      custom_score: {
        score: 5,
        verdict: 'review',
        malstatus: 'Suspicious',
        cape_yara: ['invalid_trailer_structure'],
        yara: [],
        signatures: [],
        native_malscore: 0,
      },
      target: { file: { name: 'sample.pdf', cape_yara: [{ name: 'invalid_trailer_structure' }] } },
      signatures: [],
    });

    expect(verdict.score).toBe(5);
    expect(verdict.malstatus).toBe('suspicious');
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('suspicious');
  });

  it('blocks only explicit Malicious CAPE reports with score at least 7', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 20 },
      malscore: 7,
      custom_score: { score: 7, verdict: 'block', malstatus: 'Malicious' },
      target: { file: {} },
      signatures: [],
    });

    expect(verdict.score).toBe(7);
    expect(verdict.malstatus).toBe('malicious');
    expect(verdict.action).toBe('block');
    expect(verdict.scanResult).toBe('malicious');
  });

  it('does not block an explicit Malicious label below score 7', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 20 },
      malscore: 6.9,
      custom_score: { score: 6.9, verdict: 'review', malstatus: 'Malicious' },
      target: { file: {} },
      signatures: [],
    });

    expect(verdict.score).toBe(6.9);
    expect(verdict.malstatus).toBe('malicious');
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('suspicious');
  });

  it('does not block high scores without explicit Malicious CAPE status', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 20 },
      malscore: 9,
      custom_score: { score: 9, verdict: 'review', malstatus: 'Suspicious' },
      target: { file: {} },
      signatures: [],
    });

    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('suspicious');
  });

  it('does not block known malware family names without explicit malicious status and score 7', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 15, machine: { platform: 'linux' } },
      malscore: 2,
      target: {
        file: {
          name: 'sample.bin',
          yara: [{ name: 'ransomware_file_encryption' }],
        },
      },
      signatures: [],
    });

    expect(verdict.score).toBe(2);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('clean');
  });

  it('does not block EICAR YARA names without explicit malicious status and score 7', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 15, machine: { platform: 'linux' } },
      malscore: 2,
      target: {
        file: {
          name: 'sample.txt',
          yara: [{
            name: 'EICAR_Test_File',
            meta: {
              author: 'test',
              description: 'Detects the EICAR anti-malware test file',
              cape_type: 'EICAR Test File',
            },
            strings: ['EICAR-STANDARD-ANTIVIRUS-TEST-FILE'],
          }],
        },
      },
      signatures: [],
    });

    expect(verdict.score).toBe(2);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('clean');
  });

  it('does not block YARA metadata strings without explicit malicious status and score 7', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 15, machine: { platform: 'linux' } },
      malscore: 1,
      target: {
        file: {
          name: 'sample.txt',
          yara: [{
            name: 'generic_rule',
            meta: { cape_type: 'EICAR Test File' },
            strings: ['EICAR-STANDARD-ANTIVIRUS-TEST-FILE'],
          }],
        },
      },
      signatures: [],
    });

    expect(verdict.score).toBe(2);
    expect(verdict.action).toBe('allow');
    expect(verdict.scanResult).toBe('clean');
  });

  it('marks incomplete analysis as scan_error rather than a suspicious file', () => {
    const verdict = verdictFromCapeReport({
      info: { machine: { platform: 'linux' } },
      target: { file: { cape_yara: [{ name: 'cape_hit' }] } },
      signatures: [],
    });

    expect(verdict.score).toBe(5);
    expect(verdict.action).toBe('review');
    expect(verdict.scanResult).toBe('scan_error');
    expect(verdict.reason).toMatch(/incomplete/i);
  });

  it('marks timed-out analysis as scan_error while preserving score', () => {
    const verdict = verdictFromCapeReport({
      info: { duration: 40, timeout: true, machine: { platform: 'linux' } },
      target: { file: {} },
      signatures: [{ name: 'beacon', severity: 10 }],
    });

    expect(verdict.score).toBe(10);
    expect(verdict.action).toBe('review');
    expect(verdict.scanResult).toBe('scan_error');
    expect(verdict.reason).toMatch(/timeout|incomplete/i);
  });
});

describe('CAPE HTTP client', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('submitCapeFile posts multipart data and returns taskId', async () => {
    global.fetch = jest.fn(async (url, options) => {
      expect(String(url)).toBe('http://192.168.0.10:8000/apiv2/tasks/create/file/');
      expect(options.method).toBe('POST');
      expect(options.body).toBeInstanceOf(FormData);
      const file = options.body.get('file');
      expect(file).toBeInstanceOf(Blob);
      expect(options.body.get('platform')).toBe('linux');
      expect(options.body.get('tags')).toBe('linux');
      return jsonResponse(200, { data: { task_ids: [42] } });
    });

    const result = await submitCapeFile(Buffer.from('payload'), 'evil.bin', baseConfig);
    expect(result).toEqual({ taskId: 42, statusCode: 200 });
  });

  it('getCapeTask fetches task view JSON', async () => {
    global.fetch = jest.fn(async (url) => {
      expect(String(url)).toBe('http://192.168.0.10:8000/apiv2/tasks/view/42/');
      return jsonResponse(200, { data: { status: 'running', guest: { status: 'stopping' } } });
    });

    const result = await getCapeTask(42, baseConfig);
    expect(result.statusCode).toBe(200);
    expect(getCapeTaskStatus(result.body)).toBe('running');
  });

  it('getCapeReport fetches report JSON', async () => {
    global.fetch = jest.fn(async (url) => {
      expect(String(url)).toBe('http://192.168.0.10:8000/apiv2/tasks/get/report/42/');
      return jsonResponse(200, { info: { duration: 1 }, target: { file: {} }, signatures: [] });
    });

    const result = await getCapeReport(42, baseConfig);
    expect(result.statusCode).toBe(200);
    expect(result.body.info.duration).toBe(1);
  });

  it('throws with statusCode on non-2xx responses', async () => {
    global.fetch = jest.fn(async () => jsonResponse(503, { error: 'busy' }));

    await expect(getCapeReport(99, baseConfig)).rejects.toMatchObject({
      message: expect.stringContaining('HTTP 503'),
      statusCode: 503,
    });
  });

  it('throws with statusCode on non-2xx even when body is not JSON', async () => {
    global.fetch = jest.fn(async () => jsonResponse(503, null, 'Gateway Timeout'));

    const err = await getCapeReport(99, baseConfig).catch((e) => e);
    expect(err.statusCode).toBe(503);
    expect(err.message).toMatch(/HTTP 503/);
    expect(err.message).not.toMatch(/Invalid JSON/i);
  });

  it('throws on invalid JSON', async () => {
    global.fetch = jest.fn(async () => jsonResponse(200, null, 'not-json'));

    await expect(submitCapeFile(Buffer.from('x'), 'x.bin', baseConfig)).rejects.toThrow(
      /Invalid JSON/i,
    );
  });

  it('throws when submission response lacks task ID', async () => {
    global.fetch = jest.fn(async () => jsonResponse(200, { data: { task_ids: [] } }));

    await expect(submitCapeFile(Buffer.from('x'), 'x.bin', baseConfig)).rejects.toThrow(/task ID/i);
  });

  it('throws on request timeout using configured seconds', async () => {
    global.fetch = jest.fn((_url, options) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
    );

    await expect(getCapeTask(1, { ...baseConfig, connectionTimeoutSec: 1 })).rejects.toThrow(
      /timed out after 1s/i,
    );
  });
});
