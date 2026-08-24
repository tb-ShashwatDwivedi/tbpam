import { afterEach, describe, expect, it } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { EventEmitter } from 'events';
import {
  closeFileLogger,
  formatIstTimestamp,
  initFileLogger,
  logger,
  requestLoggingMiddleware,
} from '../../src/utils/fileLogger.js';

const makeTempLogFile = () =>
  path.join(os.tmpdir(), `tbpam-logger-test-${Date.now()}-${Math.random().toString(16).slice(2)}.log`);

const waitForFlush = async () => {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setTimeout(resolve, 20));
};

const readLog = (filePath) => fs.readFileSync(filePath, 'utf8');

describe('fileLogger', () => {
  let logFile;

  afterEach(() => {
    closeFileLogger();
    if (logFile && fs.existsSync(logFile)) {
      fs.unlinkSync(logFile);
    }
  });

  it('formats timestamps in IST (UTC+05:30)', () => {
    const utc = new Date('2026-08-23T13:30:00.123Z');
    expect(formatIstTimestamp(utc)).toBe('2026-08-23 19:00:00.123 IST');
  });

  it('writes activity, cybersio, and db logs to the file with IST timestamps', async () => {
    logFile = makeTempLogFile();
    initFileLogger({ filePath: logFile, interceptConsole: false });

    logger.activity('UPDATE_USER_PASSWORD', { target: 'pa3m', performed_by: 'guacadmin' });
    logger.cybersio('User "pa3m" password synced');
    logger.db('Slow query detected: 1200ms', { operation: 'read' });
    await waitForFlush();

    const content = readLog(logFile);
    expect(content).toMatch(/\[ACTIVITY\].*UPDATE_USER_PASSWORD.*pa3m/);
    expect(content).toMatch(/\[CYBERSIO\].*password synced/);
    expect(content).toMatch(/\[DB\].*Slow query detected/);
    expect(content).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} IST/);
  });

  it('redacts passwords and tokens from logged objects', async () => {
    logFile = makeTempLogFile();
    initFileLogger({ filePath: logFile, interceptConsole: false });

    logger.info('user update', {
      username: 'pa3m',
      password: 'SuperSecret123!',
      token: 'abc.def.ghi',
    });
    await waitForFlush();

    const content = readLog(logFile);
    expect(content).toContain('pa3m');
    expect(content).not.toContain('SuperSecret123!');
    expect(content).not.toContain('abc.def.ghi');
    expect(content).toMatch(/\*\*\*/);
  });

  it('mirrors console output into the log file with a classified category', async () => {
    logFile = makeTempLogFile();
    initFileLogger({ filePath: logFile, interceptConsole: true });

    console.log('[CybersioSync] User "pa3m" found in Cybersio');
    console.error('Query error', { error: 'connection refused' });
    await waitForFlush();

    const content = readLog(logFile);
    expect(content).toMatch(/\[CYBERSIO\].*User "pa3m" found in Cybersio/);
    expect(content).toMatch(/\[DB\].*Query error/);
  });

  it('logs HTTP requests after the response finishes', async () => {
    logFile = makeTempLogFile();
    initFileLogger({ filePath: logFile, interceptConsole: false });

    const req = {
      method: 'PUT',
      originalUrl: '/v1/tbpam/users/pa3m?token=secret-token',
      ip: '10.0.0.8',
      headers: {},
    };
    const res = new EventEmitter();
    res.statusCode = 200;
    let nextCalled = false;

    requestLoggingMiddleware(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);

    res.emit('finish');
    await waitForFlush();

    const content = readLog(logFile);
    expect(content).toMatch(/\[HTTP\].*PUT \/v1\/tbpam\/users\/pa3m/);
    expect(content).toMatch(/status=200/);
    expect(content).not.toContain('secret-token');
  });
});
