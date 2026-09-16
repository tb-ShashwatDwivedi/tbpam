jest.mock('fs', () => ({
  readFileSync: jest.fn((path) => Buffer.from(`mock-content-for-${path}`)),
}));

const fs = require('fs');
const { buildHttpsOptions, SECURE_TLS_CIPHERS } = require('./tlsOptions');

describe('tlsOptions (ai-soc)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('exports secure cipher list without weak CCM_8 suites', () => {
    expect(SECURE_TLS_CIPHERS.split(':').length).toBeGreaterThanOrEqual(6);
    expect(SECURE_TLS_CIPHERS).not.toMatch(/CCM_8|RC4|DES/i);
  });

  it('buildHttpsOptions returns TLS 1.2–1.3 https options', () => {
    const options = buildHttpsOptions('/tmp/key.pem', '/tmp/cert.pem');

    expect(fs.readFileSync).toHaveBeenCalledTimes(2);
    expect(options.minVersion).toBe('TLSv1.2');
    expect(options.maxVersion).toBe('TLSv1.3');
    expect(options.honorCipherOrder).toBe(true);
    expect(options.ciphers).toBe(SECURE_TLS_CIPHERS);
  });
});
