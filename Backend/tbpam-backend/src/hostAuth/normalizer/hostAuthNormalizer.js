import crypto from 'crypto';
import { hostAuthConfig } from '../config/hostAuthConfig.js';

const normalizeHostname = (value) => {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (!trimmed || trimmed === '-') return null;
    return trimmed.toLowerCase();
};

const normalizeUsername = (value) => {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (!trimmed || trimmed === '-') return null;
    return trimmed;
};

const normalizeIp = (value) => {
    if (!value) return null;
    const trimmed = String(value).trim();
    if (!trimmed || trimmed === '-' || trimmed === '::1' || trimmed === '127.0.0.1') return null;
    return trimmed;
};

/**
 * Applies cross-platform normalization and filtering rules.
 * @param {object} parsed - output from OS-specific parser
 * @returns {{ ok: boolean, data?: object, skip?: boolean, reason?: string }}
 */
export const normalizeHostAuthEvent = (parsed) => {
    if (!parsed?.ok || !parsed.data) {
        return { ok: false, reason: parsed?.error || 'parse_failed' };
    }

    const d = parsed.data;
    const hostname = normalizeHostname(d.hostname);
    const username = normalizeUsername(d.username);
    const sourceClientIp = normalizeIp(d.sourceClientIp);
    const processName = d.processName ? String(d.processName).toLowerCase() : null;

    if (username && hostAuthConfig.ignoreUsers.includes(username.toLowerCase())) {
        return { ok: true, skip: true, reason: 'ignored_user' };
    }
    if (processName && hostAuthConfig.ignoreProcesses.includes(processName)) {
        return { ok: true, skip: true, reason: 'ignored_process' };
    }
    // One login, one entry. sshd emits "Accepted ... for <user> from <ip>" and then the PAM echo
    // "pam_unix(sshd:session): session opened for user <user>(uid=0)" for the SAME login; keeping
    // both is what showed a duplicate per login. The Accepted line is the authoritative one — it
    // carries the source IP, the PAM echo never does.
    const acceptedResults = hostAuthConfig.includeSessionEchoes
        ? ['accepted', 'session_opened']
        : ['accepted'];
    if (hostAuthConfig.correlateOnlyAccepted && !acceptedResults.includes(d.authResult)) {
        return { ok: true, skip: true, reason: 'non_success_auth_event' };
    }
    if (!hostname && !username) {
        return { ok: false, reason: 'missing_hostname_and_username' };
    }

    const eventTime = d.eventTime instanceof Date ? d.eventTime : new Date(d.eventTime);
    if (Number.isNaN(eventTime.getTime())) {
        return { ok: false, reason: 'invalid_event_time' };
    }

    const fingerprintBase = [
        d.sourceOs,
        eventTime.toISOString().slice(0, 19),
        hostname || '',
        username || '',
        sourceClientIp || '',
        d.authResult || '',
        d.message?.slice(0, 200) || '',
    ].join('|');

    const ingestFingerprint = crypto
        .createHash('sha256')
        .update(fingerprintBase)
        .digest('hex');

    return {
        ok: true,
        data: {
            sourceOs: d.sourceOs,
            eventTime,
            hostname,
            hostIp: normalizeIp(d.hostIp),
            username,
            sourceClientIp,
            processName: d.processName || null,
            pid: d.pid ?? null,
            authResult: d.authResult || 'other',
            authMethod: d.authMethod || null,
            message: d.message || '',
            normalized: {
                ...(d.normalized || {}),
                normalizedAt: new Date().toISOString(),
            },
            ingestFingerprint,
        },
    };
};

export const buildRawFingerprint = (sourceOs, collectorType, rawMessage) => crypto
    .createHash('sha256')
    .update(`${sourceOs}|${collectorType}|${rawMessage}`)
    .digest('hex');

export default normalizeHostAuthEvent;
