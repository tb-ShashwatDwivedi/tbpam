import { hostAuthConfig } from './config/hostAuthConfig.js';
import { startHostAuthPipeline } from './pipeline/hostAuthPipeline.js';
import { startUdpListener } from './collectors/udpListener.js';
import { hostAuthRepository } from './repository/hostAuthRepository.js';

let retentionTimer = null;

const runRetention = async () => {
    try {
        if (hostAuthConfig.rawRetentionDays > 0) {
            await hostAuthRepository.purgeOldRawLogs(hostAuthConfig.rawRetentionDays);
        }
        if (hostAuthConfig.eventRetentionDays > 0) {
            await hostAuthRepository.purgeOldEvents(hostAuthConfig.eventRetentionDays);
        }
        console.log('[HostAuth] retention job completed');
    } catch (error) {
        console.error('[HostAuth] retention job failed:', error.message);
    }
};

/**
 * Starts the host authentication ingestion subsystem (pipeline + UDP listener + retention).
 */
export const startHostAuthIngestion = () => {
    if (!hostAuthConfig.enabled) {
        console.log('[HostAuth] ingestion disabled (HOST_AUTH_INGEST_ENABLED=false)');
        return { enabled: false };
    }

    startHostAuthPipeline();
    startUdpListener();

    if (!retentionTimer && hostAuthConfig.retentionPollMs > 0) {
        retentionTimer = setInterval(runRetention, hostAuthConfig.retentionPollMs);
        if (typeof retentionTimer.unref === 'function') retentionTimer.unref();
    }

    console.log('[HostAuth] ingestion subsystem started', {
        protocol: hostAuthConfig.listenProtocol,
        port: hostAuthConfig.listenPort,
        correlationWindowSec: hostAuthConfig.correlationWindowSec,
    });

    return { enabled: true };
};

export { hostAuthPipeline } from './pipeline/hostAuthPipeline.js';
export { hostAuthConfig } from './config/hostAuthConfig.js';
export { ingestHostAuthHttp } from './collectors/httpIngestHandler.js';

export default startHostAuthIngestion;
