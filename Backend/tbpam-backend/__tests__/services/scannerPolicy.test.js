import { jest } from '@jest/globals';

const mockQuery = jest.fn();
const mockCheckHealth = jest.fn();
const mockVerifyAntimalware = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

await jest.unstable_mockModule('../../src/helpers/antimalwareScannerClient.js', () => ({
  buildScannerUrls: jest.fn(({ serverEndpoint, scanPath, healthPath }) => ({
    scanUrl: `${serverEndpoint}${scanPath}`,
    healthUrl: `${serverEndpoint}${healthPath}`,
  })),
  checkAntimalwareHealth: mockCheckHealth,
  EICAR_TEST_SIGNATURE: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'),
  parseServerEndpoint: jest.fn((endpoint) => ({
    serverEndpoint: endpoint,
    useTls: endpoint.startsWith('https://'),
  })),
  scanBuffer: jest.fn(),
  verifyAntimalwareScanner: mockVerifyAntimalware,
}));

const { scannerService } = await import('../../src/services/scannerService.js');

const basePayload = {
  name: 'CAPE',
  scannerType: 'sandbox',
  serverEndpoint: 'http://cape:8000',
};

describe('scanner malware policy', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckHealth.mockResolvedValue({
      healthy: true,
      statusCode: 200,
      latencyMs: 1,
    });
    mockVerifyAntimalware.mockResolvedValue({
      operational: true,
      healthStatus: 'healthy',
      message: 'healthy',
      checks: {},
      urls: {},
    });
  });

  it.each(['escalate', 'invalid'])('rejects invalid malwareAction %s', async (malwareAction) => {
    const result = await scannerService.createScanner({ ...basePayload, malwareAction });

    expect(result.status).toBe(400);
    expect(result.message).toContain('malwareAction');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('accepts review malwareAction for antimalware scanners', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id: 3,
          name: 'ClamAV',
          scanner_type: 'antimalware',
          malware_action: 'review',
        }],
      });

    const result = await scannerService.createScanner({
      ...basePayload,
      scannerType: 'antimalware',
      malwareAction: 'review',
    });

    expect(result.status).toBe(201);
    expect(result.data.malwareAction).toBe('review');
    expect(mockQuery.mock.calls[1][1]).toContain('review');
  });

  it('defaults sandbox malwareAction to block and uses the CAPE submission path', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
          name: 'CAPE',
          scanner_type: 'sandbox',
          server_endpoint: 'http://cape:8000',
          scan_path: '/apiv2/tasks/create/file/',
          health_path: '/health',
          malware_action: 'block',
        }],
      });

    const result = await scannerService.createScanner(basePayload);

    expect(result.status).toBe(201);
    expect(result.data.malwareAction).toBe('block');
    expect(result.data.scanPath).toBe('/apiv2/tasks/create/file/');
    const insert = mockQuery.mock.calls[1];
    expect(insert[0]).toContain('malware_action');
    expect(insert[1]).toContain('block');
    expect(insert[1]).toContain('/apiv2/tasks/create/file/');
    expect(insert[1]).toContain('/apiv2/');
  });

  it('uses only the health endpoint for sandbox endpoint checks', async () => {
    const result = await scannerService.checkEndpointHealth({
      ...basePayload,
      malwareAction: 'review',
    });

    expect(result.status).toBe(200);
    expect(mockCheckHealth).toHaveBeenCalledTimes(1);
    expect(mockCheckHealth).toHaveBeenCalledWith(expect.objectContaining({
      healthPath: '/apiv2/',
    }));
    expect(mockVerifyAntimalware).not.toHaveBeenCalled();
  });

  it('preserves an existing scan path on unrelated updates and persists malwareAction', async () => {
    const existing = {
      id: 7,
      name: 'CAPE',
      scanner_type: 'sandbox',
      server_endpoint: 'http://cape:8000',
      scan_path: '/custom/submit',
      health_path: '/health',
      use_tls: false,
      authentication: 'none',
      status: 'active',
      connection_timeout_sec: 30,
      scan_timeout_sec: 300,
      max_file_size_mb: 1024,
      failure_action: 'block',
      malware_action: 'block',
      health_status: 'healthy',
      health_details: {},
      last_health_check_at: null,
    };
    mockQuery
      .mockResolvedValueOnce({ rows: [existing] })
      .mockResolvedValueOnce({ rows: [{ ...existing, name: 'CAPE updated', malware_action: 'review' }] });

    const result = await scannerService.updateScanner(7, {
      name: 'CAPE updated',
      malwareAction: 'review',
    });

    expect(result.status).toBe(200);
    expect(result.data.malwareAction).toBe('review');
    const update = mockQuery.mock.calls[1];
    expect(update[0]).toContain('malware_action');
    expect(update[1]).toContain('/custom/submit');
    expect(update[1]).toContain('review');
    expect(mockCheckHealth).not.toHaveBeenCalled();
  });

  it('keeps malwareAction when changing a sandbox to antimalware', async () => {
    const existing = {
      id: 8,
      name: 'CAPE',
      scanner_type: 'sandbox',
      server_endpoint: 'http://cape:8000',
      scan_path: '/custom/submit',
      health_path: '/health',
      use_tls: false,
      authentication: 'none',
      status: 'active',
      connection_timeout_sec: 30,
      scan_timeout_sec: 300,
      max_file_size_mb: 1024,
      failure_action: 'block',
      malware_action: 'review',
      health_status: 'healthy',
      health_details: {},
      last_health_check_at: null,
    };
    mockVerifyAntimalware.mockResolvedValue({
      operational: true,
      healthStatus: 'healthy',
      message: 'healthy',
      checks: {},
      urls: {},
    });
    mockQuery
      .mockResolvedValueOnce({ rows: [existing] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          ...existing,
          scanner_type: 'antimalware',
          scan_path: '/scan',
          malware_action: 'review',
        }],
      });

    const result = await scannerService.updateScanner(8, { scannerType: 'antimalware' });

    expect(result.status).toBe(200);
    expect(result.data.malwareAction).toBe('review');
    expect(result.data.scanPath).toBe('/scan');
    expect(mockQuery.mock.calls[2][1][4]).toBe('/scan');
    expect(mockQuery.mock.calls[2][1][13]).toBe('review');
    expect(mockVerifyAntimalware).toHaveBeenCalledTimes(1);
    expect(mockCheckHealth).not.toHaveBeenCalled();
  });

  it('uses the sandbox path and sandbox health check when changing from antimalware', async () => {
    const existing = {
      id: 9,
      name: 'ClamAV',
      scanner_type: 'antimalware',
      server_endpoint: 'http://scanner:8000',
      scan_path: '/custom/scan',
      health_path: '/health',
      use_tls: false,
      authentication: 'none',
      status: 'active',
      connection_timeout_sec: 30,
      scan_timeout_sec: 300,
      max_file_size_mb: 1024,
      failure_action: 'block',
      malware_action: 'block',
      health_status: 'healthy',
      health_details: {},
      last_health_check_at: null,
    };
    mockQuery
      .mockResolvedValueOnce({ rows: [existing] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          ...existing,
          scanner_type: 'sandbox',
          scan_path: '/apiv2/tasks/create/file/',
        }],
      });

    const result = await scannerService.updateScanner(9, { scannerType: 'sandbox' });

    expect(result.status).toBe(200);
    expect(result.data.scanPath).toBe('/apiv2/tasks/create/file/');
    expect(mockQuery.mock.calls[2][1][4]).toBe('/apiv2/tasks/create/file/');
    expect(mockCheckHealth).toHaveBeenCalledTimes(1);
    expect(mockVerifyAntimalware).not.toHaveBeenCalled();
  });

  it('runs the new scanner type health check even when endpoint paths are explicitly unchanged', async () => {
    const existing = {
      id: 10,
      name: 'ClamAV',
      scanner_type: 'antimalware',
      server_endpoint: 'http://scanner:8000',
      scan_path: '/shared/scan',
      health_path: '/health',
      use_tls: false,
      authentication: 'none',
      status: 'active',
      connection_timeout_sec: 30,
      scan_timeout_sec: 300,
      max_file_size_mb: 1024,
      failure_action: 'block',
      malware_action: 'block',
      health_status: 'healthy',
      health_details: {},
      last_health_check_at: null,
    };
    mockQuery
      .mockResolvedValueOnce({ rows: [existing] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ ...existing, scanner_type: 'sandbox' }] });

    const result = await scannerService.updateScanner(10, {
      scannerType: 'sandbox',
      scanPath: '/shared/scan',
    });

    expect(result.status).toBe(200);
    expect(mockCheckHealth).toHaveBeenCalledTimes(1);
    expect(mockVerifyAntimalware).not.toHaveBeenCalled();
  });

  it('review queue reads file_review_history table', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 9,
          scan_status: 'pending_review',
          action_taken: 'pending_approval',
          scan_result: 'malicious',
          scanned_at: new Date(),
          review_status: 'pending',
          review_submitted_at: new Date(),
          review_history_id: 1,
        }],
      });

    const result = await scannerService.listFileScanEvents({ forReview: 'true' });

    expect(result.status).toBe(200);
    expect(mockQuery.mock.calls[0][0]).toContain('file_review_history');
    expect(result.data).toHaveLength(1);
    expect(result.data[0].reviewHistoryStatus).toBe('pending');
  });

  it('scanStatus=pending_review matches only that status', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await scannerService.listFileScanEvents({ scanStatus: 'pending_review' });

    expect(mockQuery.mock.calls[0][0]).toContain('e.scan_status = $');
    expect(mockQuery.mock.calls[0][0]).not.toContain("'expired'");
  });

  it('stats stay fixed to a 30-day dashboard window and ignore list filters', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{
        blocked: 1,
        malicious: 2,
        pending_review: 0,
        allowed: 3,
        skipped: 4,
        total: 10,
      }],
    });

    await scannerService.getFileScanEventStats({ interval: '7d', search: 'alice' });

    expect(mockQuery.mock.calls[0][0]).toContain('FROM file_scan_events e');
    expect(mockQuery.mock.calls[0][0]).toContain("INTERVAL '30 days'");
    expect(mockQuery.mock.calls[0][0]).not.toContain('e.file_name ILIKE');
    expect(mockQuery.mock.calls[0][1]).toEqual([]);
  });

  it('keeps the stable 30-day summary contract', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ blocked: 1, malicious: 2, pending_review: 0, allowed: 3, skipped: 4, total: 10 }],
    });

    await scannerService.getFileScanEventStats({ interval: '30d' });

    expect(mockQuery.mock.calls[0][0]).toContain("e.scan_status = 'blocked'");
    expect(mockQuery.mock.calls[0][0]).toContain("e.scan_status = 'allowed'");
    expect(mockQuery.mock.calls[0][0]).toContain("e.scan_status = 'pending_review'");
  });

  it('filters list by search and interval days', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await scannerService.listFileScanEvents({ search: 'alice', interval: '7d' });

    expect(mockQuery.mock.calls[0][0]).toContain('e.file_name ILIKE');
    expect(mockQuery.mock.calls[0][0]).toContain('e.scanned_at >=');
    expect(mockQuery.mock.calls[0][1]).toEqual(['%alice%', '7']);
  });

  it('ignores client failureAction and always stores escalate', async () => {
    const existing = {
      id: 11,
      name: 'ClamAV',
      scanner_type: 'antimalware',
      server_endpoint: 'http://av:8080',
      scan_path: '/scan',
      health_path: '/health',
      use_tls: false,
      authentication: 'none',
      status: 'active',
      connection_timeout_sec: 30,
      scan_timeout_sec: 300,
      max_file_size_mb: 1024,
      failure_action: 'block',
      malware_action: 'block',
      health_status: 'healthy',
      health_details: {},
      last_health_check_at: null,
    };
    mockQuery
      .mockResolvedValueOnce({ rows: [existing] })
      .mockResolvedValueOnce({
        rows: [{ ...existing, malware_action: 'allow' }],
      });

    const result = await scannerService.updateScanner(11, {
      failureAction: 'allow',
      malwareAction: 'allow',
    });

    expect(result.status).toBe(200);
    expect(mockQuery.mock.calls[1][1][12]).toBe('escalate');
    expect(mockQuery.mock.calls[1][1][13]).toBe('allow');
  });
});

describe('scanner health-check persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('persists unhealthy when sandbox probe throws', async () => {
    mockCheckHealth.mockRejectedValue(new Error('ECONNREFUSED'));
    mockQuery
      .mockResolvedValueOnce({
        rows: [{
          id: 3,
          scanner_type: 'sandbox',
          server_endpoint: 'http://192.168.0.236:8000',
          use_tls: false,
          scan_path: '/tasks/create/file/',
          health_path: '/health',
          connection_timeout_sec: 30,
          scan_timeout_sec: 300,
        }],
      })
      .mockResolvedValueOnce({ rows: [] });

    const result = await scannerService.checkScannerHealth(3);

    expect(result.status).toBe(200);
    expect(result.success).toBe(false);
    expect(result.data.healthStatus).toBe('unhealthy');
    expect(mockQuery.mock.calls[1][0]).toContain('health_status = $2');
    expect(mockQuery.mock.calls[1][1]).toEqual([3, 'unhealthy', expect.any(String)]);
  });
});
