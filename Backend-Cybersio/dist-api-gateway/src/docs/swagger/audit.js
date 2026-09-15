/**
 * @openapi
 * /api/auditlogs:
 *   get:
 *     tags: [Audit Logs]
 *     summary: Paginated audit logs
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 0 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Paginated log entries
 *
 * /api/auditlogs/download:
 *   get:
 *     tags: [Audit Logs]
 *     summary: Download audit logs as CSV
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: CSV file stream
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *
 * /api/auditlog:
 *   post:
 *     tags: [Audit Logs]
 *     summary: Ingest an audit log entry
 *     security: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Log recorded
 */
