const express = require('express');
const router = express.Router();
const { Transform } = require('stream');
const auditLogsService = require('../services/auditLog');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(express.json({ limit: '10mb' }));

router.post('/', asyncHandler(
    async (req, res) => {
        const allowedFields = [
            'username',
            'product_id',
            'service_name',
            'response_time_ms',
            'metadata',
            'summary'
        ];
        const unexpectedFields = Object.keys(req.body || {}).filter((key) => !allowedFields.includes(key));
        if (unexpectedFields.length > 0) {
            return res.status(400).json({
                error: `only these fields are allowed: ${allowedFields.join(', ')}`
            });
        }

        const {
            username,
            product_id,
            service_name,
            response_time_ms,
            metadata,
            summary
        } = req.body || {};

        const hasResponseTime = response_time_ms !== undefined && response_time_ms !== null && response_time_ms !== '';
        const parsedResponseTime = hasResponseTime ? Number(response_time_ms) : null;

        if (!service_name) {
            return res.status(400).json({
                error: 'service_name is required'
            });
        }

        if (hasResponseTime && (!Number.isFinite(parsedResponseTime) || !Number.isInteger(parsedResponseTime))) {
            return res.status(400).json({
                error: 'response_time_ms must be an integer when provided'
            });
        }

        const insertedLog = await auditLogsService.insertLog({
            userId: null,
            username: username || req.user?.username || null,
            productId: product_id || null,
            serviceName: service_name,
            method: req.method,
            endpoint: req.originalUrl,
            statusCode: 201,
            ipAddress: req.ip || null,
            userAgent: req.headers['user-agent'] || null,
            responseTimeMs: parsedResponseTime,
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
            summary: summary || auditLogsService.buildSummary(req.method, req.originalUrl, 201)
        });

        return res.status(201).json(insertedLog);
    })
);


module.exports = router;