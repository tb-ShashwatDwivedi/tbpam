/**
 * @openapi
 * /third-party:
 *   get:
 *     tags: [Third Party]
 *     summary: List third-party URLs
 *     security: []
 *     responses:
 *       200:
 *         description: URL registry
 *   post:
 *     tags: [Third Party]
 *     summary: Create third-party URL entry
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, url]
 *             properties:
 *               name: { type: string }
 *               url: { type: string, format: uri }
 *     responses:
 *       201:
 *         description: Entry created
 *
 * /third-party/{id}:
 *   get:
 *     tags: [Third Party]
 *     summary: Get third-party URL by ID
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Entry found
 *       404:
 *         description: Not found
 *   put:
 *     tags: [Third Party]
 *     summary: Update third-party URL
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, url]
 *             properties:
 *               name: { type: string }
 *               url: { type: string, format: uri }
 *     responses:
 *       200:
 *         description: Entry updated
 *   delete:
 *     tags: [Third Party]
 *     summary: Delete third-party URL
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Entry deleted
 */
