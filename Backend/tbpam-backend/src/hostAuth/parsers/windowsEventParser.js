/**
 * Windows Security Event (4624) parser — plugs into the same pipeline via HTTP JSON ingest.
 * Expects normalized JSON from NXLog / WEF collector / agent.
 */

const pick = (obj, ...keys) => {
    for (const key of keys) {
        if (obj?.[key] != null && obj[key] !== '') return obj[key];
    }
    return null;
};

const mapLogonType = (value) => {
    const n = Number(value);
    if (n === 10) return 'rdp';
    if (n === 3) return 'network';
    if (n === 2) return 'interactive';
    return String(value ?? 'unknown');
};

/**
 * @param {object} payload - JSON body from Windows log forwarder
 * @param {Date} [receivedAt]
 * @returns {{ ok: boolean, data?: object, error?: string }}
 */
export const parseWindowsAuthEvent = (payload, receivedAt = new Date()) => {
    if (!payload || typeof payload !== 'object') {
        return { ok: false, error: 'invalid_json_payload' };
    }

    const eventId = Number(pick(payload, 'event_id', 'EventID', 'eventId'));
    if (eventId && eventId !== 4624) {
        return { ok: false, error: 'unsupported_event_id' };
    }

    const eventData = payload.EventData || payload.event_data || payload.eventData || payload;
    const username = pick(eventData, 'TargetUserName', 'target_user_name', 'username');
    const domain = pick(eventData, 'TargetDomainName', 'target_domain_name', 'domain');
    const sourceIp = pick(eventData, 'IpAddress', 'ip_address', 'source_ip', 'SourceNetworkAddress');
    const logonType = pick(eventData, 'LogonType', 'logon_type');
    const workstation = pick(eventData, 'WorkstationName', 'workstation_name');
    const hostname = pick(payload, 'hostname', 'computer', 'Computer', 'host') || workstation;
    const tsRaw = pick(payload, 'event_time', 'TimeCreated', '@timestamp', 'timestamp');
    const eventTime = tsRaw ? new Date(tsRaw) : receivedAt;
    if (Number.isNaN(eventTime.getTime())) {
        return { ok: false, error: 'invalid_event_time' };
    }

    const fullUsername = domain && username && !String(username).includes('\\')
        ? `${domain}\\${username}`
        : username;

    return {
        ok: true,
        data: {
            sourceOs: 'windows',
            eventTime,
            hostname,
            hostIp: null,
            username: fullUsername,
            sourceClientIp: sourceIp && sourceIp !== '-' ? sourceIp : null,
            processName: 'Security',
            pid: null,
            authResult: 'accepted',
            authMethod: mapLogonType(logonType),
            message: pick(payload, 'message', 'Message') || `Windows logon event 4624 for ${fullUsername || 'unknown'}`,
            normalized: {
                eventId: eventId || 4624,
                logonType,
                workstation,
                authenticationPackage: pick(eventData, 'AuthenticationPackageName', 'authentication_package'),
                raw: payload,
            },
        },
    };
};

export default parseWindowsAuthEvent;
