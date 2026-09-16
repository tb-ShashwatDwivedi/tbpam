const fs = require('fs');

// Strong TLS 1.2 ciphers only — excludes weak CCM_8 and legacy suites.
const SECURE_TLS_CIPHERS = [
  'ECDHE-ECDSA-AES128-GCM-SHA256',
  'ECDHE-RSA-AES128-GCM-SHA256',
  'ECDHE-ECDSA-AES256-GCM-SHA384',
  'ECDHE-RSA-AES256-GCM-SHA384',
  'ECDHE-ECDSA-CHACHA20-POLY1305',
  'ECDHE-RSA-CHACHA20-POLY1305',
].join(':');

function buildHttpsOptions(keyPath, certPath) {
  return {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
    minVersion: 'TLSv1.2',
    maxVersion: 'TLSv1.3',
    ciphers: SECURE_TLS_CIPHERS,
    honorCipherOrder: true,
  };
}

module.exports = {
  buildHttpsOptions,
  SECURE_TLS_CIPHERS,
};
