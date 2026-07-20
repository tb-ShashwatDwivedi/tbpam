import { hostAuthConfig } from '../config/hostAuthConfig.js';
import { hostAuthRepository } from '../repository/hostAuthRepository.js';
import { notificationService } from '../../services/notificationService.js';

/**
 * Creates bypass incident records and dispatches notifications.
 */
export const bypassAlertService = {};

const buildIncidentFingerprint = (event) => {
    const minute = new Date(event.event_time || event.eventTime).toISOString().slice(0, 16);
    return [
        'pam_bypass',
        event.source_os || event.sourceOs,
        event.hostname || 'unknown',
        event.username || 'unknown',
        event.source_client_ip || event.sourceClientIp || 'unknown',
        minute,
    ].join(':');
};

bypassAlertService.handleBypassSuspected = async (event, correlationResult) => {
    const fingerprint = buildIncidentFingerprint(event);
    const severity = hostAuthConfig.bypassSeverity;
    const sourceOs = event.source_os || event.sourceOs;
    const hostname = event.hostname;
    const username = event.username;
    const sourceClientIp = event.source_client_ip || event.sourceClientIp;
    const connectionId = correlationResult.connectionId ?? event.connection_id ?? null;
    const reason = correlationResult.reason || 'no_matching_guacamole_session';

    const alertMetadata = {
        eventId: event.id,
        sourceOs,
        hostname,
        username,
        sourceClientIp,
        connectionId,
        authResult: event.auth_result || event.authResult,
        authMethod: event.auth_method || event.authMethod,
        processName: event.process_name || event.processName,
        message: event.message,
        correlationWindowSec: hostAuthConfig.correlationWindowSec,
        detectedAt: new Date().toISOString(),
    };

    const notificationContext = {
        detail: reason,
        username,
        hostname,
        source_ip: sourceClientIp,
        asset_ip: hostname,
        connection_id: connectionId,
        operating_system: sourceOs,
        severity,
        status: 'bypass_suspected',
        auth_result: event.auth_result || event.authResult,
        reason,
    };

    let notificationEventId = null;
    try {
        const notificationResult = await notificationService.triggerNotification(
            hostAuthConfig.notificationEventType,
            notificationContext
        );
        notificationEventId = notificationResult?.eventId ?? null;
    } catch (error) {
        console.error('[HostAuth][Alert] notification failed:', error.message);
    }

    const incident = await hostAuthRepository.insertBypassIncident({
        hostAuthEventId: event.id,
        severity,
        sourceOs,
        hostname,
        username,
        sourceClientIp,
        connectionId,
        matchedHistoryId: null,
        reason,
        alertMetadata,
        fingerprint,
        notificationEventId,
    });

    if (incident) {
        console.warn('[HostAuth][Alert] access bypass incident created', {
            id: incident.id,
            hostname,
            username,
            sourceClientIp,
            reason,
        });
    }

    return incident;
};

export default bypassAlertService;
