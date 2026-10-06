import { describe, expect, test } from '@jest/globals';
import {
  isAdminReviewQueueRow,
  isReviewQueueRequest,
  isTransferCancelledByUser,
  normalizeTransferDirection,
  normalizeTransferStatus,
  parseFileScanIntervalDays,
  parseFileScanPagination,
  fileScanReviewExpiresAt,
  fileScanReviewTtlMs,
  resolveTransferDisplayLabel,
  sanitizeFileScanMetadata,
} from '../../src/helpers/fileScanEvent.js';

describe('file scan event contract', () => {
  test('fileScanReviewExpiresAt defaults to ~24h admin review window', () => {
    const prev = process.env.FILE_SCAN_REVIEW_TTL_HOURS;
    delete process.env.FILE_SCAN_REVIEW_TTL_HOURS;
    const expires = fileScanReviewExpiresAt();
    const deltaMs = expires.getTime() - Date.now();
    expect(deltaMs).toBeGreaterThan(23 * 60 * 60 * 1000);
    expect(deltaMs).toBeLessThanOrEqual(fileScanReviewTtlMs() + 1000);
    if (prev !== undefined) process.env.FILE_SCAN_REVIEW_TTL_HOURS = prev;
  });

  test.each([
    ['upload', 'inbound'],
    ['inbound', 'inbound'],
    ['download', 'outbound'],
    ['outbound', 'outbound'],
    [undefined, null],
    ['sideways', null],
  ])('normalizes %p to %p', (input, expected) => {
    expect(normalizeTransferDirection(input)).toBe(expected);
  });

  test('converts one-based API pagination to SQL offset', () => {
    expect(parseFileScanPagination({ page: '2', limit: '10' })).toEqual({
      page: 2,
      limit: 10,
      offset: 10,
      exporting: false,
    });
  });

  test.each([
    ['completed', 'completed'],
    ['failed', 'failed'],
    ['in_progress', 'in_progress'],
    ['expired', 'expired'],
    ['blocked', null],
  ])('normalizes transfer status %p to %p', (input, expected) => {
    expect(normalizeTransferStatus(input)).toBe(expected);
  });

  test('bounds invalid pagination values', () => {
    expect(parseFileScanPagination({ page: '-1', limit: '1000' })).toEqual({
      page: 1,
      limit: 100,
      offset: 0,
      exporting: false,
    });
  });

  test('export pagination raises the cap and default limit', () => {
    expect(parseFileScanPagination({ export: 'true' })).toEqual({
      page: 1,
      limit: 5000,
      offset: 0,
      exporting: true,
    });
  });

  test.each([
    ['1d', 1],
    ['7 days', 7],
    ['30d', 30],
    ['0d', null],
    ['400d', null],
    ['', null],
  ])('parses interval %p as %p days', (interval, expected) => {
    expect(parseFileScanIntervalDays(interval)).toBe(expected);
  });

  test('sanitizes and bounds metadata from tbpam-core', () => {
    const metadata = sanitizeFileScanMetadata({
      fileName: ' report.pdf ',
      direction: 'upload',
      username: 'alice',
      contentType: 'application/pdf',
      source: '/home/alice/report.pdf',
      destination: '/srv/inbox/report.pdf',
      connectionId: '42',
      connectionName: 'Production Linux',
      assetHostname: 'prod-01',
      assetIp: '192.168.1.20',
      transferId: 'transfer-123',
    });

    expect(metadata).toEqual({
      fileName: 'report.pdf',
      direction: 'inbound',
      username: 'alice',
      contentType: 'application/pdf',
      source: '/home/alice/report.pdf',
      destination: '/srv/inbox/report.pdf',
      connectionId: '42',
      connectionName: 'Production Linux',
      assetHostname: 'prod-01',
      assetIp: '192.168.1.20',
      transferId: 'transfer-123',
      sessionId: null,
    });
  });

  test('collapses repeated slashes in transfer paths only', () => {
    const metadata = sanitizeFileScanMetadata({
      source: '/dev//uploads///file.txt',
      destination: '//downloads//file.txt',
    });

    expect(metadata.source).toBe('/dev/uploads/file.txt');
    expect(metadata.destination).toBe('/downloads/file.txt');
  });
});

