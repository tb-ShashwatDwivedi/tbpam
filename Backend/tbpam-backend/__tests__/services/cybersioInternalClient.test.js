import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';

const axiosMock = jest.fn();
jest.unstable_mockModule('axios', () => ({
  default: Object.assign(axiosMock, { create: () => axiosMock }),
}));

const { isCybersioPeerConfigured, cybersioInternalRequest } = await import(
  '../../src/services/cybersioInternalClient.js'
);

describe('cybersioInternalClient', () => {
  const prevUrl = process.env.CYBERSIO_API_URL;
  const prevSecret = process.env.INTERNAL_SERVICE_SECRET;

  beforeEach(() => {
    axiosMock.mockReset();
    process.env.CYBERSIO_API_URL = 'https://cybersio.example:5002';
    delete process.env.INTERNAL_SERVICE_SECRET;
  });

  afterEach(() => {
    process.env.CYBERSIO_API_URL = prevUrl;
    process.env.INTERNAL_SERVICE_SECRET = prevSecret;
  });

  it('is disabled when CYBERSIO_API_URL is missing', () => {
    delete process.env.CYBERSIO_API_URL;
    expect(isCybersioPeerConfigured()).toBe(false);
  });

  it('is enabled when CYBERSIO_API_URL is set (no HMAC required)', () => {
    expect(isCybersioPeerConfigured()).toBe(true);
  });

  it('posts JSON to CyberSIO without HMAC headers', async () => {
    axiosMock.mockResolvedValue({ status: 201, data: { ok: true } });
    const body = { username: 'alice', password: 'Secret123!', email: 'alice@example.com' };

    await cybersioInternalRequest({ method: 'POST', path: '/api/internal/tbpam/users', body });

    expect(axiosMock).toHaveBeenCalledTimes(1);
    const req = axiosMock.mock.calls[0][0];
    expect(req.url).toBe('https://cybersio.example:5002/api/internal/tbpam/users');
    expect(req.method).toBe('POST');
    expect(req.data).toEqual(body);
    expect(req.headers['X-Internal-Signature']).toBeUndefined();
    expect(req.headers['Content-Type']).toBe('application/json');
  });
});
