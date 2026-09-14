const {
  getProductLicenseByCode,
  assertProductLicenseValidity
} = require('../services/licensingService');

function productLicenseMiddleware(productCode) {
  return async (req, res, next) => {
    try {
      const license = await getProductLicenseByCode(productCode);
      assertProductLicenseValidity(license, productCode);
      req.productLicense = license;
      return next();
    } catch (error) {
      return res.status(error.status || 403).json({
        error: error.message,
        code: error.code || 'PRODUCT_LICENSE_REJECTED',
        details: error.details || {}
      });
    }
  };
}

module.exports = { productLicenseMiddleware };
