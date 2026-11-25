// Direct service-to-service user sync (no HMAC). Tenant HMAC routes stay elsewhere.

import express from 'express';
import { controller } from '../controllers/controller.js';

const router = express.Router();

router.use(express.json());

router.post('/users/sync-core-permissions', controller.syncCorePermissionsFromInternal);
router.post('/users/upsert', controller.upsertUserFromInternal);
router.put('/users/:username', controller.upsertUserFromInternal);
router.delete('/users/by-username', controller.deleteUserByUsername);

export default router;
