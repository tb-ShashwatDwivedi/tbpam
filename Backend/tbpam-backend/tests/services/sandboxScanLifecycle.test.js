import { jest } from '@jest/globals';

const mockQuery = jest.fn();
const mockGetCapeTask = jest.fn();
const mockGetCapeReport = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

const actualCape = await import('../../src/helpers/capeSandboxClient.js');
await jest.unstable_mockModule('../../src/helpers/capeSandboxClient.js', () => ({
  ...actualCape,
  getCapeTask: mockGetCapeTask,
  getCapeReport: mockGetCapeReport,
}));

const { scannerService } = await import('../../src/services/scannerService.js');
const { processSandboxScanBatch } = await import('../../src/services/sandboxScanScheduler.js');

const queuedEvent = {
  id: 64,
  sandbox_task_id: 4321,
  scan_status: 'sandbox_queued',
  sandbox_status: 'pending',
  expires_at: new Date(Date.now() + 60_000),
  scanner_id: 22,
  server_endpoint: 'http://cape:8000',
  use_tls: false,
  scan_path: '/apiv2/tasks/create/file/',
  connection_timeout_sec: 30,
  scan_timeout_sec: 300,
  failure_action: 'block',
  malware_action: 'block',
  policy_snapshot: { failureAction: 'block', malwareAction: 'block' },
};

let lastUpdate;

const mockBatchSql = ({ dueEvents = [], expiredReview = [] } = {}) => {
  lastUpdate = null;
  mockQuery.mockImplementation(async (sql, values = []) => {
    if (sql.includes("scan_status = 'expired'") && sql.includes("pending_review")) {
      return { rows: expiredReview, rowCount: expiredReview.length };
    }
    if (sql.includes("sandbox_queued") && sql.includes('SELECT')) {
      return { rows: dueEvents };
    }
    if (sql.includes('UPDATE file_scan_events') && sql.includes('WHERE id =')) {
      lastUpdate = { sql, values };
      return { rows: [{ id: values[0] }] };
    }
    throw new Error(`Unexpected SQL in lifecycle test: ${sql}`);
  });
};

const cleanReport = {
  info: { duration: 30, machine: { platform: 'linux' } },
  target: { file: { name: 'sample.pdf', sha256: 'abc', yara: [], cape_yara: [] } },
  signatures: [],
};

const maliciousReport = {
  info: { duration: 40, machine: { platform: 'linux' } },
  malscore: 7,
  custom_score: { score: 7, verdict: 'block', malstatus: 'Malicious' },
  target: {
    file: {
      name: 'evil.bin',
      cape_yara: [{ name: 'cape_hit' }, { name: 'second_cape' }],
      yara: [{ name: 'real_hit' }],
    },
  },
  signatures: [{ name: 'network_cnc', severity: 2 }],
};

