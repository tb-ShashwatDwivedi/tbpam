import { describe, it, expect } from '@jest/globals';
import {
  parseWindowsEventLog,
  parseWindowsEventLogAsync,
} from '../../src/directAccess/parsers/windowsEventPullParser.js';

const event = (i) => ({
  TimeCreated: '2026-10-08T04:28:38.123456Z',
  EventId: 4624,
  RecordId: 90000 + i,
  Computer: 'WIN-WS01',
  User: `user${i}`,
  Domain: 'CORP',
  IpAddress: `192.168.7.${i % 250}`,
  LogonType: '10',
});

/** A realistic full pull: 900 events inside the ansible banner. */
const bigStdout = (n = 900) =>
  [
    'PLAY [all] *********************************************************************',
    'TASK [raw] ********************************************************************',
    `ok: [WIN-WS01] => ${JSON.stringify(Array.from({ length: n }, (_, i) => event(i)))}`,
    '',
    'PLAY RECAP *********************************************************************',
    `WIN-WS01                    : ok=1    changed=1    unreachable=0    failed=0`,
  ].join('\n');

describe('large Windows pull stays off the event loop', () => {
  it('parses a full 900-event pull correctly', () => {
    const res = parseWindowsEventLog(bigStdout());
    expect(res.ok).toBe(true);
    expect(res.events).toHaveLength(900);
    expect(res.events[0].username).toBe('CORP\\user0');
  });

  it('yields to pending work while mapping, instead of blocking it', async () => {
    // A timer queued before the parse must get to run while parsing is still in progress.
    let firedDuringParse = false;
    const timer = new Promise((resolve) => {
      setTimeout(() => {
        firedDuringParse = true;
        resolve();
      }, 0);
    });

    const parsing = parseWindowsEventLogAsync(bigStdout());
    await timer;
    expect(firedDuringParse).toBe(true);

    const res = await parsing;
    expect(res.ok).toBe(true);
    expect(res.events).toHaveLength(900);
  });

  it('gives the same result as the synchronous parser', async () => {
    const stdout = bigStdout(250);
    const sync = parseWindowsEventLog(stdout);
    const asyncRes = await parseWindowsEventLogAsync(stdout);
    expect(asyncRes.events).toEqual(sync.events);
    expect(asyncRes.skipped).toBe(sync.skipped);
  });
});