/**
 * @openapi
 * /cybersio/version:
 *   get:
 *     tags: [Gateway]
 *     summary: Cybersio platform version
 *     security: []
 *     responses:
 *       200:
 *         description: Version string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { type: string, example: '1.0.0' }
 *                 success: { type: boolean }
 *                 message: { type: string }
 *
 * /:
 *   get:
 *     tags: [Gateway]
 *     summary: Gateway root metadata
 *     security: []
 *     responses:
 *       200:
 *         description: Gateway info
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 service: { type: string }
 *                 version: { type: string }
 *                 status: { type: string }
 *                 documentation: { type: string, example: /api/docs/ui }
 *                 health: { type: string, example: /health }
 *
 * /health:
 *   get:
 *     tags: [Gateway]
 *     summary: Detailed gateway health (routes)
 *     description: Returns uptime, memory usage, and downstream service health from the routes module.
 *     security: []
 *     responses:
 *       200:
 *         description: All critical services healthy
 *       503:
 *         description: One or more critical services degraded
 *
 * /cache/clear:
 *   post:
 *     tags: [Gateway]
 *     summary: Clear service health cache
 *     security: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               service:
 *                 type: string
 *                 description: Optional service name; omit to clear all caches
 *     responses:
 *       200:
 *         description: Cache cleared
 *
 * /circuit-breakers:
 *   get:
 *     tags: [Gateway]
 *     summary: Circuit breaker status
 *     security: []
 *     responses:
 *       200:
 *         description: Circuit breaker snapshot
 *
 * /getLicenseInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBSIEM license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *       402:
 *         description: No active license
 *
 * /getLicenseSyslogInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active Syslog license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicenseUebaInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBUEBA license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicenseSoarInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBSOAR license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicenseVaInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBVA license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicenseIamInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBIAM license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicenseNacInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBNAC license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicensePatchInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBPATCH license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /getLicensePamInfo:
 *   get:
 *     tags: [Gateway]
 *     summary: Active TBPAM license info
 *     security: []
 *     responses:
 *       200:
 *         description: License details
 *
 * /api/v1/sso/tbiam/realms:
 *   get:
 *     tags: [Authentication]
 *     summary: List Keycloak realms for SSO selection
 *     security: []
 *     responses:
 *       200:
 *         description: Realm list
 *
 * /api/v1/sso/tbiam/logout-url:
 *   get:
 *     tags: [Authentication]
 *     summary: Build Keycloak logout redirect URL
 *     security: []
 *     parameters:
 *       - in: query
 *         name: realm
 *         schema: { type: string }
 *       - in: query
 *         name: post_logout_redirect_uri
 *         schema: { type: string }
 *       - in: query
 *         name: id_token_hint
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Logout URL payload
 */