describe('transfer display label', () => {
  test.each([
    [{
      scan_status: 'allowed',
      action_taken: 'skipped',
      transfer_status: 'in_progress',
      direction: 'inbound',
    }, 'Allowed'],
    [{
      scan_status: 'allowed',
      action_taken: 'skipped',
      transfer_status: 'in_progress',
      direction: 'outbound',
    }, 'Completed'],
    [{
      scan_status: 'rejected',
      action_taken: 'blocked',
      transfer_status: 'not_started',
    }, 'Blocked'],
    [{
      scan_status: 'blocked',
      action_taken: 'blocked',
      transfer_status: 'not_started',
    }, 'Blocked'],
    [{
      scan_status: 'pending_review',
      action_taken: 'pending_approval',
      transfer_status: 'not_started',
    }, 'Held'],
    [{
      scan_status: 'approved',
      action_taken: 'allowed',
      transfer_status: 'not_started',
    }, 'Awaiting transfer'],
    [{
      scan_status: 'allowed',
      action_taken: 'allowed',
      transfer_status: 'in_progress',
    }, 'Completed'],
  ])('%j → %s', (row, expected) => {
    expect(resolveTransferDisplayLabel(row)).toBe(expected);
  });
});

describe('file review queue query flag', () => {
  test.each([
    [{ forReview: 'true' }, true],
    [{ forReview: '1' }, true],
    [{ for_review: 'yes' }, true],
    [{ forReview: 'false' }, false],
    [{}, false],
  ])('%j is review queue=%s', (query, expected) => {
    expect(isReviewQueueRequest(query)).toBe(expected);
  });

  test('cancelled transfer detected from user_message when transfer still not_started', () => {
    expect(isTransferCancelledByUser({
      user_message: 'Transfer cancelled by user.',
      transfer_status: 'not_started',
    })).toBe(true);
  });

  test('PAM review expiry is session closed, not cancelled by user', () => {
    expect(isTransferCancelledByUser({
      decision_reason: 'expired',
      scan_status: 'expired',
      transfer_status: 'expired',
      user_message: 'Review expired or session closed. Transfer cancelled.',
    })).toBe(false);
    expect(resolveTransferDisplayLabel({
      scan_status: 'expired',
      transfer_status: 'expired',
      user_message: 'Session closed. Review window ended or connection ended.',
    })).toBe('Expired');
  });

  test('cancelled transfer is excluded from review queue but visible in activity log', () => {
    expect(isTransferCancelledByUser({ reason: 'cancelled_by_user' })).toBe(true);
    expect(isAdminReviewQueueRow({
      scanStatus: 'pending_review',
      transferStatus: 'failed',
      reason: 'cancelled_by_user',
    })).toBe(false);
    expect(isAdminReviewQueueRow({
      scanStatus: 'pending_review',
      user_message: 'Transfer cancelled by user.',
      transfer_status: 'not_started',
    })).toBe(false);
    expect(isAdminReviewQueueRow({
      scanStatus: 'pending_review',
      transferStatus: 'failed',
    })).toBe(false);
  });

  test.each([
    [{ scan_status: 'pending_review', action_taken: 'pending_approval', scan_result: 'malicious' }, true],
    [{ scanStatus: 'approved', action: 'allowed', scanResult: 'malicious', transferStatus: 'completed' }, true],
    [{ scanStatus: 'expired', action: 'blocked', scanResult: 'malicious', transferStatus: 'expired' }, true],
    [{ scanStatus: 'allowed', action: 'allowed', scanResult: 'clean', transferStatus: 'completed' }, false],
    [{ scanStatus: 'blocked', action: 'blocked', scanResult: 'malicious' }, false],
    [{ scanStatus: 'rejected', action: 'blocked', scanResult: 'malicious' }, true],
  ])('%j belongs in admin review=%s', (row, expected) => {
    expect(isAdminReviewQueueRow(row)).toBe(expected);
  });
});
