import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { controller } from '../../src/controllers/controller.js';
import { service } from '../../src/services/service.js';

describe('controller.updateCybersioUserByUsername', () => {
  let res;

  beforeEach(() => {
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    jest.restoreAllMocks();
  });

  it('delegates the Cybersio username/password/email payload to the service layer', async () => {
    const body = {
      username: 'pa3m',
      password: 'newPassword123!',
      email: 'iaoshfidsof@gmail.com',
    };
    const response = { status: 200, success: true, message: 'User updated successfully' };
    service.updateCybersioUserByUsername = jest.fn().mockResolvedValue(response);

    await controller.updateCybersioUserByUsername(
      { body, ip: '10.0.0.8' },
      res,
    );

    expect(service.updateCybersioUserByUsername).toHaveBeenCalledWith(
      body,
      expect.objectContaining({
        username: process.env.TBPAM_CORE_API_ADMIN_USER || 'cybersio',
        source_ip: '10.0.0.8',
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(response);
  });

  it('returns 400 when the service reports a validation error', async () => {
    service.updateCybersioUserByUsername = jest.fn().mockResolvedValue({
      success: false,
      status: 400,
      message: 'username is required',
    });

    await controller.updateCybersioUserByUsername({ body: {} }, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: 'username is required' });
  });
});
