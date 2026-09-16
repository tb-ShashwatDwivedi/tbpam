/**
 * @openapi
 * /ai-soc/health:
 *   get:
 *     tags: [Health]
 *     summary: Health check
 *     description: Returns service health status.
 *     responses:
 *       200:
 *         description: Service is healthy
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/HealthResponse'
 */

/**
 * @openapi
 * /ai-soc/AverageRarityScore:
 *   get:
 *     tags: [Rarity]
 *     summary: Average rarity score
 *     description: Aggregates the average `rarity_score` across the rarity index for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RareEventsCount:
 *   get:
 *     tags: [Rarity]
 *     summary: Rare events count
 *     description: Counts documents in the rarity index for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/ExtremelyRareEvents:
 *   get:
 *     tags: [Rarity]
 *     summary: Extremely rare events
 *     description: Returns events with `rarity_score >= 95` for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RareUsers:
 *   get:
 *     tags: [Rarity]
 *     summary: Rare users
 *     description: Users ranked by rarity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RareProcesses:
 *   get:
 *     tags: [Rarity]
 *     summary: Rare processes
 *     description: Processes ranked by rarity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RareHosts:
 *   get:
 *     tags: [Rarity]
 *     summary: Rare hosts
 *     description: Hosts ranked by rarity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RareIPs:
 *   get:
 *     tags: [Rarity]
 *     summary: Rare IPs
 *     description: IPs ranked by rarity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/HostBaselines:
 *   get:
 *     tags: [Baselines]
 *     summary: Host baselines
 *     description: Host baseline analytics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/IPBaselines:
 *   get:
 *     tags: [Baselines]
 *     summary: IP baselines
 *     description: IP baseline analytics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/ProcessBaselines:
 *   get:
 *     tags: [Baselines]
 *     summary: Process baselines
 *     description: Process baseline analytics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TotalAnomaliesDetected:
 *   get:
 *     tags: [Anomalies]
 *     summary: Total anomalies detected
 *     description: Total anomaly count for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/AverageAnomalyScore:
 *   get:
 *     tags: [Anomalies]
 *     summary: Average anomaly score
 *     description: Average anomaly score for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/HighConfidenceAnomalies:
 *   get:
 *     tags: [Anomalies]
 *     summary: High confidence anomalies
 *     description: High-confidence anomaly records for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopAnomalousUsers:
 *   get:
 *     tags: [Anomalies]
 *     summary: Top anomalous users
 *     description: Users with the highest anomaly activity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopAnomalousHosts:
 *   get:
 *     tags: [Anomalies]
 *     summary: Top anomalous hosts
 *     description: Hosts with the highest anomaly activity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopAnomalousProcesses:
 *   get:
 *     tags: [Anomalies]
 *     summary: Top anomalous processes
 *     description: Processes with the highest anomaly activity for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/RiskDistribution:
 *   get:
 *     tags: [Risk]
 *     summary: Risk distribution
 *     description: Distribution of risk levels for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopRiskUsers:
 *   get:
 *     tags: [Risk]
 *     summary: Top risk users
 *     description: Users with the highest risk scores for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopRiskHosts:
 *   get:
 *     tags: [Risk]
 *     summary: Top risk hosts
 *     description: Hosts with the highest risk scores for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopRiskProcesses:
 *   get:
 *     tags: [Risk]
 *     summary: Top risk processes
 *     description: Processes with the highest risk scores for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/TopRiskEntities:
 *   get:
 *     tags: [Risk]
 *     summary: Top risk entities
 *     description: Entities with the highest risk scores for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/DetectorPerformance:
 *   get:
 *     tags: [Detectors]
 *     summary: Detector performance
 *     description: Detector performance metrics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/DetectorCoverage:
 *   get:
 *     tags: [Detectors]
 *     summary: Detector coverage
 *     description: Detector coverage metrics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/AICconfidenceScore:
 *   get:
 *     tags: [Detectors]
 *     summary: AI confidence score
 *     description: Aggregate AI confidence score for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/DetectionEfficiency:
 *   get:
 *     tags: [Detectors]
 *     summary: Detection efficiency
 *     description: Detection efficiency metrics for the given date range.
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/Success'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */

/**
 * @openapi
 * /ai-soc/LoginAttempts:
 *   get:
 *     tags: [Auth Analytics]
 *     summary: Login attempts
 *     description: After-hours / login attempt analytics for the given date range (paginated).
 *     parameters:
 *       - $ref: '#/components/parameters/DateFrom'
 *       - $ref: '#/components/parameters/DateTo'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         $ref: '#/components/responses/PaginatedSuccess'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
