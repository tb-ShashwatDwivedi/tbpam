// Internal, service-to-service routes for TBPAM.
//
// This router is mounted BEFORE `authenticate` in index.js and every endpoint
// is guarded by `internalAuthMiddleware` (HMAC). Only the API Gateway is
// expected to call these endpoints.

import express from 'express';
import { internalAuthMiddleware, captureRawBody } from '../middlewares/internalAuth.js';
import { ensureTenantRootGroup } from '../services/guacTenantOps.js';

const router = express.Router();

router.use(express.json({ verify: captureRawBody }));
router.use(internalAuthMiddleware);

/**
 * POST /internal/tenant/provision
 * Body: { tenantId: UUID, tenantCode: string, tenantName?: string }
 *
 * Idempotent: provisions (or re-confirms) the TBPAM-side tenancy artifacts:
 *   - tenant::<code>::root user group in Guacamole
 *   - tbpam_tenant_user_group_map row with is_tenant_root=true
 *
 * Used by the API Gateway right after it writes the tenants row. Safe to retry.
 */
router.post('/tenant/provision', async (req, res) => {
    const { tenantId, tenantCode } = req.body || {};
    if (!tenantId || typeof tenantId !== 'string') {
        return res.status(400).json({ message: 'tenantId is required' });
    }
    if (!tenantCode || typeof tenantCode !== 'string') {
        return res.status(400).json({ message: 'tenantCode is required' });
    }
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(tenantId)) {
        return res.status(400).json({ message: 'tenantId must be a UUID' });
    }

    try {
        const result = await ensureTenantRootGroup(tenantId, tenantCode);
        return res.status(200).json({
            tenantId,
            tenantCode,
            tenantRootGroup: {
                userGroupId: result.userGroupId,
                name: result.name,
            },
            alreadyProvisioned: !result.created,
        });
    } catch (err) {
        console.error('[internal/tenant/provision] failed:', err);
        return res.status(500).json({
            message: 'TBPAM provisioning failed',
            code: 'TBPAM_PROVISION_FAILED',
            error: err.message,
        });
    }
});

export default router;
