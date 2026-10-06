import { describe, expect, it } from '@jest/globals';
import { buildReviewHistoryListWhere } from '../../src/helpers/fileReviewHistory.js';

describe('buildReviewHistoryListWhere', () => {
  it('filters by interval on submitted_at', () => {
    const { where, values } = buildReviewHistoryListWhere({ interval: '30d' });
    expect(where).toContain('h.submitted_at');
    expect(values).toContain('30');
  });

  it('does not use file_scan_events forReview OR filter', () => {
    const { where } = buildReviewHistoryListWhere({ forReview: 'true' });
    expect(where).not.toContain('pending_review');
  });
});
