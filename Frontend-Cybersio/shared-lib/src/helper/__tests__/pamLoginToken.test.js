import { resolvePamTokenFromLogin } from '../pamLoginToken';

describe('resolvePamTokenFromLogin', () => {
  it('reads tbpamresponse.authToken', () => {
    expect(
      resolvePamTokenFromLogin({ tbpamresponse: { authToken: ' guac-abc ' } })
    ).toBe('guac-abc');
  });

  it('reads nested tbpamresponse.data.authToken', () => {
    expect(
      resolvePamTokenFromLogin({
        tbpamresponse: { data: { authToken: 'nested' } },
      })
    ).toBe('nested');
  });

  it('reads tbpamToken string or object', () => {
    expect(resolvePamTokenFromLogin({ tbpamToken: 'plain' })).toBe('plain');
    expect(resolvePamTokenFromLogin({ tbpamToken: { authToken: 'obj' } })).toBe(
      'obj'
    );
  });

  it('returns empty string when missing', () => {
    expect(resolvePamTokenFromLogin({})).toBe('');
    expect(resolvePamTokenFromLogin(null)).toBe('');
  });
});
