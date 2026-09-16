jest.mock('fs', () => ({
  readFileSync: jest.fn((path) => Buffer.from(`mock-content-for-${path}`)),
}));

const fs = require('fs');
const { buildHttpsOptions, SECURE_TLS_CIPHERS } = require('./tlsOptions');

describe('tlsOptions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('SECURE_TLS_CIPHERS', () => {
    it('includes only strong ECDHE GCM/ChaCha20 suites', () => {
      expect(SECURE_TLS_CIPHERS).toContain('ECDHE-RSA-AES128-GCM-SHA256');
      expect(SECURE_TLS_CIPHERS).toContain('ECDHE-RSA-AES256-GCM-SHA384');
      expect(SECURE_TLS_CIPHERS).toContain('ECDHE-RSA-CHACHA20-POLY1305');
      expect(SECURE_TLS_CIPHERS).not.toContain('CCM_8');
      expect(SECURE_TLS_CIPHERS).not.toContain('RC4');
      expect(SECURE_TLS_CIPHERS).not.toContain('DES');
    });
  });

  describe('buildHttpsOptions', () => {
    it('reads key/cert and enforces TLS 1.2–1.3 with cipher preference', () => {
      const options = buildHttpsOptions('/certs/server.key', '/certs/server.crt');

      expect(fs.readFileSync).toHaveBeenCalledWith('/certs/server.key');
      expect(fs.readFileSync).toHaveBeenCalledWith('/certs/server.crt');
      expect(options).toEqual(
        expect.objectContaining({
          minVersion: 'TLSv1.2',
          maxVersion: 'TLSv1.3',
          ciphers: SECURE_TLS_CIPHERS,
          honorCipherOrder: true,
        }),
      );
      expect(Buffer.isBuffer(options.key)).toBe(true);
      expect(Buffer.isBuffer(options.cert)).toBe(true);
    });

    it('propagates fs errors when cert path is missing', () => {
      fs.readFileSync.mockImplementationOnce(() => {
        const err = new Error('ENOENT: no such file or directory');
        err.code = 'ENOENT';
        throw err;
      });

      expect(() => buildHttpsOptions('/missing.key', '/certs/server.crt')).toThrow(/ENOENT/);
    });
  });
});
