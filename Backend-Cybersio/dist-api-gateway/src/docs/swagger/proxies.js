/**
 * @openapi
 * /api/v1/rbac/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: RBAC service proxy (GET)
 *     description: Forwards to RBAC_SERVICE_URL. Requires JWT.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *         description: Remaining path after /api/v1/rbac/
 *     responses:
 *       200:
 *         description: Proxied response
 *       502:
 *         description: Upstream unavailable
 *   post:
 *     tags: [Proxies]
 *     summary: RBAC service proxy (POST)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /tbsiem/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBSIEM service proxy
 *     description: Forwards to TBSIEM_SERVICE_URL. Requires JWT and valid license.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *   post:
 *     tags: [Proxies]
 *     summary: TBSIEM service proxy (POST)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /syslog/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: Syslog service proxy
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /tbsoar/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBSOAR service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /tbueba/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBUEBA service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /v1/tbiam/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBIAM service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /v1/tbpam/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBPAM service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /v1/tbnac/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBNAC service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /v1/tbpatch/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBPATCH service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /api/v1/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TBVA service proxy
 *     description: Forwards to TBVA_SERVICE_URL under /api/v1. SSO realm routes are handled locally before the proxy.
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /connect/api/v1/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: TB Connector service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 *
 * /mcp/{proxyPath}:
 *   get:
 *     tags: [Proxies]
 *     summary: Chatbot / MCP service proxy
 *     security: []
 *     parameters:
 *       - in: path
 *         name: proxyPath
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Proxied response
 */
