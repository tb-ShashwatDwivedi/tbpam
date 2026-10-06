import { jest } from '@jest/globals';

const mockQuery = jest.fn();

await jest.unstable_mockModule('../../src/config/db.js', () => ({
  query: mockQuery,
}));

const { notificationService } = await import('../../src/services/notificationService.js');

describe('notification rules — removed event types', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('rejects creating a rule for target_accessed', async () => {
    const result = await notificationService.createNotificationRule({
      rule_name: 'Old rule',
      event_type: 'target_accessed',
      recipients: { email: ['admin@example.com'] },
    });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/no longer supported/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects updating a rule to target_accessed', async () => {
    const result = await notificationService.updateNotificationRule(1, {
      event_type: 'target_accessed',
    });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/no longer supported/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects creating a rule with malformed email recipients before persistence', async () => {
    const result = await notificationService.createNotificationRule({
      rule_name: 'Security rule',
      event_type: 'breach_attempt',
      channels: ['email'],
      recipients: { email: ['not-an-email'] },
    });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/valid email/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects updating a rule with malformed email recipients before persistence', async () => {
    const result = await notificationService.updateNotificationRule(1, {
      channels: ['email'],
      recipients: { email: ['admin@example'] },
    });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/valid email/i);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
