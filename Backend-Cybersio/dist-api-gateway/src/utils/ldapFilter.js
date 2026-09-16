/**
 * Escape special characters in LDAP filter values (RFC 4515).
 * Prevents LDAP injection when substituting user-controlled input.
 */
const escapeLdapFilter = (value) => {
  if (value == null) return '';
  return String(value).replace(/[\\*()\u0000]/g, (char) => {
    const hex = char.charCodeAt(0).toString(16).padStart(2, '0');
    return `\\${hex}`;
  });
};

/**
 * Replace {{username}} placeholder in filter templates safely.
 */
const buildUserSearchFilter = (template, username) => {
  const safeUsername = escapeLdapFilter(username);
  return template.replace(/\{\{username\}\}/gi, safeUsername);
};

module.exports = {
  escapeLdapFilter,
  buildUserSearchFilter
};
