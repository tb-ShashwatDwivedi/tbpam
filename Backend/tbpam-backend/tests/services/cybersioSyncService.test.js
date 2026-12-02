import { jest, describe, it, expect, beforeEach } from '@jest/globals';

const internalRequest = jest.fn();
const v2Request = jest.fn();
jest.unstable_mockModule('../../src/services/cybersioInternalClient.js', () => ({
  isCybersioPeerConfigured: () => true,
  cybersioInternalRequest: internalRequest,
  cybersioV2Request: v2Request,
}));

const {
  provisionCybersioUserStrict,
  pushCybersioProfileStrict,
  deleteCybersioUserStrict,
  deleteCybersioUserByUsername,
  syncUserWithCybersio,
} = await import('../../src/services/cybersioSyncService.js');

describe('cybersioSyncService strict peer calls', () => {
  beforeEach(() => {
    internalRequest.mockReset();
  });

  it('provision succeeds when CyberSIO returns 201', async () => {
    internalRequest.mockResolvedValue({ status: 201, data: { message: 'created' } });
    const result = await provisionCybersioUserStrict({
      username: 'alice',
      password: 'Secret123!',
      email: 'alice@example.com',
    });
    expect(result).toEqual({ ok: true, created: true });
    expect(internalRequest).toHaveBeenCalledWith({
      method: 'POST',
      path: '/api/internal/tbpam/users',
      body: expect.objectContaining({
        username: 'alice',
        email: 'alice@example.com',
        skipTbpamSync: true,
      }),
    });
  });

  it('provision treats 409 as already synced', async () => {
    internalRequest.mockResolvedValue({ status: 409, data: { message: 'Username already exists' } });
    const result = await provisionCybersioUserStrict({
      username: 'alice',
      password: 'Secret123!',
      email: 'alice@example.com',
    });
    expect(result).toEqual({ ok: true, created: false });
  });

  it('provision blocks on license or validation failure', async () => {
    internalRequest.mockResolvedValue({
      status: 403,
      data: { message: 'User license limit exceeded' },
    });
    const result = await provisionCybersioUserStrict({
      username: 'alice',
      password: 'Secret123!',
      email: 'alice@example.com',
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(403);
    expect(result.message).toMatch(/license/i);
  });

  it('provision blocks when CyberSIO is unreachable', async () => {
    internalRequest.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const result = await provisionCybersioUserStrict({
      username: 'alice',
      password: 'Secret123!',
      email: 'alice@example.com',
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(503);
  });

  it('push profile returns friendly message on duplicate email', async () => {
    internalRequest.mockResolvedValue({
      status: 409,
      data: { message: 'A user with this email address already exists' },
    });
    const result = await pushCybersioProfileStrict({
      username: 'alice',
      email: 'taken@example.com',
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(409);
    expect(result.message).toBe('A user with this email address already exists');
  });

  it('push profile upserts when user is missing (404 then POST)', async () => {
    internalRequest
      .mockResolvedValueOnce({ status: 404, data: { message: 'User not found' } })
      .mockResolvedValueOnce({ status: 201, data: {} });
    const result = await pushCybersioProfileStrict({
      username: 'alice',
      password: 'Secret123!',
      email: 'alice@example.com',
    });
    expect(result.ok).toBe(true);
    expect(internalRequest.mock.calls[0][0].method).toBe('PUT');
    expect(internalRequest.mock.calls[1][0].method).toBe('POST');
  });

  it('delete is best-effort and treats 404 as success', async () => {
    internalRequest.mockResolvedValue({ status: 404, data: {} });
    await expect(deleteCybersioUserStrict('alice')).resolves.toEqual({ ok: true });
  });

  it('login sync looks up only and does not register', async () => {
    internalRequest.mockResolvedValue({
      status: 404,
      data: { message: 'not found' },
    });
    const result = await syncUserWithCybersio('missing', 'pw', 'a@b.com');
    expect(result.synced).toBe(false);
    expect(internalRequest).toHaveBeenCalledTimes(1);
    expect(internalRequest.mock.calls[0][0].method).toBe('GET');
  });
});

describe('cybersioSyncService - delete through the public v2 API', () => {
  beforeEach(() => {
    v2Request.mockReset();
  });

  it('resolves the CyberSIO user id and deletes it with the caller token', async () => {
    v2Request
      .mockResolvedValueOnce({ status: 200, data: { data: [{ id: 'iam-7', username: 'alice' }] } })
      .mockResolvedValueOnce({ status: 204, data: null });

    const result = await deleteCybersioUserByUsername({ username: 'alice', userBearer: 'jwt' });

    expect(result).toMatchObject({ ok: true, deleted: true, userId: 'iam-7' });
    expect(v2Request.mock.calls[1][0].path).toBe('/v2/api/users/iam-7');
    expect(v2Request.mock.calls[1][0].userBearer).toBe('jwt');
    expect(v2Request.mock.calls[1][0].includeServiceKey).toBe(false);
  });

  it('treats an unknown user as already gone', async () => {
    v2Request.mockResolvedValue({ status: 200, data: { data: [] } });

    const result = await deleteCybersioUserByUsername({ username: 'alice', userBearer: 'jwt' });

    expect(result.ok).toBe(true);
    expect(result.reason).toBe('not-found');
    expect(v2Request).toHaveBeenCalledTimes(1);
  });

  it('reports the failure when CyberSIO refuses the delete', async () => {
    v2Request
      .mockResolvedValueOnce({ status: 200, data: { data: [{ id: 'iam-7', username: 'alice' }] } })
      .mockResolvedValueOnce({ status: 403, data: { message: 'not allowed' } });

    const result = await deleteCybersioUserByUsername({ username: 'alice', userBearer: 'jwt' });

    expect(result.ok).toBe(false);
    expect(result.status).toBe(403);
  });

  it('does not call CyberSIO without an access token', async () => {
    const result = await deleteCybersioUserByUsername({ username: 'alice' });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-token');
    expect(v2Request).not.toHaveBeenCalled();
  });
});
