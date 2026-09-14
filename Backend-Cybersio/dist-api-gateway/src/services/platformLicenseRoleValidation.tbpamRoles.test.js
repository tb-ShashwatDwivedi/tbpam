const axios = require('axios');

jest.mock('axios');

const {
  resolveTbpamProvisionRoles,
} = require('./platformLicenseRoleValidation');

describe('resolveTbpamProvisionRoles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps cyb.user marker to tbiam-admin catalog role id', async () => {
    axios.get.mockResolvedValue({
      status: 200,
      data: {
        success: true,
        data: { role: { id: 12, name: 'tbiam-admin' } },
      },
    });

    const result = await resolveTbpamProvisionRoles(['cyb.user']);

    expect(result).toEqual({ roles: ['12'], catalogRoleIds: [12] });
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/rbac\/roles\/tbiam-admin$/),
      expect.any(Object),
    );
  });

  it('passes through numeric catalog role ids unchanged', async () => {
    const result = await resolveTbpamProvisionRoles(['12', '7']);

    expect(result).toEqual({ roles: ['12', '7'], catalogRoleIds: [12, 7] });
    expect(axios.get).not.toHaveBeenCalled();
  });
});
