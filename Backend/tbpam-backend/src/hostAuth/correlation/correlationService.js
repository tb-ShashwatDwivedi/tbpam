import { hostAuthConfig } from '../config/hostAuthConfig.js';
import { hostAuthRepository } from '../repository/hostAuthRepository.js';

/**
 * Correlates normalized host auth events with Guacamole connection history.
 * Matching criteria: host + username + timestamp within configurable tolerance window.
 */
export const correlationService = {};

const isJumpHostIp = (ip) => {
    if (!ip || !hostAuthConfig.jumpHostIps.length) return false;
    return hostAuthConfig.jumpHostIps.includes(String(ip));
};

/**
 * @param {object} event - row from host_auth_events insert
 * @returns {Promise<object>}
 */
correlationService.correlateEvent = async (event) => {
    const windowSec = hostAuthConfig.correlationWindowSec;

    try {
        if (!event.username || !event.hostname) {
            await hostAuthRepository.updateCorrelation(event.id, {
                correlationStatus: 'inconclusive',
                correlationReason: 'missing_username_or_hostname_for_correlation',
            });
            return {
                status: 'inconclusive',
                reason: 'missing_username_or_hostname_for_correlation',
            };
        }

        const connection = await hostAuthRepository.resolveConnectionByHost(
            event.hostname,
            event.host_ip || event.hostIp
        );

        if (!connection) {
            await hostAuthRepository.updateCorrelation(event.id, {
                correlationStatus: 'ignored',
                correlationReason: 'unmanaged_host_not_in_guacamole',
            });
            return {
                status: 'ignored',
                reason: 'unmanaged_host_not_in_guacamole',
            };
        }

        const session = await hostAuthRepository.findMatchingSession({
            connectionId: connection.connection_id,
            hostname: event.hostname,
            hostIp: event.host_ip || event.hostIp,
            username: event.username,
            eventTime: event.event_time || event.eventTime,
            windowSec,
        });

        if (session) {
            await hostAuthRepository.updateCorrelation(event.id, {
                correlationStatus: 'verified',
                matchedHistoryId: session.history_id,
                connectionId: session.connection_id,
                correlationReason: `matched_guacamole_session:${session.history_id}`,
            });
            return {
                status: 'verified',
                session,
                connectionId: session.connection_id,
                reason: `matched_guacamole_session:${session.history_id}`,
            };
        }

        const jumpHost = isJumpHostIp(event.source_client_ip || event.sourceClientIp);
        const reason = jumpHost
            ? 'no_matching_guacamole_session_jump_host_source'
            : 'no_matching_guacamole_session_direct_access';

        await hostAuthRepository.updateCorrelation(event.id, {
            correlationStatus: 'bypass_suspected',
            connectionId: connection.connection_id,
            correlationReason: reason,
        });

        return {
            status: 'bypass_suspected',
            connectionId: connection.connection_id,
            reason,
            jumpHost,
        };
    } catch (error) {
        console.error('[HostAuth][Correlation] failed:', error.message);
        await hostAuthRepository.updateCorrelation(event.id, {
            correlationStatus: 'error',
            correlationReason: error.message,
        }).catch(() => {});
        return { status: 'error', reason: error.message };
    }
};

export default correlationService;
