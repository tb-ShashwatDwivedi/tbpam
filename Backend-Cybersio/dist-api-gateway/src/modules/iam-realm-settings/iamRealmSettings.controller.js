const iamRealmSettingsService = require('./iamRealmSettings.service');
const { requireGatewayAdmin } = require('../../middleware/gatewayAdminMiddleware');

const getPublicRealms = async (req, res) => {
  const result = await iamRealmSettingsService.listPublicRealms();
  res.json(result);
};

const listRealms = async (req, res) => {
  const result = await iamRealmSettingsService.listAdminRealms();
  res.json(result);
};

const getRealm = async (req, res) => {
  const result = await iamRealmSettingsService.getAdminRealm(req.params.realm);
  res.json(result);
};

const createRealm = async (req, res) => {
  const result = await iamRealmSettingsService.createRealm(req.body);
  res.status(201).json(result);
};

const updateRealm = async (req, res) => {
  const result = await iamRealmSettingsService.updateRealm(req.params.realm, req.body);
  res.json(result);
};

const deleteRealm = async (req, res) => {
  const result = await iamRealmSettingsService.deleteRealm(req.params.realm);
  res.json(result);
};

const syncRealms = async (req, res) => {
  const result = await iamRealmSettingsService.syncRealmsFromBulk(req.body);
  res.json(result);
};

const getMeta = async (req, res) => {
  await iamRealmSettingsService.ensureCacheFresh();
  res.json({
    success: true,
    meta: iamRealmSettingsService.getCacheMeta(),
  });
};

module.exports = {
  requireAdmin: requireGatewayAdmin,
  getPublicRealms,
  listRealms,
  getRealm,
  createRealm,
  updateRealm,
  deleteRealm,
  syncRealms,
  getMeta,
};
