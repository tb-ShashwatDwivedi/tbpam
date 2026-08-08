import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { controller } from '../../src/controllers/controller.js';
import { service } from '../../src/services/service.js';

describe('controller.updateUserPasswordByUsername', () => {
  let res;

  beforeEach(() => {
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    jest.restoreAllMocks();
  });

  it('delegates the password update request to the service layer', async () => {
    const response = { status: 200, success: true, message: 'Password updated successfully' };
    service.updateUserPasswordByUsername = jest.fn().mockResolvedValue(response);

    await controller.updateUserPasswordByUsername(
      { body: { username: 'alice', password: 'newPassword123!' } },
      res,
    );

    expect(service.updateUserPasswordByUsername).toHaveBeenCalledWith(
      { username: 'alice', password: 'newPassword123!' },
      undefined,
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(response);
  });

  it('delegates the email update request to the service layer', async () => {
    const response = { status: 200, success: true, message: 'Email updated successfully' };
    service.updateUserPasswordByUsername = jest.fn().mockResolvedValue(response);

    await controller.updateUserPasswordByUsername(
      { body: { username: 'alice', email: 'alice@example.com' } },
      res,
    );

    expect(service.updateUserPasswordByUsername).toHaveBeenCalledWith(
      { username: 'alice', email: 'alice@example.com' },
      undefined,
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(response);
  });
});
