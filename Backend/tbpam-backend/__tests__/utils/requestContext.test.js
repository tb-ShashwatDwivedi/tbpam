import { requestContext } from '../../src/utils/requestContext.js';

describe('requestContext', () => {
  it('returns undefined outside a run()', () => {
    expect(requestContext.get()).toBeUndefined();
    expect(requestContext.getTenantId()).toBeUndefined();
    expect(requestContext.isSuperAdmin()).toBe(false);
  });

  it('exposes per-run fields inside run()', () => {
    const ctx = {
      tenantId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      tenantCode: 'acme',
      tenantDomain: 'acme.example',
      isSuperAdmin: false,
      userId: 'u-1',
      pamToken: 'tok',
    };
    let captured;
    requestContext.run(ctx, () => {
      captured = {
        full: requestContext.get(),
        tid: requestContext.getTenantId(),
        code: requestContext.getTenantCode(),
        superAdmin: requestContext.isSuperAdmin(),
        uid: requestContext.getUserId(),
        pam: requestContext.getPamToken(),
      };
    });
    expect(captured.full).toEqual(ctx);
    expect(captured.tid).toBe(ctx.tenantId);
    expect(captured.code).toBe('acme');
    expect(captured.superAdmin).toBe(false);
    expect(captured.uid).toBe('u-1');
    expect(captured.pam).toBe('tok');
  });

  it('isolates concurrent runs', async () => {
    const runs = Array.from({ length: 10 }, (_, i) => i);
    const results = await Promise.all(
      runs.map(
        (i) =>
          new Promise((resolve) => {
            requestContext.run({ tenantId: `tenant-${i}`, isSuperAdmin: false }, async () => {
              // Yield to the event loop so runs truly interleave.
              await new Promise((r) => setTimeout(r, Math.random() * 5));
              resolve(requestContext.getTenantId());
            });
          })
      )
    );
    expect(results).toEqual(runs.map((i) => `tenant-${i}`));
  });
});
