import ldap from 'ldapjs';
import { query } from '../config/db.js';
import { createSSHConnection, executeSSHCommand } from '../helpers/helpers.js';
import { wrapTbpamCoreCommand } from '../vault/hsmHostCommands.js';

const LDAP_ATTRS = [
    'mail',
    'userPrincipalName',
    'displayName',
    'cn',
    'givenName',
    'sn',
    'name',
    'company',
    'o',
    'department',
    'physicalDeliveryOfficeName',
    'division',
    'title',
    'distinguishedName',
];

let cachedAdConfig = null;
let cachedAt = 0;
let cachedProfileMap = null;
let cachedProfileMapAt = 0;
const CACHE_MS = 60_000;

const GUACAMOLE_LDAP_PROPERTY_TO_CONFIG = {
    'ldap-hostname': 'ldapHostname',
    'ldap-port': 'ldapPort',
    'ldap-encryption-method': 'ldapEncryptionMethod',
    'ldap-search-bind-dn': 'ldapSearchBindDn',
    'ldap-search-bind-password': 'ldapSearchBindPassword',
    'ldap-user-base-dn': 'ldapUserBaseDn',
    'ldap-username-attribute': 'ldapUsernameAttribute',
    'ldap-user-search-scope': 'ldapUserSearchScope',
    'ldap-user-search-filter': 'ldapUserSearchFilter',
};

const ldapClientScope = (adConfig) =>
    adConfig?.ldapUserSearchScope === 'one' ? 'one' : 'sub';

