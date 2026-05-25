import express from 'express';
import request from 'supertest';
import { tenantContext } from '../../src/middlewares/tenantContext.js';
import { requestContext } from '../../src/utils/requestContext.js';

function makeApp() {
  const app = express();
  app.use(tenantContext);
  app.get('/echo', (req, res) => {
    const ctx = requestContext.get();
    res.json({ ctx, reqCtx: req.tenantContext });
  });
  return app;
}

describe('tenantContext middleware', () => {
  const origEnforce = process.env.MULTITENANCY_ENFORCE;
  afterAll(() => {
    if (origEnforce === undefined) delete process.env.MULTITENANCY_ENFORCE;
    else process.env.MULTITENANCY_ENFORCE = origEnforce;
  });

  describe('dormant mode (MULTITENANCY_ENFORCE !== "true")', () => {
    beforeEach(() => {
      process.env.MULTITENANCY_ENFORCE = 'false';
    });

    it('populates context from headers', async () => {
      const app = makeApp();
      const res = await request(app)
        .get('/echo')
        .set('x-tenant-id', 't1')
        .set('x-tenant-code', 'acme')
        .set('x-tenant-domain', 'acme.example')
        .set('x-is-super-admin', 'false')
        .set('x-user-id', 'u1');
      expect(res.status).toBe(200);
      expect(res.body.ctx.tenantId).toBe('t1');
      expect(res.body.ctx.tenantCode).toBe('acme');
      expect(res.body.ctx.tenantDomain).toBe('acme.example');
      expect(res.body.ctx.isSuperAdmin).toBe(false);
      expect(res.body.ctx.userId).toBe('u1');
      expect(res.body.reqCtx).toEqual(res.body.ctx);
    });

    it('allows requests with no tenant headers', async () => {
      const app = makeApp();
      const res = await request(app).get('/echo');
      expect(res.status).toBe(200);
      expect(res.body.ctx.tenantId).toBeNull();
      expect(res.body.ctx.isSuperAdmin).toBe(false);
    });

    it('recognises super-admin flag', async () => {
      const app = makeApp();
      const res = await request(app).get('/echo').set('x-is-super-admin', 'true');
      expect(res.status).toBe(200);
      expect(res.body.ctx.isSuperAdmin).toBe(true);
    });
  });

  describe('enforce mode (MULTITENANCY_ENFORCE === "true")', () => {
    beforeEach(() => {
      process.env.MULTITENANCY_ENFORCE = 'true';
    });

    it('rejects requests with no tenant and non-super-admin', async () => {
      const app = makeApp();
      const res = await request(app).get('/echo');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('TENANT_HEADER_REQUIRED');
    });

    it('allows super-admin requests with no tenant', async () => {
      const app = makeApp();
      const res = await request(app).get('/echo').set('x-is-super-admin', 'true');
      expect(res.status).toBe(200);
      expect(res.body.ctx.isSuperAdmin).toBe(true);
      expect(res.body.ctx.tenantId).toBeNull();
    });

    it('allows tenant-id requests', async () => {
      const app = makeApp();
      const res = await request(app).get('/echo').set('x-tenant-id', 't1');
      expect(res.status).toBe(200);
      expect(res.body.ctx.tenantId).toBe('t1');
    });
  });
});
