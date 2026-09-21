import { describe, expect, test } from '@jest/globals';
import {
  isAdminReviewQueueRow,
  isReviewQueueRequest,
  normalizeTransferDirection,
  normalizeTransferStatus,
  parseFileScanPagination,
  sanitizeFileScanMetadata,
} from '../../src/helpers/fileScanEvent.js';

describe('file scan event contract', () => {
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
    });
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
