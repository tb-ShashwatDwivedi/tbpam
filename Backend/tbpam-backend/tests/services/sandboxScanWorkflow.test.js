import { jest } from '@jest/globals';

const mockQuery = jest.fn();
const mockScanBuffer = jest.fn();
const mockSubmitCapeFile = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

await jest.unstable_mockModule('../../src/helpers/antimalwareScannerClient.js', () => ({
  buildScannerUrls: jest.fn(),
  checkAntimalwareHealth: jest.fn(),
  EICAR_TEST_SIGNATURE: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'),
  parseServerEndpoint: jest.fn(),
  scanBuffer: mockScanBuffer,
  verifyAntimalwareScanner: jest.fn(),
}));

await jest.unstable_mockModule('../../src/helpers/capeSandboxClient.js', () => ({
  submitCapeFile: mockSubmitCapeFile,
  getCapeTask: jest.fn(),
  getCapeReport: jest.fn(),
  getCapeTaskStatus: jest.fn(),
  verdictFromCapeReport: jest.fn(),
}));

const { scannerService } = await import('../../src/services/scannerService.js');

const antimalware = {
  id: 11,
  name: 'ClamAV',
  scanner_type: 'antimalware',
  server_endpoint: 'http://av:8080',
  scan_path: '/scan',
  use_tls: false,
  status: 'active',
  scan_timeout_sec: 60,
  max_file_size_mb: 10,
  failure_action: 'block',
  malware_action: 'block',
};

const sandbox = {
  id: 22,
  name: 'CAPE',
  scanner_type: 'sandbox',
  server_endpoint: 'http://cape:8000',
  scan_path: '/apiv2/tasks/create/file/',
  use_tls: false,
  status: 'active',
  connection_timeout_sec: 30,
  scan_timeout_sec: 300,
  max_file_size_mb: 2,
  failure_action: 'block',
  malware_action: 'review',
};

const metadata = {
  fileName: 'sample.pdf',
  username: 'alice',
  transferId: 'transfer-1',
};

const scannerRows = new Map();
let insertedEvents;

const configureDatabase = ({ av = null, cape = null } = {}) => {
  scannerRows.set('antimalware', av);
  scannerRows.set('sandbox', cape);
  insertedEvents = [];
  mockQuery.mockImplementation(async (sql, values = []) => {
    if (sql.includes('FROM scanner_configurations') && sql.includes('status = \'active\'')) {
      const scanner = scannerRows.get(values[0]);
      return { rows: scanner ? [scanner] : [] };
    }
    if (sql.includes('INSERT INTO file_scan_events')) {
      insertedEvents.push({ sql, values });
      return { rows: [{ id: 101 }] };
    }
    throw new Error(`Unexpected SQL in scan workflow test: ${sql}`);
  });
};

const scan = (overrides = {}) => scannerService.scanFileBuffer({
  buffer: Buffer.from('test bytes'),
  metadata,
  ...overrides,
});

const expectTerminal = (response, {
  allowed,
  actionTaken,
  reason,
  scanResult,
  scanStatus,
  status = 200,
}) => {
  expect(response.status).toBe(status);
  expect(response.data).toEqual(expect.objectContaining({
    eventId: 101,
    allowed,
    actionTaken,
    reason,
    scanResult,
    scanStatus,
    terminal: true,
  }));
  expect(insertedEvents).toHaveLength(1);
};

