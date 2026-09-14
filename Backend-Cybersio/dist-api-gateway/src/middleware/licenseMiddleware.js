const { query } = require('../database/db');
const { ensureWithinLimit, ensureWithinLimitSIEM } = require('../services/licenseService');
const { getUserTypeFromRoles } = require('../services/platformLicenseRoleValidation');
const jwt = require('jsonwebtoken');
const licenseIntegration = require('../services/licenseIntegration');
const logger = require('../utils/logger');
function enforceLicense(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimit(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED1',
        message: e.message,
        details: e.details ||"no details"
      });
    }
  };
}

function enforceLicenseSIEM(options = {}) {
  const { type, assetKind } = options;
  // console.log("-----------------enforceLicense middleware1--------------------",options , process.env.TBIAM_PRODUCT_ID);
  return async (req, res, next) => {
    try {
      await ensureWithinLimitSIEM(req, { type, assetKind });
      next();
    } catch (e) {
      const status = e.status || 403;
      return res.status(status).json({
        error: e.code || 'LICENSE_ENFORCEMENT_FAILED2',
        message: e.message,
        details: e.details ||"no details siem"
      });
    }
  };
}

// function licenseMiddleware(requiredProductId = null) {
//   return async (req, res, next) => {
//     try {
//       // =============================
//       // 1. Check Authorization Header
//       // =============================
//       const authHeader = req.headers.authorization;

//       if (!authHeader || !authHeader.startsWith("Bearer ")) {
//         return res.status(401).json({
//           message: "Authorization token missing"
//         });
//       }

//       const token = authHeader.split(" ")[1];
//       // =============================
//       // 2. Verify Token
//       // =============================
//       const decoded = jwt.verify(
//         token,
//         process.env.JWT_SECRET || "supersecretkey"
//       );

//       let userId = decoded?.admin_id ;
//       if(!userId){
//         userId = decoded?.user_id;
//       }
//       if (!userId) {
//         return res.status(401).json({
//           message: "Invalid token payload"
//         });
//       }
//       if (!requiredProductId) {
//         return res.status(500).json({
//           message: "Product context missing for license check"
//         });
//       }

//       // =============================
//       // 3. Check Active Product License
//       // =============================
//       const licenseResult = await query(
//         `SELECT *
//          FROM product_licenses
//          WHERE product_id = $1
//            AND status IN ('active', 'validated')
//            AND start_date <= NOW()
//            AND grace_end_date >= NOW()
//          ORDER BY updated_at DESC
//          LIMIT 1`,
//         [requiredProductId]
//       );

//       const activeProductLicense = licenseResult.rows[0];
//       if (!activeProductLicense) {
//         return res.status(403).json({
//           message: "Product license expired or inactive"
//         });
//       }

//       // =============================
//       // 5. Attach License to Request
//       // =============================
//       req.license = activeProductLicense;
//       req.licenseUserId = userId;

//       next();

//     } catch (error) {
//       console.error("License middleware error:", error);

//       if (error.name === "TokenExpiredError") {
//         return res.status(401).json({
//           message: "Token expired"
//         });
//       }

//       if (error.name === "JsonWebTokenError") {
//         return res.status(401).json({
//           message: "Invalid token"
//         });
//       }

//       return res.status(500).json({
//         message: "Internal server error"
//       });
//     }
//   };
// }


const licenseMiddleware = (requiredProductId) => {
  return async (req, res, next) => {
    try {
      if (!requiredProductId) {
        return res.status(500).json({
          message: "Product ID is required"
        });
      }

      // =============================
      // 1. Fetch Active License
      // =============================
      const { rows } = await query(
        `
        SELECT license_id, product_id, license_key, 
               start_date, end_date, grace_end_date,
               status, enforcement_mode
        FROM product_licenses
        WHERE product_id = $1
        AND status IN ('active', 'validated')
        AND start_date <= NOW()
        AND grace_end_date >= NOW()
        ORDER BY updated_at DESC
        LIMIT 1
        `,
        [requiredProductId]
      );

      const license = rows[0];

      if (!license) {
        return res.status(403).json({
          message: "No active license for this product"
        });
      }

      // =============================
      // 2. Enforcement Logic
      // =============================
      const now = new Date();
      const isExpired = new Date(license.end_date) < now;

      if (isExpired && license.enforcement_mode === "hard") {
        return res.status(403).json({
          message: "License expired"
        });
      }

      // =============================
      // 3. Attach to Request
      // =============================
      req.license = license;

      next();

    } catch (error) {
      console.error("License middleware error:", error);

      return res.status(500).json({
        message: "Internal server error"
      });
    }
  };
};


