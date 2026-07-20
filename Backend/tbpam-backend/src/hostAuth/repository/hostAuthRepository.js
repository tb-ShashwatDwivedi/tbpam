import { query } from '../../config/db.js';
import { script } from '../../constants/Scripts.js';

export const hostAuthRepository = {};

hostAuthRepository.insertRawLog = async ({
    sourceOs,
    collectorType,
    rawMessage,
    rawPayload = {},
    parseStatus = 'pending',
    parseError = null,
    ingestFingerprint,
}) => {
    const res = await query(
        script.HOST_AUTH_INSERT_RAW,
        [
            sourceOs,
            collectorType,
            rawMessage,
            JSON.stringify(rawPayload),
            parseStatus,
            parseError,
            ingestFingerprint,
        ],
        { isWrite: true }
    );
    return res.rows[0] || null;
};

hostAuthRepository.updateRawLogStatus = async (id, parseStatus, parseError = null) => {
    const res = await query(
        script.HOST_AUTH_UPDATE_RAW_STATUS,
        [id, parseStatus, parseError],
        { isWrite: true }
    );
    return res.rows[0] || null;
};

hostAuthRepository.insertEvent = async (event) => {
    const res = await query(
        script.HOST_AUTH_INSERT_EVENT,
        [
            event.rawLogId ?? null,
            event.sourceOs,
            event.eventTime,
            event.hostname,
            event.hostIp,
            event.username,
            event.sourceClientIp,
            event.processName,
            event.pid,
            event.authResult,
            event.authMethod,
            event.message,
            JSON.stringify(event.normalized || {}),
            event.connectionId ?? null,
            event.ingestFingerprint,
        ],
        { isWrite: true }
    );
    return res.rows[0] || null;
};

hostAuthRepository.updateCorrelation = async (eventId, {
    correlationStatus,
    matchedHistoryId = null,
    connectionId = null,
    correlationReason,
}) => {
    const res = await query(
        script.HOST_AUTH_UPDATE_CORRELATION,
        [eventId, correlationStatus, matchedHistoryId, connectionId, correlationReason],
        { isWrite: true }
    );
    return res.rows[0] || null;
};

hostAuthRepository.resolveConnectionByHost = async (hostname, hostIp = null) => {
    const res = await query(
        script.HOST_AUTH_RESOLVE_CONNECTION_BY_HOST,
        [hostname || '', hostIp || hostname || '']
    );
    return res.rows[0] || null;
};

hostAuthRepository.findMatchingSession = async ({
    connectionId,
    hostname,
    hostIp,
    username,
    eventTime,
    windowSec,
}) => {
    const res = await query(
        script.HOST_AUTH_CORRELATE_SESSION,
        [
            connectionId ?? null,
            hostname || '',
            hostIp || hostname || '',
            username || '',
            eventTime,
            String(windowSec),
        ]
    );
    return res.rows[0] || null;
};

hostAuthRepository.insertBypassIncident = async (incident) => {
    const res = await query(
        script.HOST_AUTH_INSERT_BYPASS_INCIDENT,
        [
            incident.hostAuthEventId,
            incident.severity,
            incident.sourceOs,
            incident.hostname,
            incident.username,
            incident.sourceClientIp,
            incident.connectionId ?? null,
            incident.matchedHistoryId ?? null,
            incident.reason,
            JSON.stringify(incident.alertMetadata || {}),
            incident.fingerprint,
            incident.notificationEventId ?? null,
        ],
        { isWrite: true }
    );
    return res.rows[0] || null;
};

hostAuthRepository.purgeOldRawLogs = async (retentionDays) => {
    await query(script.HOST_AUTH_PURGE_OLD_RAW, [String(retentionDays)], { isWrite: true });
};

hostAuthRepository.purgeOldEvents = async (retentionDays) => {
    await query(script.HOST_AUTH_PURGE_OLD_EVENTS, [String(retentionDays)], { isWrite: true });
};

export default hostAuthRepository;
