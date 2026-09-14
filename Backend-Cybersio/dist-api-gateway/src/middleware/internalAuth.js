const crypto = require('crypto');

const sha256Hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

const hmacHex = (secret, payload) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

const buildSigningPayload = ({ timestamp, method, path, rawBody }) => {
  const bodyHash = sha256Hex(rawBody || '');
  return `${timestamp}\n${String(method).toUpperCase()}\n${path}\n${bodyHash}`;
};

const signInternalRequest = ({ secret, method, path, rawBody, timestamp }) => {
  const ts = timestamp || Date.now();
  const payload = buildSigningPayload({ timestamp: ts, method, path, rawBody });
  return {
    timestamp: ts,
    signature: hmacHex(secret, payload),
  };
};

const timingSafeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (ab.length !== bb.length || ab.length === 0) return false;
  return crypto.timingSafeEqual(ab, bb);
};

const MAX_SKEW_MS = 5 * 60 * 1000;

const captureRawBody = (req, _res, buf) => {
  if (buf && buf.length) {
    req.rawBody = buf.toString('utf8');
  } else {
    req.rawBody = '';
  }
};

const internalAuthMiddleware = (req, res, next) => {
  const secret = process.env.INTERNAL_SERVICE_SECRET;
  if (!secret) {
    return res.status(503).json({
      message: 'Internal service not configured',
      code: 'INTERNAL_SECRET_MISSING',
    });
  }

  const ts = req.headers['x-internal-timestamp'];
  const sig = req.headers['x-internal-signature'];
  if (!ts || !sig) {
    return res.status(401).json({ message: 'Missing internal signature' });
  }

  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum)) {
    return res.status(401).json({ message: 'Invalid timestamp' });
  }
  if (Math.abs(Date.now() - tsNum) > MAX_SKEW_MS) {
    return res.status(401).json({ message: 'Request timestamp outside tolerance' });
  }

  const payload = buildSigningPayload({
    timestamp: tsNum,
    method: req.method,
    path: req.originalUrl.split('?')[0],
    rawBody: req.rawBody || '',
  });

  const expected = hmacHex(secret, payload);
  if (!timingSafeEqual(expected, String(sig))) {
    return res.status(401).json({ message: 'Bad signature' });
  }

  req.isInternalCall = true;
  return next();
};

module.exports = {
  buildSigningPayload,
  signInternalRequest,
  captureRawBody,
  internalAuthMiddleware,
};
