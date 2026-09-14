/**
 * Map LDAP directory attributes to platform user fields.
 *
 * sAMAccountName -> username
 * cn           -> full_name (split into first/last)
 * mail         -> email (with fallbacks — many AD users have no mail)
 * memberOf     -> groups
 * department   -> department
 * title        -> designation
 */

const ADS_UF_ACCOUNTDISABLE = 0x0002;

const firstArrayValue = (value) => {
  if (value == null) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
};

const allArrayValues = (value) => {
  if (value == null) return [];
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return [String(value)];
};

const splitFullName = (cn) => {
  if (!cn) return { first_name: null, last_name: null };
  const parts = String(cn).trim().split(/\s+/);
  if (parts.length === 1) {
    return { first_name: parts[0], last_name: null };
  }
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' ')
  };
};

const extractGroupNamesFromMemberOf = (memberOf) => {
  return allArrayValues(memberOf).map((dn) => {
    const match = String(dn).match(/CN=([^,]+)/i);
    return match ? match[1] : dn;
  });
};

const isAccountDisabled = (entry) => {
  const uac = firstArrayValue(entry.useraccountcontrol ?? entry.userAccountControl);
  if (uac == null) return false;
  const flags = parseInt(uac, 10);
  return Number.isFinite(flags) && (flags & ADS_UF_ACCOUNTDISABLE) === ADS_UF_ACCOUNTDISABLE;
};

const emailFromProxyAddresses = (proxyAddresses) => {
  for (const addr of allArrayValues(proxyAddresses)) {
    const lower = String(addr).toLowerCase();
    if (lower.startsWith('smtp:')) {
      const email = addr.slice(5).trim();
      if (email.includes('@')) return email.toLowerCase();
    }
  }
  return null;
};

const emailFromUpn = (upn) => {
  if (!upn) return null;
  const value = String(upn).trim();
  return value.includes('@') ? value.toLowerCase() : null;
};

/**
 * Resolve platform username from LDAP entry + optional login id.
 */
const resolveUsername = (entry, loginUsername) => {
  const sam = firstArrayValue(entry.samaccountname ?? entry.sAMAccountName);
  if (sam) return String(sam).trim();

  if (loginUsername) return String(loginUsername).trim();

  const upn = firstArrayValue(entry.userprincipalname ?? entry.userPrincipalName);
  if (upn && String(upn).includes('@')) {
    return String(upn).split('@')[0].trim();
  }

  return null;
};

/**
 * Resolve email — AD often omits mail; use UPN, proxyAddresses, or synthetic.
 */
const resolveEmail = (entry, username, emailDomain) => {
  const mail = firstArrayValue(entry.mail);
  if (mail && String(mail).includes('@')) {
    return String(mail).trim().toLowerCase();
  }

  const upnEmail = emailFromUpn(
    firstArrayValue(entry.userprincipalname ?? entry.userPrincipalName)
  );
  if (upnEmail) return upnEmail;

  const proxyEmail = emailFromProxyAddresses(
    entry.proxyaddresses ?? entry.proxyAddresses
  );
  if (proxyEmail) return proxyEmail;

  if (username && emailDomain) {
    return `${String(username).trim().toLowerCase()}@${emailDomain.toLowerCase()}`;
  }

  return null;
};

const mapLdapEntryToUser = (entry, options = {}) => {
  const { loginUsername, emailDomain } = options;
  const username = resolveUsername(entry, loginUsername);
  const email = resolveEmail(entry, username, emailDomain);
  const cn = firstArrayValue(entry.cn);
  const { first_name, last_name } = splitFullName(cn);
  const memberOf = entry.memberof ?? entry.memberOf;
  const groups = extractGroupNamesFromMemberOf(memberOf);

  return {
    username: username || null,
    email: email || null,
    full_name: cn ? String(cn) : null,
    first_name,
    last_name,
    department: firstArrayValue(entry.department)
      ? String(firstArrayValue(entry.department))
      : null,
    designation: firstArrayValue(entry.title)
      ? String(firstArrayValue(entry.title))
      : null,
    groups,
    ldap_dn: entry.dn || null,
    disabled: isAccountDisabled(entry)
  };
};

module.exports = {
  mapLdapEntryToUser,
  resolveUsername,
  resolveEmail,
  extractGroupNamesFromMemberOf,
  isAccountDisabled
};
