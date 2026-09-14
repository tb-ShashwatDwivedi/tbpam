// api-gateway/src/services/proxyService.js

const axios = require('axios');
const logger = require('../utils/logger');
const tbiamIntegration = require('./tbiamIntegration');

/**
 * Proxies any request to the TBIAM downstream service
 * @param {Request} req
 * @param {Response} res
 * @returns {Promise<void>}
 */
exports.proxyTbiamRequest = async (req, res) => {
  try {
    // Get the downstream service URL (your service discovery, with health check).
    const serviceBase = await tbiamIntegration.getTbiamServiceUrl();
    const forwardUrl = serviceBase + req.originalUrl;

    // Prepare config: use original method, path, body, query, headers (minus host).
    const axiosConfig = {
      method: req.method,
      url: forwardUrl,
      headers: { ...req.headers, host: undefined },
      params: req.query,
      data: req.body,
      validateStatus: () => true // Don't throw for 4xx/5xx.
    };

    logger.info('Proxying request to TBIAM', {
      method: req.method,
      url: forwardUrl,
      user: req.user?.id
    });

    const result = await axios(axiosConfig);

    // Forward status code and data.
    res.status(result.status);
    Object.entries(result.headers || {}).forEach(([key, value]) => {
      // Exclude 'transfer-encoding' and 'content-encoding' and 'connection' headers if you want.
      if (!['transfer-encoding', 'content-encoding', 'connection'].includes(key))
        res.setHeader(key, value);
    });
    res.send(result.data);
  } catch (error) {
    logger.error('ProxyTbiamRequest failed', {
      message: error.message,
      status: error.response?.status,
      url: req.originalUrl
    });
    res.status(error.response?.status || 500).json({
      error: 'TBIAM Gateway Proxy Error',
      details: error.message
    });
  }
};