import { sftpScanGateEnabled } from '../constants/featureFlags.js';

/**
 * Blocks Scan Gate product APIs when the feature is disabled.
 * Service-to-service audit endpoints used by legacy core extensions remain on apiKeyAuth routes.
 */
export const rejectIfSftpScanGateDisabled = (req, res, next) => {
    if (sftpScanGateEnabled()) {
        return next();
    }
    return res.status(404).json({
        status: 404,
        success: false,
        code: 'SFTP_SCAN_GATE_DISABLED',
        message: 'SFTP Scan Gate is disabled',
    });
};