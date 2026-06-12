/**
 * Normalize client IP for storage and lookups.
 * Strips IPv4-mapped IPv6 prefix so ::ffff:192.168.1.1 becomes 192.168.1.1.
 */
export const normalizeClientIp = (ip) => {
    if (ip == null || ip === '') return ip;

    const value = String(ip).trim();
    if (!value || value === 'unknown') return value;

    if (value.includes(',')) {
        return value
            .split(',')
            .map((part) => normalizeClientIp(part))
            .join(', ');
    }

    if (value.toLowerCase().startsWith('::ffff:')) {
        return value.slice(7);
    }

    return value;
};
