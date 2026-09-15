import { describe, expect, it } from '@jest/globals';
import { isGuacamoleUserNotFound } from '../../src/services/service.js';

describe('isGuacamoleUserNotFound', () => {
  it('detects Guacamole NOT_FOUND for a missing username', () => {
    expect(
      isGuacamoleUserNotFound(
        {
          status: 404,
          message: {
            message: 'Not found: "abhimanyu.kumar"',
            type: 'NOT_FOUND',
          },
        },
        'abhimanyu.kumar',
      ),
    ).toBe(true);
  });

  it('ignores unrelated 404 responses', () => {
    expect(
      isGuacamoleUserNotFound(
        { status: 404, message: { message: 'Not found: "connection-99"', type: 'NOT_FOUND' } },
        'abhimanyu.kumar',
      ),
    ).toBe(false);
  });

  it('returns false for successful permission PATCH', () => {
    expect(isGuacamoleUserNotFound({ status: 204, message: null }, 'abhimanyu.kumar')).toBe(false);
  });
});
