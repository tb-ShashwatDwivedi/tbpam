import { describe, expect, it } from '@jest/globals';
import {
  attachKillIdentifiers,
  isGuacamoleSessionIdentifier,
  normalizeActiveConnections,
} from '../../src/helpers/sessionKillIdentifier.js';

const UUID = '7fbfb048-13e8-3c37-9a71-57912b2c7507';
const UUID_B = 'aaaaaaaa-13e8-3c37-9a71-57912b2c7507';

describe('sessionKillIdentifier', () => {
  it('recognizes guacamole tunnel UUIDs', () => {
    expect(isGuacamoleSessionIdentifier(UUID)).toBe(true);
    expect(isGuacamoleSessionIdentifier(5149)).toBe(false);
  });

  it('reads identifiers from an object map like Guacamole /activeConnections', () => {
    const normalized = normalizeActiveConnections({
      [UUID]: {
        identifier: UUID,
        connectionIdentifier: '232',
        startDate: Date.parse('2026-08-07T05:38:30.072Z'),
        remoteHost: '192.168.7.41',
        username: 'guacadmin',
      },
    });
    expect(normalized).toHaveLength(1);
    expect(normalized[0].identifier).toBe(UUID);
    expect(normalized[0].connectionId).toBe('232');
  });

  it('sets id to the live tunnel UUID for an active history row', () => {
    const rows = attachKillIdentifiers(
      [{
        id: 5149,
        history_id: 5149,
        username: 'guacadmin',
        server_id: 232,
        source_ip: '192.168.7.41',
        started_at: '2026-08-07T05:38:30.072Z',
        ended_at: null,
        status: 'active',
      }],
      [{
        identifier: UUID,
        connectionIdentifier: '232',
        startDate: Date.parse('2026-08-07T05:38:30.072Z'),
        remoteHost: '192.168.7.41',
        username: 'guacadmin',
      }],
    );

    expect(rows[0].id).toBe(UUID);
    expect(rows[0].identifier).toBe(UUID);
    expect(rows[0].history_id).toBe(5149);
  });

  it('keeps history id for completed sessions', () => {
    const rows = attachKillIdentifiers(
      [{
        id: 5148,
        username: 'guacadmin',
        server_id: 232,
        ended_at: '2026-08-07T05:41:35.935Z',
        status: 'completed',
      }],
      [{ identifier: UUID, connectionIdentifier: '232', username: 'guacadmin' }],
    );
    expect(rows[0].id).toBe(5148);
    expect(rows[0].identifier).toBeNull();
  });

  it('does not reuse one live tunnel for two history rows', () => {
    const rows = attachKillIdentifiers(
      [
        {
          id: 1,
          username: 'guacadmin',
          server_id: 232,
          status: 'active',
          ended_at: null,
          started_at: '2026-08-07T05:38:30.000Z',
        },
        {
          id: 2,
          username: 'guacadmin',
          server_id: 232,
          status: 'active',
          ended_at: null,
          started_at: '2026-08-07T06:00:00.000Z',
        },
      ],
      [
        {
          identifier: UUID,
          connectionIdentifier: '232',
          username: 'guacadmin',
          startDate: Date.parse('2026-08-07T05:38:30.000Z'),
        },
        {
          identifier: UUID_B,
          connectionIdentifier: '232',
          username: 'guacadmin',
          startDate: Date.parse('2026-08-07T06:00:00.000Z'),
        },
      ],
    );
    expect(rows.map((r) => r.id)).toEqual([UUID, UUID_B]);
  });
});
