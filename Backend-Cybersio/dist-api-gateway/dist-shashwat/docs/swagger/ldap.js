/**
 * @openapi
 * /api/v1/ldap/test-connection:
 *   post:
 *     tags: [LDAP]
 *     summary: Test LDAP connection
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               providerId: { type: string }
 *     responses:
 *       200:
 *         description: Connection successful
 *       400:
 *         description: Validation or connection error
 *
 * /api/v1/ldap/sync-users:
 *   post:
 *     tags: [LDAP]
 *     summary: Sync users from LDAP
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               providerId: { type: string }
 *     responses:
 *       200:
 *         description: Sync completed
 *
 * /api/v1/ldap/sync-groups:
 *   post:
 *     tags: [LDAP]
 *     summary: Sync groups from LDAP
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               providerId: { type: string }
 *     responses:
 *       200:
 *         description: Sync completed
 */
