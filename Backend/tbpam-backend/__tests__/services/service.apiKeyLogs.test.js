import { jest } from '@jest/globals';

jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: jest.fn(),
}));

const { query } = await import('../../src/config/db.js');
const { service } = await import('../../src/services/service.js');

describe('service API-key log readers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reads login logs with pagination metadata', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ username: 'u1' }] })
      .mockResolvedValueOnce({ rows: [{ total: '1' }] });

    const response = await service.getApiKeyLoginLogs({
      page: 0,
      limit: 10,
      search: 'u1',
      interval: '1d',
    });

    expect(response.status).toBe(200);
    expect(response.success).toBe(true);
    expect(response.pagination.totalRecords).toBe(1);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain('FROM login_logs');
  });

  it('filters admin events by admin_activity even without search', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ total: '0' }] });

    await service.getApiKeyAdminEventLogs({
      page: 0,
      limit: 10,
      interval: '7d',
    });

    expect(query.mock.calls[0][0]).toContain("event_type = 'admin_activity'");
  });

  it('filters hsm events by hsm_events', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ total: '0' }] });

    await service.getApiKeyHsmEventLogs({
      page: 0,
      limit: 10,
      interval: '7d',
    });

    expect(query.mock.calls[0][0]).toContain("event_type = 'hsm_events'");
  });
});
