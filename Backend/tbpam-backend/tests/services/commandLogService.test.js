import { jest } from '@jest/globals';

const mockQuery = jest.fn();
const mockTriggerNotification = jest.fn().mockResolvedValue({ eventId: 1 });
const mockCreateSSHConnection = jest.fn();
const mockExecuteSSHCommand = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
  queryCybersio: jest.fn(),
}));

await jest.unstable_mockModule('../../src/services/notificationService.js', () => ({
  notificationService: {
    triggerNotification: mockTriggerNotification,
  },
}));

await jest.unstable_mockModule('../../src/helpers/helpers.js', () => ({
  createSSHConnection: mockCreateSSHConnection,
  executeSSHCommand: mockExecuteSSHCommand,
}));

await jest.unstable_mockModule('../../src/vault/hsmHostCommands.js', () => ({
  wrapTbpamCoreCommand: (cmd) => cmd,
}));

const {
  isAlertWorthyCommandLog,
  parseCommandLogLine,
  parsePipeDelimitedCommandLogLine,
  processPendingCommandLogNotifications,
  notifyCommandLogAlert,
} = await import('../../src/services/commandLogService.js');

describe('commandLogService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('flags dangerous, restricted, and blocked command logs as alert-worthy', () => {
    expect(isAlertWorthyCommandLog({ type: 'normal', command_status: 'executed' })).toBe(false);
    expect(isAlertWorthyCommandLog({ type: 'dangerous', command_status: 'executed' })).toBe(true);
    expect(isAlertWorthyCommandLog({ type: 'restricted', command_status: 'blocked' })).toBe(true);
    expect(isAlertWorthyCommandLog({ type: 'normal', command_status: 'blocked' })).toBe(true);
  });

  it('parses pipe-delimited lines when execution_path precedes command', () => {
    const line = [
      '2026-09-14T10:00:00.000Z',
      '42',
      'sess-42',
      'alice',
      '10.0.0.5',
      '/home/alice',
      'ls -la',
      'normal',
      'executed',
      'alice',
    ].join('|');

    const parsed = parsePipeDelimitedCommandLogLine(line);

    expect(parsed).toMatchObject({
      command: 'ls -la',
      execution_path: '/home/alice',
      type: 'normal',
    });
  });

  it('parses pipe-delimited lines when command contains pipe characters', () => {
    const line = [
      '2026-09-14T10:00:00.000Z',
      '42',
      'sess-42',
      'alice',
      '10.0.0.5',
      'cat file | grep secret | wc -l',
      'normal',
      'executed',
      '/home/alice/projects/app',
      'alice',
    ].join('|');

    const parsed = parsePipeDelimitedCommandLogLine(line);

    expect(parsed).toMatchObject({
      asset_ip: '10.0.0.5',
      username: 'alice',
      command: 'cat file | grep secret | wc -l',
      execution_path: '/home/alice/projects/app',
      type: 'normal',
      command_status: 'executed',
      asset_username: 'alice',
    });
  });

  it('parses JSON command log lines', () => {
    const parsed = parseCommandLogLine(JSON.stringify({
      timestamp: '2026-09-14T10:00:00.000Z',
      asset_ip: '10.0.0.5',
      connection_session_id: '42',
      session_id: 'sess-42',
      username: 'alice',
      command: 'rm -rf /',
      type: 'restricted',
      command_status: 'blocked',
    }));

    expect(parsed).toMatchObject({
      asset_ip: '10.0.0.5',
      username: 'alice',
      command: 'rm -rf /',
      type: 'restricted',
      command_status: 'blocked',
    });
  });

  it('triggers command_executed notification for blocked commands', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const sent = await notifyCommandLogAlert({
      id: 42,
      username: 'alice',
      asset_ip: '10.0.0.5',
      command: 'shutdown -h now',
      type: 'restricted',
      command_status: 'blocked',
      connection_session_id: '42',
      session_id: 'sess-42',
    });

    expect(sent).toBe(true);
    expect(mockTriggerNotification).toHaveBeenCalledWith(
      'command_executed',
      expect.objectContaining({
        command_log_id: 42,
        command: 'shutdown -h now',
        command_type: 'restricted',
        status: 'blocked',
      }),
    );
  });

  it('does not re-notify the same command_log id', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });

    const sent = await notifyCommandLogAlert({
      id: 42,
      username: 'alice',
      asset_ip: '10.0.0.5',
      command: 'shutdown -h now',
      type: 'restricted',
      command_status: 'blocked',
    });

    expect(sent).toBe(false);
    expect(mockTriggerNotification).not.toHaveBeenCalled();
  });

  it('processes pending alert-worthy rows since cursor', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ last_line_offset: 5 }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 6,
          username: 'bob',
          asset_ip: '10.0.0.8',
          command: 'passwd root',
          type: 'dangerous',
          command_status: 'blocked',
          connection_session_id: '99',
          session_id: 'sess-99',
        }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const notified = await processPendingCommandLogNotifications();

    expect(notified).toBe(1);
    expect(mockTriggerNotification).toHaveBeenCalledTimes(1);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO log_sync_state'),
      ['__command_log_notify_cursor__', 6],
      { isWrite: true },
    );
  });
});
