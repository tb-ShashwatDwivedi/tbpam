// Internal, service-to-service routes for TBPAM.
//
// Mounted BEFORE the global JSON parser in index.js. Every endpoint added here
// must be guarded by internalAuthMiddleware (HMAC). Only trusted services (e.g.
// API Gateway) should call these routes.

import express from 'express';
import { internalAuthMiddleware, captureRawBody } from '../middlewares/internalAuth.js';

const router = express.Router();

router.use(express.json({ verify: captureRawBody }));
router.use(internalAuthMiddleware);

export default router;
