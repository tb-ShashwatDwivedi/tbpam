import { hostAuthPipeline } from '../pipeline/hostAuthPipeline.js';

/**
 * HTTP JSON ingest handler for Windows (and future agents).
 * Mounted on Express with apiKeyAuth middleware.
 */
export const ingestHostAuthHttp = async (req, res) => {
    try {
        const sourceOs = (req.body?.source_os || req.headers['x-host-auth-os'] || 'windows').toLowerCase();
        const payload = req.body?.event ?? req.body;

        if (!payload || (typeof payload !== 'object' && typeof payload !== 'string')) {
            return res.status(400).json({
                success: false,
                message: 'Request body must contain event payload',
            });
        }

        const accepted = hostAuthPipeline.enqueue(payload, {
            sourceOs,
            collectorType: 'http_json',
            receivedAt: new Date(),
        });

        if (!accepted) {
            return res.status(503).json({
                success: false,
                message: 'Ingest queue saturated — retry later',
            });
        }

        return res.status(202).json({
            success: true,
            message: 'Authentication event accepted for processing',
        });
    } catch (error) {
        console.error('[HostAuth][HTTP] ingest error:', error.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to ingest authentication event',
        });
    }
};

export default ingestHostAuthHttp;
