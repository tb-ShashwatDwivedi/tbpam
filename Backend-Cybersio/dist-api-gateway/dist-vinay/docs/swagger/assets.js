/**
 * @openapi
 * /api/assets/create:
 *   post:
 *     tags: [Assets]
 *     summary: Create a single asset
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Asset created
 *
 * /api/assets/bulkImport:
 *   post:
 *     tags: [Assets]
 *     summary: Bulk create assets
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Assets imported
 *
 * /api/assets/getAssets:
 *   get:
 *     tags: [Assets]
 *     summary: List assets
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Asset list
 *
 * /api/assets/dataForOtherServices:
 *   get:
 *     tags: [Assets]
 *     summary: Asset data export for downstream services
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Asset payload
 *
 * /api/assets/deleteAsset:
 *   delete:
 *     tags: [Assets]
 *     summary: Delete an asset
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Asset deleted
 *
 * /api/assets/importAssets:
 *   post:
 *     tags: [Assets]
 *     summary: Import assets from CSV file
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Import result
 *
 * /api/assets/updateAsset/{asset_id}:
 *   put:
 *     tags: [Assets]
 *     summary: Update asset by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: asset_id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Asset updated
 */
