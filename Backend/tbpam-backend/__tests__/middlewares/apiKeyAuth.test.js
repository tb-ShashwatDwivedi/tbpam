import express from 'express';
import request from 'supertest';
import { apiKeyAuth } from '../../src/middlewares/apiKeyAuth.js';

const makeApp = () => {
  const app = express();
  app.get('/api-logs/login', apiKeyAuth, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
};

describe('apiKeyAuth', () => {
  const previousApiKey = process.env.TBPAM_API_KEY;

  beforeEach(() => {
    process.env.TBPAM_API_KEY = 'test-api-key';
  });

  afterAll(() => {
    if (previousApiKey === undefined) delete process.env.TBPAM_API_KEY;
    else process.env.TBPAM_API_KEY = previousApiKey;
  });

  it('rejects when x-api-key header is missing', async () => {
    const res = await request(makeApp()).get('/api-logs/login');
    expect(res.status).toBe(401);
  });

  it('rejects when x-api-key header is invalid', async () => {
    const res = await request(makeApp())
      .get('/api-logs/login')
      .set('x-api-key', 'wrong-key');
    expect(res.status).toBe(401);
  });

  it('allows request when x-api-key header is valid', async () => {
    const res = await request(makeApp())
      .get('/api-logs/login')
      .set('x-api-key', 'test-api-key');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
