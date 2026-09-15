/**
 * @openapi
 * /api/v1/license/products:
 *   get:
 *     tags: [License]
 *     summary: List license products
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Product catalog
 *
 * /api/v1/license/platform-license:
 *   get:
 *     tags: [License]
 *     summary: Get platform license
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Platform license
 *   post:
 *     tags: [License]
 *     summary: Create or update platform license
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [license_key, end_date, max_users, max_admins, max_assets]
 *             properties:
 *               license_key: { type: string, pattern: '^(?=.*[A-Z])(?=.*\\d)[A-Z0-9]{16}$' }
 *               end_date: { type: string, format: date-time }
 *               max_users: { type: integer, minimum: 0 }
 *               max_admins: { type: integer, minimum: 0 }
 *               max_assets: { type: integer, minimum: 0 }
 *               status: { type: string, enum: [issued, active, validated, expired, revoked] }
 *     responses:
 *       201:
 *         description: Platform license saved
 *
 * /api/v1/license/utilization:
 *   get:
 *     tags: [License]
 *     summary: License utilization for all active products
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Utilization snapshot
 *
 * /api/v1/license/utilization/{productId}:
 *   get:
 *     tags: [License]
 *     summary: License utilization for one product
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: Product utilization
 *
 * /api/v1/license/my/licenses:
 *   get:
 *     tags: [License]
 *     summary: Licenses visible to current user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: License list
 *
 * /api/v1/license/audit:
 *   get:
 *     tags: [License]
 *     summary: License audit log
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema: { type: integer }
 *       - in: query
 *         name: offset
 *         schema: { type: integer }
 *       - in: query
 *         name: license_id
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Audit entries
 *
 * /api/v1/license:
 *   get:
 *     tags: [License]
 *     summary: List all licenses
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All licenses
 *
 * /api/v1/license/{licenseId}:
 *   get:
 *     tags: [License]
 *     summary: Get license by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: License details
 *
 * /api/v1/license/product-licenses:
 *   post:
 *     tags: [License]
 *     summary: Create product license
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [product_id, license_key, start_date, end_date]
 *             properties:
 *               product_id: { type: integer, minimum: 1 }
 *               license_key: { type: string }
 *               start_date: { type: string, format: date-time }
 *               end_date: { type: string, format: date-time }
 *               eps_value: { type: integer }
 *               storage_value: { type: string }
 *     responses:
 *       201:
 *         description: Product license created
 *
 * /api/v1/license/{licenseId}/activate:
 *   patch:
 *     tags: [License]
 *     summary: Activate license
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: License activated
 *
 * /api/v1/license/{licenseId}/deactivate:
 *   patch:
 *     tags: [License]
 *     summary: Deactivate license
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: License deactivated
 *
 * /api/v1/license/{licenseId}/renew:
 *   patch:
 *     tags: [License]
 *     summary: Renew or update license fields
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               end_date: { type: string, format: date-time }
 *               start_date: { type: string, format: date-time }
 *               eps_value: { type: integer }
 *     responses:
 *       200:
 *         description: License renewed
 *
 * /api/v1/license/{licenseId}/revoke:
 *   patch:
 *     tags: [License]
 *     summary: Revoke license
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason: { type: string }
 *     responses:
 *       200:
 *         description: License revoked
 *
 * /api/v1/license/{licenseId}/expire:
 *   patch:
 *     tags: [License]
 *     summary: Mark license as expired
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: licenseId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: License expired
 *
 * /api/v1/license/validate:
 *   post:
 *     tags: [License]
 *     summary: Validate a license key for a product
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [license_key, product_id]
 *             properties:
 *               license_key: { type: string }
 *               product_id: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: Validation result
 */
