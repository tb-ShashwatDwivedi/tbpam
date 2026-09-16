const { signInternalRequest } = require('../middleware/internalAuth');

describe('internalAuth HMAC signing', () => {
  it('produces a stable hex signature for the same payload', () => {
    const secret = 'unit-test-secret';
    const first = signInternalRequest({
      secret,
      method: 'POST',
      path: '/api/internal/tbpam/users',
      rawBody: '{"username":"alice"}',
      timestamp: 1700000000000,
    });
    const second = signInternalRequest({
      secret,
      method: 'POST',
      path: '/api/internal/tbpam/users',
      rawBody: '{"username":"alice"}',
      timestamp: 1700000000000,
    });
    expect(first.signature).toBe(second.signature);
    expect(first.signature).toMatch(/^[a-f0-9]{64}$/);
  });
});