describe('sandbox scan submission workflow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    configureDatabase();
    mockScanBuffer.mockResolvedValue({
      infected: false,
      threat: null,
      statusCode: 200,
      raw: { infected: false },
    });
    mockSubmitCapeFile.mockResolvedValue({ taskId: 4321, statusCode: 200 });
  });

  test('neither scanner allows an audited terminal skip', async () => {
    const response = await scan();

    expectTerminal(response, {
      allowed: true,
      actionTaken: 'skipped',
      reason: 'no_scanner_configured',
      scanResult: 'cannot_inspect',
      scanStatus: 'allowed',
    });
  });

  test('AV-only covered clean file is allowed terminally', async () => {
    configureDatabase({ av: antimalware });

    const response = await scan({ metadata: { ...metadata, fileName: 'sample.zip' } });

    expectTerminal(response, {
      allowed: true,
      actionTaken: 'allowed',
      reason: 'clean',
      scanResult: 'clean',
      scanStatus: 'allowed',
    });
  });

  test('AV-only scanning detects EICAR embedded in surrounding file content', async () => {
    configureDatabase({ av: antimalware });
    const eicar = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    const buffer = Buffer.concat([
      Buffer.from('ordinary document prefix\n'),
      eicar,
      Buffer.from('\nordinary document suffix'),
    ]);

    const response = await scan({
      buffer,
      metadata: { ...metadata, fileName: 'sample.txt' },
    });

    expectTerminal(response, {
      allowed: false,
      actionTaken: 'blocked',
      reason: 'malicious',
      scanResult: 'malicious',
      scanStatus: 'blocked',
    });
    expect(response.data.threat).toBe('EICAR-Test-File');
    expect(mockScanBuffer).toHaveBeenCalledWith(buffer, expect.any(Object));
  });

  test('AV-only uncovered clean file preserves the AV fact and skips missing sandbox', async () => {
    configureDatabase({ av: antimalware });

    const response = await scan();

    expectTerminal(response, {
      allowed: true,
      actionTaken: 'skipped',
      reason: 'sandbox_not_configured',
      scanResult: 'clean',
      scanStatus: 'allowed',
    });
    expect(JSON.stringify(insertedEvents[0].values)).toContain('infected');
  });

  test('sandbox-only uncovered file queues CAPE and persists durable pending state', async () => {
    configureDatabase({ cape: sandbox });

    const response = await scan();

    expect(response.status).toBe(202);
    expect(response.success).toBe(true);
    expect(response.data).toEqual(expect.objectContaining({
      eventId: 101,
      scannerId: sandbox.id,
      allowed: false,
      terminal: false,
      scanStatus: 'sandbox_queued',
      pollAfterSeconds: 5,
      actionTaken: null,
      scanResult: 'pending',
    }));
    expect(insertedEvents).toHaveLength(1);
    expect(insertedEvents[0].sql.replace(/\s+/g, ' ')).toContain(
      'scan_result, threat_name, action_taken, decision_reason, user_message,',
    );
    expect(insertedEvents[0].sql.replace(/\s+/g, ' ')).toContain(
      'transfer_status, scan_status, sandbox_task_id, sandbox_status, expires_at',
    );
    expect({
      scannerId: insertedEvents[0].values[0],
      scanResult: insertedEvents[0].values[15],
      actionTaken: insertedEvents[0].values[17],
      scanStatus: insertedEvents[0].values[27],
      sandboxTaskId: insertedEvents[0].values[28],
      sandboxStatus: insertedEvents[0].values[29],
      expiresAt: insertedEvents[0].values[30],
    }).toEqual({
      scannerId: sandbox.id,
      scanResult: 'pending',
      actionTaken: null,
      scanStatus: 'sandbox_queued',
      sandboxTaskId: 4321,
      sandboxStatus: 'pending',
      expiresAt: expect.any(Date),
    });
    expect(insertedEvents[0].values.some((value) => Buffer.isBuffer(value))).toBe(false);
  });

  test('sandbox-only AV-covered extension still queues CAPE when antimalware is inactive', async () => {
    configureDatabase({ cape: sandbox });

    const response = await scan({ metadata: { ...metadata, fileName: 'sample.zip' } });

    expect(response.status).toBe(202);
    expect(response.data).toEqual(expect.objectContaining({
      terminal: false,
      scanStatus: 'sandbox_queued',
      scanResult: 'pending',
    }));
    expect(mockSubmitCapeFile).toHaveBeenCalledTimes(1);
  });

  test('AV malware with block policy is a terminal block', async () => {
    configureDatabase({ av: antimalware, cape: { ...sandbox, malware_action: 'review' } });
    mockScanBuffer.mockResolvedValue({
      infected: true,
      threat: 'EICAR',
      statusCode: 200,
      raw: { infected: true, threat: 'EICAR' },
    });

    const response = await scan();

    expectTerminal(response, {
      allowed: false,
      actionTaken: 'blocked',
      reason: 'malicious',
      scanResult: 'malicious',
      scanStatus: 'blocked',
    });
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
  });

  test('AV malware with review policy returns a non-terminal hold', async () => {
    configureDatabase({ av: { ...antimalware, malware_action: 'review' } });
    mockScanBuffer.mockResolvedValue({
      infected: true,
      threat: 'EICAR',
      statusCode: 200,
      raw: { infected: true, threat: 'EICAR' },
    });

    const response = await scan();

    expect(response.status).toBe(202);
    expect(response.data).toEqual(expect.objectContaining({
      eventId: 101,
      terminal: false,
      allowed: false,
      actionTaken: 'pending_approval',
      scanStatus: 'pending_review',
      pollAfterSeconds: 5,
    }));
    expect(insertedEvents[0].values).toEqual(expect.arrayContaining(['pending_approval', 'pending_review']));
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
  });

  test('AV malware with allow policy transfers immediately', async () => {
    configureDatabase({ av: { ...antimalware, malware_action: 'allow' } });
    mockScanBuffer.mockResolvedValue({
      infected: true,
      threat: 'EICAR',
      statusCode: 200,
      raw: { infected: true, threat: 'EICAR' },
    });

    const response = await scan();

    expectTerminal(response, {
      allowed: true,
      actionTaken: 'allowed',
      reason: 'malicious',
      scanResult: 'malicious',
      scanStatus: 'allowed',
    });
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
  });

  test('AV clean uncovered file falls back to CAPE', async () => {
    configureDatabase({ av: antimalware, cape: sandbox });

    const response = await scan();

    expect(response.status).toBe(202);
    expect(response.data).toEqual(expect.objectContaining({
      allowed: false,
      terminal: false,
      scanStatus: 'sandbox_queued',
    }));
    expect(mockSubmitCapeFile).toHaveBeenCalledWith(
      Buffer.from('test bytes'),
      'sample.pdf',
      expect.objectContaining({
        serverEndpoint: sandbox.server_endpoint,
        scanPath: sandbox.scan_path,
        scanTimeoutSec: sandbox.scan_timeout_sec,
      }),
    );
    expect(insertedEvents).toHaveLength(1);
  });

  test('CAPE submission uses upload.bin when the file name is absent', async () => {
    configureDatabase({ cape: sandbox });

    await scan({ metadata: {} });

    expect(mockSubmitCapeFile).toHaveBeenCalledWith(
      Buffer.from('test bytes'),
      'upload.bin',
      expect.any(Object),
    );
  });

  test('sandbox size limit is enforced before direct submission', async () => {
    configureDatabase({ cape: { ...sandbox, max_file_size_mb: 0.000001 } });

    const response = await scan();

    expect(response.status).toBe(413);
    expect(response.data).toEqual(expect.objectContaining({
      terminal: true,
      allowed: false,
      scanStatus: 'blocked',
      reason: 'too_large',
    }));
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
    expect(insertedEvents).toHaveLength(1);
  });

  test('sandbox size limit is enforced before AV-clean fallback submission', async () => {
    configureDatabase({
      av: antimalware,
      cape: { ...sandbox, max_file_size_mb: 0.000001 },
    });

    const response = await scan();

    expect(response.status).toBe(413);
    expect(mockScanBuffer).toHaveBeenCalled();
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
    expect(insertedEvents).toHaveLength(1);
  });

  test('CAPE submission failure holds for admin review', async () => {
    configureDatabase({ cape: { ...sandbox, failure_action: 'allow' } });
    const error = new Error('CAPE offline');
    error.statusCode = 503;
    mockSubmitCapeFile.mockRejectedValue(error);

    const response = await scan();

    expect(response.status).toBe(202);
    expect(response.data).toEqual(expect.objectContaining({
      eventId: 101,
      terminal: false,
      allowed: false,
      scanStatus: 'pending_review',
      actionTaken: 'pending_approval',
      reason: 'sandbox_submission_error',
    }));
    expect(insertedEvents).toHaveLength(1);
  });

  test('rejects missing raw bytes before scanner lookup or submission', async () => {
    configureDatabase({ cape: sandbox });

    const response = await scan({ buffer: Buffer.alloc(0) });

    expect(response.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
    expect(mockSubmitCapeFile).not.toHaveBeenCalled();
  });
});
