import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const queryMock = jest.fn();
jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: queryMock,
}));

const { logHsmPasswordRotation } = await import('../../src/vault/hsmRotationEvent.js');

describe('logHsmPasswordRotation', () => {
  beforeEach(() => {
    queryMock.mockReset();
    queryMock.mockResolvedValue({ rows: [{ id: 1 }] });
  });

  it('inserts success row with Password rotation wording', async () => {
    await logHsmPasswordRotation({
      ip: '192.168.0.31',
      username: 'pamtest',
      success: true,
      connectionId: 6,
    });

    expect(queryMock).toHaveBeenCalledTimes(1);
    const [, params] = queryMock.mock.calls[0];
    expect(params[0]).toBe('hsm_events');
    expect(params[1]).toMatch(/Password rotation successful/);
    expect(JSON.parse(params[2]).ip).toBe('192.168.0.31');
  });

  it('inserts failure row', async () => {
    await logHsmPasswordRotation({
      ip: '10.0.0.1',
      success: false,
      detail: 'SSH failed',
    });

    const [, params] = queryMock.mock.calls[0];
    expect(params[1]).toMatch(/Password rotation failure/);
    expect(params[1]).toMatch(/fail/i);
  });
});