const parseGuacamolePropertyFile = (content) => {
    const map = {};
    for (const line of String(content || '').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const match = trimmed.match(/^([^#=\s:]+)\s*[:=]\s*(.*)$/);
        if (!match) continue;
        map[match[1].trim()] = match[2].trim();
    }
    return map;
};

const adConfigFromGuacamoleProperties = (propertyMap) => {
    const adConfig = {};
    for (const [propertyKey, configKey] of Object.entries(GUACAMOLE_LDAP_PROPERTY_TO_CONFIG)) {
        if (propertyMap[propertyKey]) {
            adConfig[configKey] = propertyMap[propertyKey];
        }
    }
    if (!adConfig.ldapHostname || !adConfig.ldapUserBaseDn || !adConfig.ldapSearchBindDn) {
        return null;
    }
    if (!adConfig.ldapSearchBindPassword) return null;
    return adConfig;
};

const loadLdapConfigFromCoreProperties = async () => {
    const host = process.env.TBPAM_CORE_HOST;
    const username = process.env.TBPAM_CORE_USERNAME;
    const password = process.env.TBPAM_CORE_PASSWORD;
    const propertiesPath =
        process.env.TBPAM_CORE_PROPERTIES_PATH || '/etc/guacamole/guacamole.properties';

    if (!host || !username || !password) return null;

    let conn;
    try {
        conn = await createSSHConnection({
            host,
            port: parseInt(process.env.TBPAM_CORE_SSH_PORT || '22', 10),
            username,
            password,
        });
        const read = await executeSSHCommand(
            conn,
            wrapTbpamCoreCommand(`cat ${propertiesPath} 2>/dev/null || echo ""`),
        );
        conn.end();
        if (read.code !== 0) return null;
        const propertyMap = parseGuacamolePropertyFile(read.stdout);
        return adConfigFromGuacamoleProperties(propertyMap);
    } catch (error) {
        if (conn) conn.end();
        console.warn('[AdLdapProfile] Failed to read guacamole.properties:', error?.message);
        return null;
    }
};

const firstNonBlank = (...values) => {
    for (const value of values) {
        if (value == null) continue;
        const trimmed = String(value).trim();
        if (trimmed) return trimmed;
    }
    return '';
};

const looksLikeEmail = (value) => {
    const text = String(value || '');
    const at = text.indexOf('@');
    return at > 0 && at < text.length - 1;
};

const organizationFromDn = (dn) => {
    if (!dn) return '';
    const parts = String(dn).split(',').map((part) => part.trim());
    const organizations = [];
    for (const part of parts) {
        const match = part.match(/^OU=(.+)$/i);
        if (match) organizations.push(match[1]);
    }
    return organizations.length ? organizations[organizations.length - 1] : '';
};

export const humanizeUsername = (username) => {
    const raw = String(username || '').trim();
    if (!raw) return '';
    if (!/[._-]/.test(raw)) return raw;
    return raw
        .split(/[._-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(' ');
};

const attributeValues = (attr) => {
    if (!attr) return [];
    const raw = attr.values ?? attr.vals ?? [];
    return Array.isArray(raw) ? raw : [raw];
};

export const mapLdapEntryToGuacAttributes = (entry, username) => {
    const get = (name) => {
        const attr = entry?.attributes?.find((a) => a.type === name);
        const vals = attributeValues(attr);
        if (!vals.length) return '';
        const val = vals[0];
        return Buffer.isBuffer(val) ? val.toString('utf8') : String(val);
    };

    const mail = get('mail');
    const upn = get('userPrincipalName');
    const email = firstNonBlank(mail, looksLikeEmail(upn) ? upn : '');

    const givenName = get('givenName');
    const sn = get('sn');
    const combinedName = givenName && sn ? `${givenName} ${sn}`.trim() : '';
    let fullName = firstNonBlank(
        get('displayName'),
        get('name'),
        get('cn'),
        combinedName,
        humanizeUsername(username),
        username,
    );

    const organization = firstNonBlank(
        get('company'),
        get('o'),
        get('department'),
        get('division'),
        get('physicalDeliveryOfficeName'),
        organizationFromDn(get('distinguishedName') || entry?.objectName),
    );

    const role = get('title');

    const attributes = {};
    if (fullName) attributes['guac-full-name'] = fullName;
    if (email) attributes['guac-email-address'] = email;
    if (organization) attributes['guac-organization'] = organization;
    if (role) attributes['guac-organizational-role'] = role;

    return attributes;
};

const loadLatestAdConfig = async () => {
    const now = Date.now();
    if (cachedAdConfig && now - cachedAt < CACHE_MS) {
        return cachedAdConfig;
    }

    const result = await query(
        'SELECT ad_config FROM ad_configuration ORDER BY created_at DESC LIMIT 1',
        [],
        { isWrite: false },
    ).catch(() => null);

    let adConfig = result?.rows?.[0]?.ad_config || null;
    if (!adConfig?.ldapHostname || !adConfig?.ldapUserBaseDn) {
        adConfig = await loadLdapConfigFromCoreProperties();
    }
    if (!adConfig?.ldapHostname || !adConfig?.ldapUserBaseDn) {
        cachedAdConfig = null;
        cachedAt = now;
        return null;
    }

    cachedAdConfig = adConfig;
    cachedAt = now;
    return adConfig;
};

const ldapSearch = (adConfig, username) =>
    new Promise((resolve, reject) => {
        const scheme = adConfig.ldapEncryptionMethod === 'ssl' ? 'ldaps' : 'ldap';
        const client = ldap.createClient({
            url: `${scheme}://${adConfig.ldapHostname}:${adConfig.ldapPort || 389}`,
            timeout: 15_000,
            connectTimeout: 10_000,
        });

        const usernameAttr = adConfig.ldapUsernameAttribute || 'sAMAccountName';
        const escapedUsername = String(username)
            .replace(/\\/g, '\\5c')
            .replace(/\*/g, '\\2a')
            .replace(/\(/g, '\\28')
            .replace(/\)/g, '\\29')
            .replace(/\0/g, '\\00');
        const filter = `(&${adConfig.ldapUserSearchFilter || '(objectClass=user)'}(${usernameAttr}=${escapedUsername}))`;

        const finish = (err, result) => {
            client.unbind(() => {});
            if (err) reject(err);
            else resolve(result);
        };

        client.on('error', (err) => finish(err));

        client.bind(adConfig.ldapSearchBindDn, adConfig.ldapSearchBindPassword, (bindErr) => {
            if (bindErr) {
                finish(bindErr);
                return;
            }

            const opts = {
                scope: ldapClientScope(adConfig),
                filter,
                attributes: LDAP_ATTRS,
            };

            client.search(adConfig.ldapUserBaseDn, opts, (searchErr, res) => {
                if (searchErr) {
                    finish(searchErr);
                    return;
                }

                let entry = null;
                res.on('searchEntry', (e) => {
                    entry = e;
                });
                res.on('error', (err) => finish(err));
                res.on('end', () => finish(null, entry));
            });
        });
    });

/**
 * Read LDAP/AD profile fields for a Guacamole username (sAMAccountName).
 */
const getEntryAttributeValue = (entry, name) => {
    const attr = entry?.attributes?.find((a) => a.type === name);
    const vals = attributeValues(attr);
    if (!vals.length) return '';
    const val = vals[0];
    return Buffer.isBuffer(val) ? val.toString('utf8') : String(val);
};

const ldapSearchAllProfiles = (adConfig) =>
    new Promise((resolve, reject) => {
        const scheme = adConfig.ldapEncryptionMethod === 'ssl' ? 'ldaps' : 'ldap';
        const client = ldap.createClient({
            url: `${scheme}://${adConfig.ldapHostname}:${adConfig.ldapPort || 389}`,
            timeout: 30_000,
            connectTimeout: 10_000,
        });

        const usernameAttr = adConfig.ldapUsernameAttribute || 'sAMAccountName';
        const filter = adConfig.ldapUserSearchFilter || '(objectClass=user)';
        const profileMap = new Map();

        const finish = (err, result) => {
            client.unbind(() => {});
            if (err) reject(err);
            else resolve(result);
        };

        client.on('error', (err) => finish(err));

        client.bind(adConfig.ldapSearchBindDn, adConfig.ldapSearchBindPassword, (bindErr) => {
            if (bindErr) {
                finish(bindErr);
                return;
            }

            const opts = {
                scope: ldapClientScope(adConfig),
                filter: adConfig.ldapUserSearchFilter || '(objectClass=user)',
                attributes: LDAP_ATTRS,
            };

            client.search(adConfig.ldapUserBaseDn, opts, (searchErr, res) => {
                if (searchErr) {
                    finish(searchErr);
                    return;
                }

                res.on('searchEntry', (entry) => {
                    const login = getEntryAttributeValue(entry, usernameAttr).trim();
                    if (!login) return;
                    profileMap.set(login.toLowerCase(), mapLdapEntryToGuacAttributes(entry, login));
                });
                res.on('error', (err) => finish(err));
                res.on('end', () => finish(null, profileMap));
            });
        });
    });

/**
 * Batch map of sAMAccountName (lowercase) -> guac profile attributes from AD.
 */
export const fetchAdProfileMap = async () => {
    const now = Date.now();
    if (cachedProfileMap && now - cachedProfileMapAt < CACHE_MS) {
        return cachedProfileMap;
    }

    const adConfig = await loadLatestAdConfig();
    if (!adConfig) {
        cachedProfileMap = new Map();
        cachedProfileMapAt = now;
        return cachedProfileMap;
    }

    try {
        const map = await ldapSearchAllProfiles(adConfig);
        if (map.size > 0) {
            cachedProfileMap = map;
            cachedProfileMapAt = now;
        }
        return map;
    } catch (error) {
        console.warn('[AdLdapProfile] Bulk profile load failed:', error?.message || error);
        return new Map();
    }
};

export const fetchAdLdapProfileByUsername = async (username) => {
    const id = String(username || '').trim();
    if (!id) return null;

    const adConfig = await loadLatestAdConfig();
    if (!adConfig) return null;

    try {
        const entry = await ldapSearch(adConfig, id);
        if (!entry) return null;
        return mapLdapEntryToGuacAttributes(entry, id);
    } catch (error) {
        console.warn(`[AdLdapProfile] Lookup failed for "${id}":`, error?.message || error);
        return null;
    }
};