// Direct service-to-service user sync (no HMAC). Tenant HMAC routes stay elsewhere.

import express from 'express';
import { controller } from '../controllers/controller.js';
import { captureRawBody, internalAuthMiddleware } from '../middlewares/internalAuth.js';

const router = express.Router();

// Signed by the gateway. Registered before the unsigned JSON parser so the HMAC sees raw bytes.
router.post(
    '/sso-session',
    express.json({ verify: captureRawBody }),
    internalAuthMiddleware,
    controller.ssoSession,
);

router.use(express.json());

router.post('/users/sync-core-permissions', controller.syncCorePermissionsFromInternal);
router.post('/users/upsert', controller.upsertUserFromInternal);
router.put('/users/:username', controller.upsertUserFromInternal);
router.delete('/users/by-username', controller.deleteUserByUsername);

export default router;
