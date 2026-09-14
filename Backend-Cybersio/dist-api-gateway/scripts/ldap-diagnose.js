#!/usr/bin/env node
/**
 * LDAP bind diagnostic — run on the gateway host:
 *   node scripts/ldap-diagnose.js
 *
 * Does not print passwords. Tests service-account bind from .env.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { Client } = require('ldapts');
const { getLdapConfig, resetLdapConfigCache } = require('../src/ldap/config');

resetLdapConfigCache();
const cfg = getLdapConfig();

const identities = [
  cfg.bindUpn && { label: 'LDAP_BIND_UPN', value: cfg.bindUpn },
  cfg.bindDn && { label: 'LDAP_BIND_DN', value: cfg.bindDn }
].filter(Boolean);

if (!identities.length) {
  console.error('Set LDAP_BIND_DN or LDAP_BIND_UPN in .env');
  process.exit(1);
}

const run = async () => {
  console.log('LDAP_URL:', cfg.url);
  console.log('Testing service-account bind (password from LDAP_BIND_PASSWORD)...\n');

  for (const { label, value } of identities) {
    const client = new Client({
      url: cfg.url,
      timeout: cfg.timeoutMs,
      connectTimeout: cfg.timeoutMs,
      tlsOptions: { rejectUnauthorized: cfg.tlsRejectUnauthorized }
    });
    try {
      await client.bind(value, cfg.bindPassword);
      console.log(`[OK]   ${label}: ${value}`);
      await client.unbind();
      process.exit(0);
    } catch (error) {
      const short = String(error.message).split('\n')[0];
      console.log(`[FAIL] ${label}: ${value}`);
      console.log(`       ${short}`);
      if (short.includes('52e')) {
        console.log('       AD 52e = invalid username or password for this bind identity.\n');
      }
    }
  }

  console.log('\nNone of the bind identities worked.');
  console.log('Ask AD admin for: correct DN or UPN, password, and that the account is enabled.');
  process.exit(1);
};

run();
