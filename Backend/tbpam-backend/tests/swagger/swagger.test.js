import express from 'express';
import request from 'supertest';

const { buildSwaggerSpec } = await import('../../src/swagger/spec.js');
const { registerSwaggerRoutes, isSwaggerEnabled } = await import('../../src/swagger/router.js');

describe('Swagger integration', () => {
  test('builds a spec for backend-owned routes only', () => {
    const spec = buildSwaggerSpec();

    expect(spec.openapi).toBe('3.0.3');
    expect(spec.servers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: '/v1/tbpam' }),
      ]),
    );

    expect(spec.paths['/docs']).toBeDefined();
    expect(spec.paths['/docs/swagger.json']).toBeDefined();
    expect(spec.paths['/getAuthToken']).toBeDefined();
    expect(spec.paths['/notifications/rules']).toBeDefined();
    expect(spec.paths['/asset-requests']).toBeDefined();
    expect(spec.paths['/itsm/tickets']).toBeDefined();
    expect(spec.paths['/script']).toBeDefined();
    expect(spec.paths['/security/dashboard/overview']).toBeDefined();
    expect(spec.paths['/security/anomalies']).toBeDefined();
    expect(spec.paths['/security/anomaly-config/{type}']).toBeDefined();

    expect(spec.paths['/users']).toBeUndefined();
    expect(spec.paths['/groups']).toBeUndefined();
    expect(spec.paths['/connections']).toBeUndefined();
    expect(spec.paths['/vault/{secret}']).toBeUndefined();
    expect(spec.paths['/linux-creds']).toBeDefined();
    expect(spec.paths['/linux-rotate']).toBeDefined();
    expect(spec.paths['/break-glass']).toBeDefined();
    expect(spec.paths['/scanners']).toBeDefined();
    expect(spec.paths['/scanners/scan']).toBeDefined();
    expect(spec.paths['/file-scan-events']).toBeDefined();
    expect(spec.paths['/file-scan-events/export']).toBeDefined();
    expect(spec.paths['/file-scan-events/{id}/outcome']).toBeDefined();
    expect(spec.paths['/file-scan-events/audit']).toBeDefined();
    expect(spec.paths['/iam/roles']).toBeDefined();
    expect(spec.paths['/iam/profiles']).toBeDefined();
    expect(spec.paths['/iam/permissions']).toBeDefined();
    expect(spec.paths['/getAuthToken']).toBeUndefined();
  });

  test('registers swagger json and ui routes when TYPE is development', async () => {
    const previousType = process.env.TYPE;
    process.env.TYPE = 'development';

    const app = express();
    const router = express.Router();

    registerSwaggerRoutes(router);
    app.use('/v1/tbpam', router);

    const specResponse = await request(app).get('/v1/tbpam/docs/swagger.json');

    expect(specResponse.status).toBe(200);
    expect(specResponse.body.openapi).toBe('3.0.3');
    expect(specResponse.body.paths['/docs']).toBeDefined();

    const uiResponse = await request(app).get('/v1/tbpam/docs/');

    expect(uiResponse.status).toBe(200);
    expect(uiResponse.headers['content-type']).toContain('text/html');
    expect(uiResponse.text).toContain('Swagger UI');

    process.env.TYPE = previousType;
  });

  test('does not register swagger routes when TYPE is production', async () => {
    const previousType = process.env.TYPE;
    process.env.TYPE = 'production';

    expect(isSwaggerEnabled()).toBe(false);

    const app = express();
    const router = express.Router();

    registerSwaggerRoutes(router);
    app.use('/v1/tbpam', router);

    const specResponse = await request(app).get('/v1/tbpam/docs/swagger.json');
    const uiResponse = await request(app).get('/v1/tbpam/docs/');

    expect(specResponse.status).toBe(404);
    expect(uiResponse.status).toBe(404);

    process.env.TYPE = previousType;
  });
});
