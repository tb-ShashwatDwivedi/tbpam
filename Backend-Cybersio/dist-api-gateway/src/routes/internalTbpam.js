const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const authIntegration = require('../services/authIntegration');

const router = express.Router();

router.use(express.json());

const sendAuthError = (res, error) => {
  const status = error.status || error.statusCode || 500;
  return res.status(status).json({
    message: error.message || 'Internal error',
  });
};

router.post('/users', asyncHandler(async (req, res) => {
  try {
    const result = await authIntegration.registerUser({
      ...req.body,
      skipTbpamSync: true,
    });
    res.status(201).json(result);
  } catch (error) {
    sendAuthError(res, error);
  }
}));

router.get('/users/:username', asyncHandler(async (req, res) => {
  try {
    const result = await authIntegration.getUserBasicInfoByUsername(req.params.username);
    const user = result?.user || {};
    res.json({
      ...result,
      user: {
        ...user,
        email: user.email || user.user_email,
        username: user.user_name || req.params.username,
      },
    });
  } catch (error) {
    sendAuthError(res, error);
  }
}));

router.put('/users/:username', asyncHandler(async (req, res) => {
  try {
    const result = await authIntegration.updateUserByUsername(req.params.username, {
      ...req.body,
      skipTbpamSync: true,
    });
    res.json(result);
  } catch (error) {
    sendAuthError(res, error);
  }
}));

router.delete('/users/:username', asyncHandler(async (req, res) => {
  try {
    const result = await authIntegration.deleteUserByUsername(req.params.username, {
      skipTbpamSync: true,
    });
    res.json(result);
  } catch (error) {
    sendAuthError(res, error);
  }
}));

module.exports = router;
