import { describe, expect, it } from '@jest/globals';
import { toReportFilePayload } from '../../src/helpers/reportFilePayload.js';

describe('toReportFilePayload', () => {
  it('encodes an attachment buffer as base64 for browser download', () => {
    const payload = toReportFilePayload({
      filename: 'audit.csv',
      contentType: 'text/csv',
      buffer: Buffer.from('col1,col2\na,b\n'),
    });
    expect(payload).toEqual({
      filename: 'audit.csv',
      contentType: 'text/csv',
      content: Buffer.from('col1,col2\na,b\n').toString('base64'),
    });
  });

  it('returns undefined when the file cannot be downloaded', () => {
    expect(toReportFilePayload(null)).toBeUndefined();
    expect(toReportFilePayload({ filename: 'x.csv' })).toBeUndefined();
  });
});
