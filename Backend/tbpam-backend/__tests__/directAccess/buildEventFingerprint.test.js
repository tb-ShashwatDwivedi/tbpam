import { describe, it, expect } from '@jest/globals';
import { directAccessRepository } from '../../src/directAccess/repository/directAccessRepository.js';

describe('buildEventFingerprint', () => {
  it('uses wallSecond so auth.log and journald copies of one login collide', () => {
    const base = {
      connectionId: 42,
      username: 'alice',
      sourceClientIp: '10.0.0.5',
      authResult: 'accepted',
    };
    const authWall = 1_700_000_000;
    const fpAuth = directAccessRepository.buildEventFingerprint({
      ...base,
      eventTime: new Date('2024-11-14T22:13:20.000Z'),
      wallSecond: authWall,
    });
    const fpJournal = directAccessRepository.buildEventFingerprint({
      ...base,
      eventTime: new Date('2024-11-14T16:43:20.000Z'),
      wallSecond: authWall,
    });
    expect(fpAuth).toBe(fpJournal);
  });

  it('strips CIDR suffix from source IP in the payload', () => {
    const a = directAccessRepository.buildEventFingerprint({
      connectionId: 1,
      eventTime: new Date('2026-01-01T00:00:00Z'),
      username: 'u',
      sourceClientIp: '192.168.1.10/32',
      authResult: 'failed',
    });
    const b = directAccessRepository.buildEventFingerprint({
      connectionId: 1,
      eventTime: new Date('2026-01-01T00:00:00Z'),
      username: 'u',
      sourceClientIp: '192.168.1.10',
      authResult: 'failed',
    });
    expect(a).toBe(b);
  });
});