describe('sandbox scan scheduler transitions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBatchSql();
  });

  test('pending/running CAPE status stays non-terminal and becomes sandbox_running', async () => {
    mockBatchSql({ dueEvents: [queuedEvent] });
    mockGetCapeTask.mockResolvedValue({
      body: { data: { status: 'running', guest: { status: 'stopping' } } },
      statusCode: 200,
    });

    await scannerService.processSandboxScanBatch();

    expect(mockGetCapeReport).not.toHaveBeenCalled();
    expect(lastUpdate.values).toEqual(expect.arrayContaining(['sandbox_running', 'running']));
  });

  test('reported clean verdict allows the transfer', async () => {
    mockBatchSql({ dueEvents: [queuedEvent] });
    mockGetCapeTask.mockResolvedValue({
      body: { data: { status: 'reported' } },
      statusCode: 200,
    });
    mockGetCapeReport.mockResolvedValue({ body: cleanReport, statusCode: 200 });

    await scannerService.processSandboxScanBatch();

    expect(mockGetCapeReport).toHaveBeenCalledTimes(1);
    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'allowed',
      'clean',
      'allowed',
    ]));
  });

  test('reported suspicious verdict below malicious threshold allows transfer', async () => {
    mockBatchSql({
      dueEvents: [{
        ...queuedEvent,
        malware_action: 'review',
        policy_snapshot: { failureAction: 'block', malwareAction: 'review' },
      }],
    });
    mockGetCapeTask.mockResolvedValue({ body: { data: { status: 'reported' } }, statusCode: 200 });
    mockGetCapeReport.mockResolvedValue({
      body: {
        info: { duration: 0.19, machine: { platform: 'linux' } },
        malscore: 5,
        malstatus: 'Suspicious',
        custom_score: {
          score: 5,
          verdict: 'review',
          malstatus: 'Suspicious',
          cape_yara: [
            'invalid_trailer_structure',
            'contains_base64',
            'Big_Numbers1',
            'domain',
          ],
          yara: [],
          signatures: [],
          native_malscore: 0,
        },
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
      },
      statusCode: 200,
    });

    await scannerService.processSandboxScanBatch();

    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'allowed',
      'suspicious',
      'allowed',
    ]));
  });

  test('reported but incomplete CAPE analysis stays held as a scan error', async () => {
    mockBatchSql({ dueEvents: [queuedEvent] });
    mockGetCapeTask.mockResolvedValue({ body: { data: { status: 'reported' } }, statusCode: 200 });
    mockGetCapeReport.mockResolvedValue({
      body: {
        info: { machine: { platform: 'linux' } },
        target: { file: { yara: [{ name: 'real_hit' }] } },
        signatures: [],
      },
      statusCode: 200,
    });

    await scannerService.processSandboxScanBatch();

    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'pending_review',
      'scan_error',
      'pending_approval',
      'cape_incomplete',
    ]));
  });

  test('reported malicious + block policy blocks', async () => {
    mockBatchSql({ dueEvents: [queuedEvent] });
    mockGetCapeTask.mockResolvedValue({ body: { data: { status: 'reported' } }, statusCode: 200 });
    mockGetCapeReport.mockResolvedValue({ body: maliciousReport, statusCode: 200 });

    await scannerService.processSandboxScanBatch();

    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'blocked',
      'malicious',
      'blocked',
    ]));
  });

  test('reported malicious + allow policy transfers', async () => {
    mockBatchSql({
      dueEvents: [{
        ...queuedEvent,
        malware_action: 'allow',
        policy_snapshot: { failureAction: 'block', malwareAction: 'allow' },
      }],
    });
    mockGetCapeTask.mockResolvedValue({ body: { data: { status: 'reported' } }, statusCode: 200 });
    mockGetCapeReport.mockResolvedValue({ body: maliciousReport, statusCode: 200 });

    await scannerService.processSandboxScanBatch();

    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'allowed',
      'malicious',
      'allowed',
    ]));
  });

  test('failed CAPE status uses scanner failure policy', async () => {
    mockBatchSql({ dueEvents: [queuedEvent] });
    mockGetCapeTask.mockResolvedValue({
      body: { data: { status: 'failed_analysis' } },
      statusCode: 200,
    });

    await scannerService.processSandboxScanBatch();

    expect(mockGetCapeReport).not.toHaveBeenCalled();
    expect(lastUpdate.values).toEqual(expect.arrayContaining(['pending_review', 'scan_error']));
  });

  test('overdue queued tasks use failure policy without another CAPE report fetch', async () => {
    mockBatchSql({
      dueEvents: [{ ...queuedEvent, expires_at: new Date(Date.now() - 1000) }],
    });

    await scannerService.processSandboxScanBatch();

    expect(mockGetCapeTask).not.toHaveBeenCalled();
    expect(lastUpdate.values).toEqual(expect.arrayContaining(['pending_review', 'scan_error']));
  });

  test('overdue pending reviews expire and leave the audit row', async () => {
    mockBatchSql({ expiredReview: [{ id: 9 }] });

    await scannerService.processSandboxScanBatch();

    expect(mockGetCapeTask).not.toHaveBeenCalled();
    expect(mockQuery.mock.calls[0][0]).toContain('pending_review');
  });

  test('overlapping scheduler ticks skip the second batch', async () => {
    let release;
    mockGetCapeTask.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve({ body: { data: { status: 'running' } }, statusCode: 200 });
    }));
    mockBatchSql({ dueEvents: [queuedEvent] });

    const first = processSandboxScanBatch();
    await new Promise((resolve) => setImmediate(resolve));
    const second = await processSandboxScanBatch();
    expect(second).toEqual({ skipped: true });
    expect(typeof release).toBe('function');
    release();
    await first;
  });
});