function enforcePlatformProductLicense(options = {}) {
  const { type } = options;

  return async (req, res, next) => {
    try {
      // const platformProductId = process.env.PLATFORM_PRODUCT_ID;
      // if (!platformProductId) {
      //   return res.status(500).json({
      //     error: 'PLATFORM_PRODUCT_ID is not configured',
      //     code: 'PLATFORM_PRODUCT_ID_MISSING'
      //   });
      // }

      // Bootstrap rule: when no users exist, only superAdmin can be created.
      const usersCountResult = await query(
        `SELECT COUNT(*)::int AS c FROM users WHERE is_deleted = false`
      );
      const usersCount = usersCountResult.rows[0]?.c || 0;
console.log("usersCount:::::::::", usersCount);
      if (type === 'user' && usersCount === 0) {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const hasSuperAdmin = roles.some((role) => String(role).toLowerCase() === 'super_admin');

        if (!hasSuperAdmin) {
          return res.status(400).json({
            error: 'First user must be superAdmin',
            code: 'FIRST_USER_MUST_BE_SUPERADMIN'
          });
        }

        req.platformBootstrap = true;
        return next();
      }

      // Enforce platform license for user creation after bootstrap.
      const licenseResult = await query(
        `SELECT *
         FROM platform_license
         WHERE status IN ('active', 'validated')
           AND start_date <= NOW()
           AND grace_end_date >= NOW()
         ORDER BY updated_at DESC
         LIMIT 1`
      );
console.log("licenseResult:::::::::", licenseResult.rows);
      const platformLicense = licenseResult.rows[0];
      if (!platformLicense) {
        return res.status(403).json({
          message: 'No active platform license found',
          code: 'PLATFORM_LICENSE_NOT_ACTIVE'
        });
      }

      if (type === 'user') {
        const roles = Array.isArray(req.body?.roles) ? req.body.roles : [];
        const { isAdmin } = await getUserTypeFromRoles(roles);

        if (isAdmin && platformLicense.current_admins >= platformLicense.max_admins) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'Admin license limit exceeded'
          });
        }

        if (!isAdmin && platformLicense.current_users >= platformLicense.max_users) {
          return res.status(platformLicense.enforcement_mode === 'soft' ? 429 : 403).json({
            success: false,
            message: 'User license limit exceeded'
          });
        }
      }

      req.platformLicense = platformLicense;
      // req.platformProductId = platformProductId;
      return next();
    } catch (error) {
      logger.error('Platform product license middleware failed', {
        error: error.message,
        code: error.code || null
      });
      return res.status(error.status || 500).json({
        error: error.message || 'License enforcement failed',
        code: error.code || 'PLATFORM_LICENSE_ENFORCEMENT_FAILED'
      });
    }
  };
}






function enforceLicensedFeature(featureKey) {
  return async (req, res, next) => {
    try {
      const productId = req.license?.product_id;
      if (!productId) {
        return res.status(500).json({ message: 'License context missing for feature check' });
      }
      const { ensureFeatureEnabled } = require('../services/licenseService');
      await ensureFeatureEnabled(productId, featureKey);
      return next();
    } catch (error) {
      return res.status(error.status || 403).json({
        error: error.code || 'LICENSE_FEATURE_DISABLED',
        message: error.message,
      });
    }
  };
}

module.exports = {
  enforceLicense,
  enforceLicenseSIEM,
  licenseMiddleware,
  enforcePlatformProductLicense,
  enforceLicensedFeature,
};


