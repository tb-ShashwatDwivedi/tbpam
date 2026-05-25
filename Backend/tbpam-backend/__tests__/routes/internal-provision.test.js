import express from 'express';
import request from 'supertest';
import { testQuery, makeTenantUuid, cleanupTestData } from '../helpers/testDb.js';
import { markerId } from '../helpers/fixtures.js';
import { signInternalRequest } from '../../src/middlewares/internalAuth.js';
import internalRouter from '../../src/routes/internal.route.js';

const SECRET = 'test-internal-secret';

function makeApp() {
  const app = express();
  // Mount exactly like production: internal routes own their own JSON parser.
  app.use('/internal', internalRouter);
  return app;
}

async function call(app, { body }) {
  const rawBody = JSON.stringify(body || {});
  const path = '/internal/tenant/provision';
  const { timestamp, signature } = signInternalRequest({
    secret: SECRET,
    method: 'POST',
    path,
    rawBody,
  });
  return request(app)
    .post(path)
    .set('content-type', 'application/json')
    .set('x-internal-timestamp', String(timestamp))
    .set('x-internal-signature', signature)
    .send(rawBody);
}

describe('POST /internal/tenant/provision', () => {
  const origSecret = process.env.INTERNAL_SERVICE_SECRET;
  beforeAll(() => {
    process.env.INTERNAL_SERVICE_SECRET = SECRET;
  });
  afterAll(async () => {
    await cleanupTestData();
    if (origSecret === undefined) delete process.env.INTERNAL_SERVICE_SECRET;
    else process.env.INTERNAL_SERVICE_SECRET = origSecret;
  });

  it('provisions a tenant root group and returns 200', async () => {
    const app = makeApp();
    const tenantId = makeTenantUuid();
    const tenantCode = markerId('prov');
    const res = await call(app, { body: { tenantId, tenantCode } });
    expect(res.status).toBe(200);
    expect(res.body.tenantId).toBe(tenantId);
    expect(res.body.tenantRootGroup.name).toBe(`tenant::${tenantCode}::root`);
    expect(res.body.alreadyProvisioned).toBe(false);

    const map = await testQuery(
      `SELECT 1 FROM tbpam_tenant_user_group_map WHERE tenant_id = $1 AND is_tenant_root = TRUE`,
      [tenantId]
    );
    expect(map.rowCount).toBe(1);
  });

  it('is idempotent on the second call', async () => {
    const app = makeApp();
    const tenantId = makeTenantUuid();
    const tenantCode = markerId('prov-idem');
    const r1 = await call(app, { body: { tenantId, tenantCode } });
    const r2 = await call(app, { body: { tenantId, tenantCode } });
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r2.body.alreadyProvisioned).toBe(true);
    expect(r2.body.tenantRootGroup.userGroupId).toBe(r1.body.tenantRootGroup.userGroupId);
  });

  it('rejects missing tenantId / tenantCode with 400', async () => {
    const app = makeApp();
    const r1 = await call(app, { body: { tenantCode: 'x' } });
    expect(r1.status).toBe(400);
    const r2 = await call(app, { body: { tenantId: makeTenantUuid() } });
    expect(r2.status).toBe(400);
  });

  it('rejects unsigned requests with 401', async () => {
    const app = makeApp();
    const res = await request(app)
      .post('/internal/tenant/provision')
      .set('content-type', 'application/json')
      .send({ tenantId: makeTenantUuid(), tenantCode: 'x' });
    expect(res.status).toBe(401);
  });

  it('rejects bad UUID with 400 after signature passes', async () => {
    const app = makeApp();
    const res = await call(app, { body: { tenantId: 'not-a-uuid', tenantCode: 'x' } });
    expect(res.status).toBe(400);
  });
});
