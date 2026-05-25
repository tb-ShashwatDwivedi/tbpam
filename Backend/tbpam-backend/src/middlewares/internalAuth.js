// Internal-only HMAC authentication for service-to-service calls (API Gateway
// → TBPAM provisioning endpoints). All /internal/* routes must be mounted
// BEFORE any user-auth middleware and protected by this guard.
//
// Request signing scheme:
//   X-Internal-Timestamp: <unix ms>
//   X-Internal-Signature: hex(HMAC_SHA256(secret, `${ts}\n${method}\n${path}\n${bodySha256Hex}`))
// Clock skew tolerance: 5 minutes.

import crypto from 'crypto';

const MAX_SKEW_MS = 5 * 60 * 1000;

const sha256Hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

const hmacHex = (secret, payload) =>
    crypto.createHmac('sha256', secret).update(payload).digest('hex');

const timingSafeEqual = (a, b) => {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const ab = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ab.length !== bb.length || ab.length === 0) return false;
    return crypto.timingSafeEqual(ab, bb);
};

/**
 * Produces the payload bytes that the caller signs and that this middleware
 * re-signs to verify. Exposed for unit tests + gateway callers.
 */
export const buildSigningPayload = ({ timestamp, method, path, rawBody }) => {
    const bodyHash = sha256Hex(rawBody || '');
    return `${timestamp}\n${String(method).toUpperCase()}\n${path}\n${bodyHash}`;
};

export const signInternalRequest = ({ secret, method, path, rawBody, timestamp }) => {
    const ts = timestamp || Date.now();
    const payload = buildSigningPayload({ timestamp: ts, method, path, rawBody });
    return {
        timestamp: ts,
        signature: hmacHex(secret, payload),
    };
};

// Express-friendly raw-body capture. Mount BEFORE JSON parsing so we have the
// exact bytes the caller signed.
export const captureRawBody = (req, _res, buf) => {
    if (buf && buf.length) {
        req.rawBody = buf.toString('utf8');
    } else {
        req.rawBody = '';
    }
};

/**
 * Express middleware that enforces the HMAC signature scheme described above.
 * Rejects with 401 on any problem. NEVER leaks which part failed.
 */
export const internalAuthMiddleware = (req, res, next) => {
    const secret = process.env.INTERNAL_SERVICE_SECRET;
    if (!secret) {
        // Refuse to authenticate anything if the deployer forgot to set the
        // shared secret. Fail closed.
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
        // Use originalUrl pre-query-strip so path matches what the caller signed.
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

export default internalAuthMiddleware;
