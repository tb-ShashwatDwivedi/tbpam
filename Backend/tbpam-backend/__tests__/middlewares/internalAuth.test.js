import express from 'express';
import request from 'supertest';
import {
  internalAuthMiddleware,
  captureRawBody,
  signInternalRequest,
} from '../../src/middlewares/internalAuth.js';

const SECRET = 'super-secret-for-tests';

function makeApp() {
  const app = express();
  app.use(express.json({ verify: captureRawBody }));
  app.post('/internal/ping', internalAuthMiddleware, (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  return app;
}

describe('internalAuthMiddleware', () => {
  const orig = process.env.INTERNAL_SERVICE_SECRET;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_SECRET = SECRET;
  });
  afterAll(() => {
    if (orig === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = orig;
  });

  it('accepts a correctly signed request', async () => {
    const body = { hello: 'world' };
    const rawBody = JSON.stringify(body);
    const { timestamp, signature } = signInternalRequest({
      secret: SECRET,
      method: 'POST',
      path: '/internal/ping',
      rawBody,
    });

    const res = await request(makeApp())
      .post('/internal/ping')
      .set('content-type', 'application/json')
      .set('x-internal-timestamp', String(timestamp))
      .set('x-internal-signature', signature)
      .send(rawBody);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.body).toEqual(body);
  });

  it('rejects requests missing signature headers', async () => {
    const res = await request(makeApp()).post('/internal/ping').send({});
    expect(res.status).toBe(401);
  });

  it('rejects requests with bad signature', async () => {
    const body = JSON.stringify({ a: 1 });
    const res = await request(makeApp())
      .post('/internal/ping')
      .set('content-type', 'application/json')
      .set('x-internal-timestamp', String(Date.now()))
      .set('x-internal-signature', 'a'.repeat(64))
      .send(body);
    expect(res.status).toBe(401);
  });

  it('rejects stale timestamps (>5 minutes)', async () => {
    const stale = Date.now() - 6 * 60 * 1000;
    const body = JSON.stringify({});
    const { signature } = signInternalRequest({
      secret: SECRET,
      method: 'POST',
      path: '/internal/ping',
      rawBody: body,
      timestamp: stale,
    });
    const res = await request(makeApp())
      .post('/internal/ping')
      .set('content-type', 'application/json')
      .set('x-internal-timestamp', String(stale))
      .set('x-internal-signature', signature)
      .send(body);
    expect(res.status).toBe(401);
  });

  it('rejects when body is tampered with after signing', async () => {
    const signedBody = JSON.stringify({ amount: 1 });
    const { timestamp, signature } = signInternalRequest({
      secret: SECRET,
      method: 'POST',
      path: '/internal/ping',
      rawBody: signedBody,
    });
    const res = await request(makeApp())
      .post('/internal/ping')
      .set('content-type', 'application/json')
      .set('x-internal-timestamp', String(timestamp))
      .set('x-internal-signature', signature)
      .send(JSON.stringify({ amount: 9999 }));
    expect(res.status).toBe(401);
  });

  it('returns 503 when INTERNAL_SERVICE_SECRET is not set', async () => {
    delete process.env.INTERNAL_SERVICE_SECRET;
    const res = await request(makeApp())
      .post('/internal/ping')
      .set('x-internal-timestamp', String(Date.now()))
      .set('x-internal-signature', 'a'.repeat(64))
      .send({});
    expect(res.status).toBe(503);
  });
});