describe('file scan status, review, and expiration APIs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('status API returns compact non-terminal polling state', async () => {
    mockQuery.mockResolvedValue({
      rows: [{
        id: 64,
        scan_status: 'sandbox_running',
        action_taken: null,
        scan_result: 'pending',
        user_message: 'File held while sandbox analysis is in progress.',
        expires_at: new Date('2026-09-18T12:00:00Z'),
        transfer_status: 'not_started',
      }],
    });

    const response = await scannerService.getFileScanEventStatus(64);

    expect(response.status).toBe(200);
    expect(response.data).toEqual(expect.objectContaining({
      eventId: 64,
      terminal: false,
      allowed: false,
      scanStatus: 'sandbox_running',
      pollAfterSeconds: 5,
    }));
    expect(response.data).not.toHaveProperty('sandboxSummary');
    expect(JSON.stringify(response.data)).not.toContain('signatures');
  });

  test('approve is allowed only for pending_review and records the actor', async () => {
    mockQuery.mockImplementation(async (sql, values) => {
      if (sql.includes('SELECT') && sql.includes('FROM file_scan_events')) {
        return { rows: [{ id: 64, scan_status: 'pending_review', transfer_status: 'not_started' }] };
      }
      if (sql.includes('UPDATE')) {
        lastUpdate = { sql, values };
        return { rows: [{ id: 64, scan_status: 'approved', action_taken: 'allowed' }] };
      }
      throw new Error(sql);
    });

    const response = await scannerService.reviewFileScanEvent(64, {
      decision: 'approve',
      comment: 'Approved for business use',
    }, { username: 'admin1' });

    expect(response.status).toBe(200);
    expect(response.data.scanStatus).toBe('approved');
    expect(lastUpdate.values).toEqual(expect.arrayContaining([
      'approved',
      'allowed',
      'admin1',
      'Approved for business use',
    ]));
  });

  test('approve after session expired explains the file is gone', async () => {
    mockQuery.mockResolvedValue({
      rows: [{ id: 64, scan_status: 'expired', transfer_status: 'expired' }],
    });

    const response = await scannerService.reviewFileScanEvent(64, { decision: 'approve' }, { username: 'admin1' });

    expect(response.status).toBe(409);
    expect(response.message).toMatch(/session is closed/i);
  });

  test('repeated review of a decided event returns conflict', async () => {
    mockQuery.mockResolvedValue({
      rows: [{ id: 64, scan_status: 'approved', transfer_status: 'not_started' }],
    });

    const response = await scannerService.reviewFileScanEvent(64, { decision: 'approve' }, { username: 'admin1' });

    expect(response.status).toBe(409);
  });

  test('reject blocks the transfer', async () => {
    mockQuery.mockImplementation(async (sql, values) => {
      if (sql.includes('SELECT')) {
        return { rows: [{ id: 64, scan_status: 'pending_review' }] };
      }
      lastUpdate = { sql, values };
      return { rows: [{ id: 64, scan_status: 'rejected', action_taken: 'blocked' }] };
    });

    const response = await scannerService.reviewFileScanEvent(64, { decision: 'reject' }, { username: 'admin1' });

    expect(response.status).toBe(200);
    expect(lastUpdate.values).toEqual(expect.arrayContaining(['rejected', 'blocked']));
  });

  test('expired outcome is idempotent and preserves the audit row', async () => {
    mockQuery.mockResolvedValue({
      rows: [{
        id: 64,
        scan_status: 'expired',
        transfer_status: 'expired',
        transfer_completed_at: new Date(),
        cancelled_at: new Date(),
      }],
    });

    const first = await scannerService.updateFileScanEventOutcome(64, { status: 'expired' });
    const second = await scannerService.updateFileScanEventOutcome(64, { status: 'expired' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.data.transferStatus).toBe('expired');
  });

  test('failed outcome with user cancel clears hold and returns terminal status', async () => {
    mockQuery.mockResolvedValue({
      rows: [{
        id: 64,
        transfer_status: 'failed',
        transfer_completed_at: new Date(),
        scan_status: 'blocked',
        decision_reason: 'cancelled_by_user',
      }],
    });

    const response = await scannerService.updateFileScanEventOutcome(64, {
      status: 'failed',
      errorMessage: 'Cancelled by user',
    });

    expect(response.status).toBe(200);
    expect(mockQuery.mock.calls[0][0]).toContain('cancelled_by_user');
    expect(mockQuery.mock.calls[0][0]).toContain("THEN 'blocked'");
    expect(mockQuery.mock.calls[0][0]).not.toMatch(/\$3\b/);
    expect(mockQuery.mock.calls[0][1]).toEqual([64, 'Cancelled by user']);
  });

  test('generic failed outcome binds errorMessage as $2 (no skipped $2)', async () => {
    mockQuery.mockResolvedValue({
      rows: [{
        id: 64,
        transfer_status: 'failed',
        transfer_completed_at: new Date(),
        scan_status: 'blocked',
        decision_reason: 'transfer_failed',
      }],
    });

    const response = await scannerService.updateFileScanEventOutcome(64, {
      status: 'failed',
      errorMessage: 'SFTP write failed',
    });

    expect(response.status).toBe(200);
    expect(mockQuery.mock.calls[0][0]).toMatch(/COALESCE\(\$2/);
    expect(mockQuery.mock.calls[0][0]).not.toMatch(/\$3\b/);
    expect(mockQuery.mock.calls[0][1]).toEqual([64, 'SFTP write failed']);
  });

  test('status poll is terminal after user cancel outcome', async () => {
    mockQuery.mockResolvedValue({
      rows: [{
        id: 64,
        scan_status: 'expired',
        action_taken: 'blocked',
        scan_result: 'malicious',
        user_message: 'Cancelled by user',
        error_message: 'Cancelled by user',
        expires_at: null,
        transfer_status: 'failed',
        decision_reason: 'cancelled_by_user',
      }],
    });

    const response = await scannerService.getFileScanEventStatus(64);

    expect(response.data.terminal).toBe(true);
    expect(response.data.allowed).toBe(false);
    expect(response.data.userMessage).toBe('Cancelled by user');
  });

  test('rejects unknown outcome statuses', async () => {
    const response = await scannerService.updateFileScanEventOutcome(64, { status: 'blocked' });
    expect(response.status).toBe(400);
  });
});
