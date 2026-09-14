require('../config/loadEnv');
const { Pool } = require('pg');
// const console = require('./console');
const {
  getPrimaryDatabase,
  getSecondaryDatabase,
  shouldRefreshPoolsOnError,
  refreshPoolsIfAllowed,
} = require('../config/ha_config');

let schemaInitPromise = null;


let cnt = 0;
const createTableQueries = [
  // Enable pgcrypto (for gen_random_uuid)
  `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,

  // Users table
  `CREATE TABLE IF NOT EXISTS users (
   user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) UNIQUE NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   password VARCHAR(255),
   realm VARCHAR(255) DEFAULT 'local',
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

//  `CREATE TABLE IF NOT EXISTS roles (
//           id SERIAL PRIMARY KEY,
//           role_name VARCHAR(255) UNIQUE NOT NULL,
//           product JSONB,
//           status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
//           description TEXT,
//           created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//           updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
//         );`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_id UUID;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS realm VARCHAR(255) DEFAULT 'local';`,

  // Local users: restore unique email (SSO lives in sso_users)
  `DROP INDEX IF EXISTS idx_users_keycloak_id_unique;`,
  `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_user_email_key;`,
  `DELETE FROM users u
   WHERE u.user_id IN (
     SELECT user_id FROM (
       SELECT user_id,
              ROW_NUMBER() OVER (PARTITION BY LOWER(user_email) ORDER BY created_at ASC, user_id ASC) AS rn
       FROM users
       WHERE is_deleted = false
     ) d WHERE d.rn > 1
   );`,
  `DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'users'::regclass AND conname = 'users_user_email_key'
     ) THEN
       ALTER TABLE users ADD CONSTRAINT users_user_email_key UNIQUE (user_email);
     END IF;
   EXCEPTION
     WHEN duplicate_object THEN NULL;
     WHEN unique_violation THEN NULL;
   END $$;`,

  // SSO users (Keycloak) — separate from local users
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users'
     ) AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'sso_user_id'
     ) THEN
       ALTER TABLE sso_users RENAME TO sso_users_legacy;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_users (
   sso_user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   keycloak_id VARCHAR(255) NOT NULL,
   realm VARCHAR(255) NOT NULL,
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT true,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   UNIQUE (realm, keycloak_id)
 );`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users_legacy'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_active_status, created_at, updated_at)
       SELECT l.id, COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text),
              COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm'),
              COALESCE(NULLIF(TRIM(l.preferred_username), ''), 'sso-user'),
              COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(l.user_email), ''), ''),
              true, COALESCE(l.created_at, CURRENT_TIMESTAMP), COALESCE(l.updated_at, CURRENT_TIMESTAMP)
       FROM sso_users_legacy l
       ON CONFLICT (realm, keycloak_id) DO NOTHING;
     END IF;
   END $$;`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS user_email VARCHAR(100);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS realm VARCHAR(255);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS keycloak_id VARCHAR(255);`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'user_email'
     ) AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'realm'
     ) THEN
       CREATE INDEX IF NOT EXISTS idx_sso_users_realm_email ON sso_users (realm, user_email);
     END IF;
   END $$;`,

  `CREATE TABLE IF NOT EXISTS sso_user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   jwt_id UUID UNIQUE NOT NULL,
   device_info TEXT,
   ip_address TEXT,
   refresh_token TEXT,
   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_sso_user_id ON sso_user_sessions(sso_user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_jwt_id ON sso_user_sessions(jwt_id);`,

  // Make password column nullable for existing users table
  `ALTER TABLE users ALTER COLUMN password DROP NOT NULL;`,

  // LDAP integration columns
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(255);`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(255);`,
  `CREATE INDEX IF NOT EXISTS idx_users_ldap_dn ON users (ldap_dn) WHERE ldap_dn IS NOT NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ldap_provider_dn ON users (ldap_provider_id, ldap_dn) WHERE ldap_provider_id IS NOT NULL AND ldap_dn IS NOT NULL;`,

  // CyberSIO MFA (TOTP) — local/LDAP only; separate from PAM guacTotp
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_verified_at TIMESTAMP NULL;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_used_at TIMESTAMP NULL;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_used_step BIGINT NULL;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enrolled_by UUID NULL REFERENCES users(user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_users_totp_enabled ON users(totp_enabled);`,

  // Roles
  `CREATE TABLE IF NOT EXISTS roles (
   role_id SERIAL PRIMARY KEY,
   role_name VARCHAR(50) UNIQUE NOT NULL
 );`,

  `CREATE TABLE IF NOT EXISTS user_roles (
 user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
 PRIMARY KEY (user_id, role_id)
);
`,

  // SSO role mappings (must run after roles table exists)
  `CREATE TABLE IF NOT EXISTS sso_user_roles (
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   PRIMARY KEY (sso_user_id, role_id)
 );`,
  `ALTER TABLE sso_user_roles ADD COLUMN IF NOT EXISTS username VARCHAR(255);`,

  `CREATE TABLE IF NOT EXISTS tbpam_sync_queue (
   id SERIAL PRIMARY KEY,
   action VARCHAR(64) NOT NULL,
   payload JSONB NOT NULL,
   attempt_count INT NOT NULL DEFAULT 0,
   next_attempt_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
   status VARCHAR(32) NOT NULL DEFAULT 'pending',
   last_error TEXT,
   created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
   updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_tbpam_sync_queue_status_next_attempt ON tbpam_sync_queue (status, next_attempt_at);`,

  // Move legacy SSO rows out of users into sso_users (one-time, if keycloak_id column exists)
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'keycloak_id'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_contact, user_active_status, first_name, last_name, is_deleted, created_at, updated_at)
       SELECT u.user_id, u.keycloak_id, COALESCE(NULLIF(TRIM(u.realm), ''), 'migrated-realm'), u.user_name, u.user_email, u.user_contact, u.user_active_status, u.first_name, u.last_name, u.is_deleted, u.created_at, u.updated_at
       FROM users u
       WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> ''
       ON CONFLICT (realm, keycloak_id) DO NOTHING;

       INSERT INTO sso_user_roles (sso_user_id, role_id)
       SELECT su.sso_user_id, ur.role_id
       FROM user_roles ur
       INNER JOIN users u ON u.user_id = ur.user_id
       INNER JOIN sso_users su ON su.keycloak_id = u.keycloak_id
         AND su.realm = COALESCE(NULLIF(TRIM(u.realm), ''), 'migrated-realm')
       WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> ''
       ON CONFLICT DO NOTHING;

       DELETE FROM user_roles ur
       USING users u
       WHERE ur.user_id = u.user_id AND u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';

      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'user_role_groups'
      ) THEN
        DELETE FROM user_role_groups urg
        USING users u
        WHERE urg.user_id = u.user_id AND u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';
      END IF;

       DELETE FROM users u WHERE u.keycloak_id IS NOT NULL AND TRIM(u.keycloak_id) <> '';
     END IF;
   END $$;`,
  `ALTER TABLE users DROP COLUMN IF EXISTS keycloak_id;`,

  // Role groups
  `CREATE TABLE IF NOT EXISTS role_groups (
   group_id SERIAL PRIMARY KEY,
   group_name VARCHAR(100) UNIQUE NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_dn VARCHAR(512);`,
  `ALTER TABLE role_groups ADD COLUMN IF NOT EXISTS ldap_provider_id VARCHAR(64);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_role_groups_ldap_provider_name ON role_groups (ldap_provider_id, group_name) WHERE ldap_provider_id IS NOT NULL;`,

  // LDAP sync audit trail
  `CREATE TABLE IF NOT EXISTS ldap_sync_audit (
   audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sync_type VARCHAR(32) NOT NULL,
   ldap_provider_id VARCHAR(64),
   triggered_by VARCHAR(100) DEFAULT 'api',
   status VARCHAR(32) NOT NULL DEFAULT 'running',
   records_processed INT DEFAULT 0,
   records_created INT DEFAULT 0,
   records_updated INT DEFAULT 0,
   records_deactivated INT DEFAULT 0,
   error_message TEXT,
   started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   completed_at TIMESTAMP
 );`,

  // Mapping roles to groups
  `CREATE TABLE IF NOT EXISTS role_group_mappings (
   id SERIAL PRIMARY KEY,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   UNIQUE (group_id, role_id)
 );`,

  // User ↔ Role groups
  `CREATE TABLE IF NOT EXISTS user_role_groups (
   id SERIAL PRIMARY KEY,
   user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
   group_id INT NOT NULL REFERENCES role_groups(group_id) ON DELETE CASCADE,
   UNIQUE (user_id, group_id)
 );`,


  // Products
  `CREATE TABLE IF NOT EXISTS products (
   product_id INT NOT NULL PRIMARY KEY,
   name VARCHAR(100) NOT NULL,
   description TEXT,
   supports_user_limits BOOLEAN DEFAULT true,
   supports_asset_limits BOOLEAN DEFAULT true,
   current_users INT DEFAULT 0,
   current_assets INT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Licenses

  //   `CREATE TABLE IF NOT EXISTS licenses (

  //     license_id SERIAL PRIMARY KEY,

  //     -- Ownership
  //     user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //     product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

  //     -- License Identity
  //     license_key VARCHAR(150) UNIQUE NOT NULL,

  //     -- Validity Period
  //     start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     end_date TIMESTAMP NOT NULL,

  //     -- Grace Configuration
  //     grace_days INT DEFAULT 7,
  //     grace_end_date TIMESTAMP GENERATED ALWAYS AS 
  //         (end_date + (grace_days || ' days')::INTERVAL) STORED,

  //     -- Status
  //     status VARCHAR(20) DEFAULT 'issued'
  //         CHECK (status IN ('issued','active','validated','expired','revoked')),

  //     -- Enforcement Mode
  //     enforcement_mode VARCHAR(10) DEFAULT 'hard'
  //         CHECK (enforcement_mode IN ('soft','hard')),

  //     -- Limits
  //     max_users INT,
  //     max_assets INT,
  //     eps_value INT DEFAULT 0,
  //     storage_value NUMERIC(12,2) DEFAULT 0,

  //     -- Renewal & Revocation
  //     renewal_count INT DEFAULT 0,
  //     revoked_reason TEXT,

  //     -- Notification Tracking
  //     warning_sent BOOLEAN DEFAULT FALSE,
  //     expiry_notified BOOLEAN DEFAULT FALSE,
  //     closure_notified BOOLEAN DEFAULT FALSE,
  //     last_notification_sent_at TIMESTAMP,

  //     -- Flexible Metadata
  //     metadata JSONB DEFAULT '{}'::jsonb,

  //     -- Audit Fields
  //     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

  // );`,
  //   `CREATE TABLE IF NOT EXISTS licenses (
  //    license_id SERIAL PRIMARY KEY,
  //    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
  //    product_id INT REFERENCES products(product_id) ON DELETE CASCADE,
  //    license_key VARCHAR(100) UNIQUE NOT NULL,
  //    start_date DATE DEFAULT CURRENT_DATE,
  //    end_date DATE,
  //    status VARCHAR(20) DEFAULT 'issued' CHECK (status IN ('issued','active','validated','expired','revoked')),
  //    renewal_count INT DEFAULT 0,
  //    revoked_reason TEXT,
  //    max_users INT,
  //    max_assets INT,
  //    asset_scope TEXT,
  //    enforcement_mode TEXT DEFAULT 'hard',
  //    metadata JSONB DEFAULT '{}'::jsonb,
  //    eps_value INT DEFAULT 0,
  //    storage_value NUMERIC(10,2) DEFAULT 0,

  //    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  //    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  //  );`,





  // Password history
  `CREATE TABLE IF NOT EXISTS user_password_history (
   id SERIAL PRIMARY KEY,
   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
   password_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Password policy
  `CREATE TABLE IF NOT EXISTS password_policy (
   id SERIAL PRIMARY KEY,
   expire_days INT DEFAULT 365,
   min_length INT DEFAULT 8,
   max_length INT DEFAULT 64,
   min_uppercase INT DEFAULT 1,
   min_lowercase INT DEFAULT 1,
   min_digits INT DEFAULT 1,
   min_special INT DEFAULT 1,
   not_recently_used INT DEFAULT 3,
   not_recent_days INT DEFAULT 30,
   not_email BOOLEAN DEFAULT TRUE,
   not_username BOOLEAN DEFAULT TRUE,
   contains_username BOOLEAN DEFAULT FALSE,
   max_auth_age INT DEFAULT 300,
   hashing_algorithm VARCHAR(20) DEFAULT 'argon2'
 );`,

  // Security settings
  `CREATE TABLE IF NOT EXISTS security_settings (
   id SERIAL PRIMARY KEY,
   setting_name VARCHAR(100) UNIQUE NOT NULL,
   setting_value TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
 `INSERT INTO products (product_id, name, description) VALUES
(1, 'tbSIEM', 'SIEM Product'),
(2, 'tbSYSLOG', 'Syslog Management'),
(3, 'tbUEBA', 'User Behavior Analytics'),
(4, 'tbSOAR', 'Security Orchestration'),
(5, 'tbVA', 'Vulnerability Assessment'),
(6, 'tbIAM', 'Identity Access Management'),
(7, 'tbNAC', 'Network Access Control'),
(8, 'tbPATCH', 'Patch Management'),
(9, 'tbPAM', 'Privileged Access Management'),
(10, 'Astra AI', 'Astra AI Assistant'),
(11,'AI SOC','AI SOC Dashboard')
ON CONFLICT (product_id) DO NOTHING;`,

  // i18n translations
  `CREATE TABLE IF NOT EXISTS translations (
   id SERIAL PRIMARY KEY,
   language_code VARCHAR(10) NOT NULL,
   key VARCHAR(100) NOT NULL,
   value TEXT NOT NULL
 );`,

  // WebAuthn credentials (references user_id; email is not unique on users)
  `CREATE TABLE IF NOT EXISTS user_credentials (
   cred_id TEXT PRIMARY KEY,
   user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
   public_key TEXT NOT NULL,
   counter BIGINT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `ALTER TABLE user_credentials DROP CONSTRAINT IF EXISTS user_credentials_user_email_fkey;`,
  `ALTER TABLE user_credentials ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(user_id) ON DELETE CASCADE;`,

  // Audit logs
  `CREATE TABLE IF NOT EXISTS audit_logs (
   id SERIAL PRIMARY KEY,
   user_id UUID NULL,
   action VARCHAR(100) NOT NULL,
   details JSONB,
   ip_address VARCHAR(100),
   user_agent TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,

  // Drop legacy logs if exists
  `DROP TABLE IF EXISTS logs;`,

  // Service accounts
  `CREATE TABLE IF NOT EXISTS service_accounts (
   service_account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   name VARCHAR(100) NOT NULL,
   description TEXT,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_by UUID REFERENCES users(user_id)
 );`,

  // API keys
  `CREATE TABLE IF NOT EXISTS api_keys (
   api_key_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   service_account_id UUID REFERENCES service_accounts(service_account_id) ON DELETE CASCADE,
   key_hash TEXT NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP,
   last_used_at TIMESTAMP,
   is_active BOOLEAN DEFAULT true
 );`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS supports_user_limits BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS supports_asset_limits BOOLEAN DEFAULT true;`,

  `ALTER TABLE products
  ADD COLUMN IF NOT EXISTS current_users INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_assets INT DEFAULT 0;`,

//   `CREATE TABLE IF NOT EXISTS licenses (

//   license_id SERIAL PRIMARY KEY,

//   -- Ownership
//   user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
//   product_id INT REFERENCES products(product_id) ON DELETE CASCADE,

//   -- License Identity
//   license_key VARCHAR(150) UNIQUE NOT NULL,

//   -- Validity Period
//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   -- Status
//   status VARCHAR(20) DEFAULT 'issued'
//       CHECK (status IN ('issued','active','validated','expired','revoked')),

//   -- Renewal & Revocation
//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   -- Audit Fields
//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,

//   `ALTER TABLE licenses
//  ADD COLUMN IF NOT EXISTS max_users INT,
//  ADD COLUMN IF NOT EXISTS max_assets INT,
//  ADD COLUMN IF NOT EXISTS asset_scope TEXT,
//  ADD COLUMN IF NOT EXISTS enforcement_mode TEXT DEFAULT 'hard',
//  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,

//  ADD COLUMN IF NOT EXISTS grace_days INT DEFAULT 7,

//  ADD COLUMN IF NOT EXISTS grace_end_date TIMESTAMP GENERATED ALWAYS AS
//  (end_date + make_interval(days => grace_days)) STORED,

//  ADD COLUMN IF NOT EXISTS eps_value INT DEFAULT 0,
//  ADD COLUMN IF NOT EXISTS storage_value NUMERIC(12,2) DEFAULT 0,

//  ADD COLUMN IF NOT EXISTS warning_sent BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS expiry_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS closure_notified BOOLEAN DEFAULT FALSE,
//  ADD COLUMN IF NOT EXISTS last_notification_sent_at TIMESTAMP;`,

`CREATE TABLE IF NOT EXISTS third_party_urls (
 id SERIAL PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 url TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

  `CREATE TABLE IF NOT EXISTS iam_realm_settings (
   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   realm_name VARCHAR(255) UNIQUE NOT NULL,
   label VARCHAR(255) NOT NULL,
   client_id VARCHAR(255) NOT NULL,
   client_secret VARCHAR(512) NOT NULL,
   redirect_uri VARCHAR(1024) NOT NULL,
   is_active BOOLEAN DEFAULT TRUE,
   sort_order INT DEFAULT 0,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_iam_realm_settings_active_sort
   ON iam_realm_settings (is_active, sort_order, realm_name);`,

  `CREATE TABLE IF NOT EXISTS  cybersio_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    username TEXT,
    product_id TEXT NULL,
    service_name TEXT NULL, 
    method TEXT,
    endpoint TEXT,
    status_code INT,
    ip_address TEXT,
    user_agent TEXT,
    response_time_ms INT,
    metadata JSONB,
    summary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);`,


// `CREATE TABLE IF NOT EXISTS product_licenses (
//   license_id SERIAL PRIMARY KEY,

//   product_id INT NOT NULL 
//     REFERENCES products(product_id) 
//     ON DELETE RESTRICT,

//   license_key VARCHAR(150) UNIQUE NOT NULL,
//   domain_name TEXT,

//   eps_value INT DEFAULT 0,
//   storage_value NUMERIC(12,2) DEFAULT 0,

//   enforcement_mode VARCHAR(20) DEFAULT 'hard'
//     CHECK (enforcement_mode IN ('hard', 'soft')),

//   start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   end_date TIMESTAMP NOT NULL,

//   grace_days INT DEFAULT 7,

//   grace_end_date TIMESTAMP GENERATED ALWAYS AS 
//     (end_date + make_interval(days => grace_days)) STORED,

//   status VARCHAR(20) DEFAULT 'issued'
//     CHECK (status IN ('issued','active','validated','expired','revoked')),

//   metadata JSONB DEFAULT '{}'::jsonb,

//   renewal_count INT DEFAULT 0,
//   revoked_reason TEXT,

//   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );`,


`CREATE TABLE IF NOT EXISTS product_licenses (
  license_id SERIAL PRIMARY KEY,

  product_id INT NOT NULL 
    REFERENCES products(product_id) 
    ON DELETE RESTRICT,

  license_key VARCHAR(150) UNIQUE NOT NULL,
  domain_name TEXT,

  eps_value INT DEFAULT 0,
  storage_value NUMERIC(12,2) DEFAULT 0,

  enforcement_mode VARCHAR(20) DEFAULT 'hard'
    CHECK (enforcement_mode IN ('hard', 'soft')),

  start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  end_date TIMESTAMP NOT NULL,

  grace_days INT DEFAULT 7,

  -- ✅ auto calculated grace end
  grace_end_date TIMESTAMP GENERATED ALWAYS AS 
    (end_date + make_interval(days => grace_days)) STORED,

  status VARCHAR(20) DEFAULT 'issued'
    CHECK (status IN ('issued','active','validated','expired','revoked')),

  metadata JSONB DEFAULT '{}'::jsonb,

  renewal_count INT DEFAULT 0,
  revoked_reason TEXT,

  -- ✅ notification tracking (REQUIRED for your cron)
  warning_sent BOOLEAN DEFAULT FALSE,
  expiry_notified BOOLEAN DEFAULT FALSE,
  closure_notified BOOLEAN DEFAULT FALSE,

  -- ✅ prevent daily email spam
  last_grace_email_sent DATE,

  support_start_date TIMESTAMP,
  support_end_date TIMESTAMP,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,
`ALTER TABLE product_licenses
ADD COLUMN IF NOT EXISTS max_assets INT NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS current_assets INT NOT NULL DEFAULT 0;`,

`ALTER TABLE product_licenses
 ADD COLUMN IF NOT EXISTS support_start_date TIMESTAMP,
 ADD COLUMN IF NOT EXISTS support_end_date TIMESTAMP;`,

`ALTER TABLE product_licenses
  ALTER COLUMN support_start_date DROP DEFAULT,
  ALTER COLUMN support_start_date DROP NOT NULL,
  ALTER COLUMN support_end_date DROP DEFAULT,
  ALTER COLUMN support_end_date DROP NOT NULL;`,

`DO $$
 BEGIN
   ALTER TABLE product_licenses DROP CONSTRAINT IF EXISTS product_licenses_status_check;
 EXCEPTION
   WHEN undefined_object THEN NULL;
 END $$;`,

`ALTER TABLE product_licenses
 ADD CONSTRAINT product_licenses_status_check
 CHECK (status IN ('issued','active','inactive','validated','expired','revoked'));`,

`CREATE TABLE IF NOT EXISTS license_audit_log (
  audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id INT REFERENCES product_licenses(license_id) ON DELETE SET NULL,
  product_id INT REFERENCES products(product_id) ON DELETE SET NULL,
  action VARCHAR(64) NOT NULL,
  performed_by UUID,
  username TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);`,

`CREATE INDEX IF NOT EXISTS idx_license_audit_log_license_id ON license_audit_log(license_id);`,
`CREATE INDEX IF NOT EXISTS idx_license_audit_log_created_at ON license_audit_log(created_at DESC);`,
`CREATE TABLE IF NOT EXISTS  platform_license (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    license_key VARCHAR(150) UNIQUE NOT NULL,
    start_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    max_admins INT NOT NULL,
    current_admins INT DEFAULT 0,
    max_users INT NOT NULL,
    max_assets INT NOT NULL,
    current_users INT DEFAULT 0 NOT NULL,
    current_assets INT DEFAULT 0 NOT NULL,
    grace_days INT DEFAULT 7,
    grace_end_date TIMESTAMP GENERATED ALWAYS AS (end_date + make_interval(days => grace_days)) STORED,
    metadata JSONB DEFAULT '{}'::jsonb,
    end_date TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'issued'
      CHECK (status IN ('issued','active','validated','expired','revoked')),
    renewal_count INT DEFAULT 0,
    revoked_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    enforcement_mode VARCHAR(20) DEFAULT 'hard'
);`,

`CREATE TABLE IF NOT EXISTS cybersio_assets (
  asset_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_name TEXT NOT NULL,
  user_name TEXT NOT NULL,
  ip_address INET NOT NULL,
  mac_address TEXT ,
  asset_type TEXT ,
  password TEXT NOT NULL,
  operating_system TEXT ,
  protocol TEXT ,
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

`CREATE TABLE IF NOT EXISTS user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

   user_id UUID NOT NULL
     REFERENCES users(user_id)
     ON DELETE CASCADE,

   jwt_id UUID UNIQUE NOT NULL,

   device_info TEXT,
   ip_address TEXT,

   refresh_token TEXT,

   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,

   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_user_id ON user_sessions(user_id);`,

`CREATE INDEX IF NOT EXISTS  idx_user_sessions_jwt_id ON user_sessions(jwt_id);`,

`CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(user_id, is_active, revoked);` ,


// SCHEMA FOR PROFILE MANAGEMENT
 `CREATE TABLE IF NOT EXISTS profile (
  profile_id SERIAL PRIMARY KEY,
  profile_name VARCHAR(255) NOT NULL ,
  profile_description TEXT,
  product_name VARCHAR(255) NOT NULL ,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (profile_name , product_name)
)`,

`CREATE TABLE IF NOT EXISTS profile_user_mapping (
user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
profile_id SERIAL NOT NULL REFERENCES profile(profile_id) ON DELETE CASCADE,
created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
UNIQUE (user_id , profile_id)

)`,

];

const InsertTableQueries = [
  `INSERT INTO profile (profile_name , profile_description , product_name) VALUES ('l1_user' , 'l1_user profile' , 'tbsoar') , ('l2_user' , 'l2_user profile' , 'tbsoar') , ('soc_manager' , 'soc manger profile' , 'tbsoar') ON CONFLICT (profile_name , product_name)  DO NOTHING `
]




// Database functions and triggers to be created after tables
const createFunctionsAndTriggersQueries = [];

// Initialize database functions and triggers
const initializeFunctionsAndTriggers = async () => {
  try {
    const pool = await getPrimaryDatabase(); // Always create functions/triggers on primary
    for (const [index, query] of createFunctionsAndTriggersQueries.entries()) {
      await pool.query(query);
      console.log(`Function/trigger created successfully: ${index + 1}`);
      console.info(`Function/trigger created successfully: ${index + 1}`);
    }
  } catch (error) {
    console.error(`Error creating functions/triggers:`, error);
    throw error;
  }
};

/** Idempotent SSO schema repair (runs even if an earlier migration step failed). */
const ensureSsoSchemaQueries = [
  `CREATE EXTENSION IF NOT EXISTS pgcrypto;`,
  `CREATE TABLE IF NOT EXISTS roles (
   role_id SERIAL PRIMARY KEY,
   role_name VARCHAR(50) UNIQUE NOT NULL
 );`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users'
     ) AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sso_users' AND column_name = 'sso_user_id'
     ) THEN
       ALTER TABLE sso_users RENAME TO sso_users_legacy;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_users (
   sso_user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   keycloak_id VARCHAR(255) NOT NULL,
   realm VARCHAR(255) NOT NULL,
   user_name VARCHAR(50) NOT NULL,
   user_email VARCHAR(100) NOT NULL,
   user_contact VARCHAR(20),
   user_active_status BOOLEAN DEFAULT true,
   first_name VARCHAR(100),
   last_name VARCHAR(100),
   is_deleted BOOLEAN DEFAULT false,
   updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   UNIQUE (realm, keycloak_id)
 );`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS user_email VARCHAR(100);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS realm VARCHAR(255);`,
  `ALTER TABLE sso_users ADD COLUMN IF NOT EXISTS keycloak_id VARCHAR(255);`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'sso_users_legacy'
     ) THEN
       INSERT INTO sso_users (sso_user_id, keycloak_id, realm, user_name, user_email, user_active_status, created_at, updated_at)
       SELECT l.id, COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text),
              COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm'),
              COALESCE(NULLIF(TRIM(l.preferred_username), ''), 'sso-user'),
              COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(l.user_email), ''), ''),
              true, COALESCE(l.created_at, CURRENT_TIMESTAMP), COALESCE(l.updated_at, CURRENT_TIMESTAMP)
       FROM sso_users_legacy l
       WHERE NOT EXISTS (
         SELECT 1 FROM sso_users su
         WHERE su.realm = COALESCE(NULLIF(TRIM(l.realm), ''), 'migrated-realm')
           AND su.keycloak_id = COALESCE(NULLIF(TRIM(l.keycloak_sub), ''), NULLIF(TRIM(l.keycloak_id), ''), l.id::text)
       )
       ON CONFLICT (realm, keycloak_id) DO NOTHING;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS sso_user_roles (
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   role_id INT NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
   PRIMARY KEY (sso_user_id, role_id)
 );`,
  `ALTER TABLE sso_user_roles ADD COLUMN IF NOT EXISTS username VARCHAR(255);`,
  `CREATE TABLE IF NOT EXISTS sso_user_sessions (
   session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
   sso_user_id UUID NOT NULL REFERENCES sso_users(sso_user_id) ON DELETE CASCADE,
   jwt_id UUID UNIQUE NOT NULL,
   device_info TEXT,
   ip_address TEXT,
   refresh_token TEXT,
   is_active BOOLEAN DEFAULT TRUE,
   revoked BOOLEAN DEFAULT FALSE,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
   expires_at TIMESTAMP
 );`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_sso_user_id ON sso_user_sessions(sso_user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sso_user_sessions_jwt_id ON sso_user_sessions(jwt_id);` ,

];

const ensureSsoSchema = async (pool) => {
  for (const [index, sql] of ensureSsoSchemaQueries.entries()) {
    try {
      await pool.query(sql);
    } catch (error) {
      console.error(`SSO schema step failed at index ${index}:`, error.message);
      throw error;
    }
  }
};

const runSchemaMigrations = async () => {
  const pool = await getPrimaryDatabase();
  if (!pool) {
    throw new Error('Primary database pool is not available — check PGHOST/PGUSER/PGPASSWORD/PGDATABASE');
  }

  const failedStatements = [];
  for (const [index, sql] of createTableQueries.entries()) {
    try {
      await pool.query(sql);
      console.log(`table created successfully :  ${index}`);
    } catch (error) {
      failedStatements.push({
        index,
        error: error.message,
      });
      console.error(`Error creating table at index ${index}:`, error.message);
    }
  }
    for (const [index, sql] of InsertTableQueries.entries()) {
    try {
      await pool.query(sql);
      console.log(`Row inserted successfully :  ${index}`);
    } catch (error) {
      failedStatements.push({
        index,
        error: error.message,
      });
      console.error(`Error inserting row at index ${index}:`, error.message);
    }
  }

  await ensureSsoSchema(pool);
  console.info('SSO schema ensured (sso_users, sso_user_roles, sso_user_sessions)');

  if (failedStatements.length > 0) {
    const retryFailures = [];

    // Retry failed statements once after the first pass so statements that depend
    // on later-created objects can still succeed on fresh databases.
    for (const failed of failedStatements) {
      try {
        await pool.query(createTableQueries[failed.index]);
        console.log(`retry succeeded for schema statement index: ${failed.index}`);
      } catch (retryError) {
        retryFailures.push({
          index: failed.index,
          error: retryError.message,
        });
        console.error(`Retry failed for schema statement index ${failed.index}:`, retryError.message);
      }
    }

    if (retryFailures.length > 0) {
      throw new Error(
        `Schema migration failed for ${retryFailures.length} statements after retry. ` +
        `First failure index ${retryFailures[0].index}: ${retryFailures[0].error}`
      );
    }
  }

  const requiredTablesCheck = await pool.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('users', 'user_sessions', 'sso_user_sessions')
  `);

  const availableTables = new Set(requiredTablesCheck.rows.map((row) => row.table_name));
  const missingTables = ['users', 'user_sessions', 'sso_user_sessions']
    .filter((name) => !availableTables.has(name));

  if (missingTables.length > 0) {
    throw new Error(`Critical auth/session tables missing: ${missingTables.join(', ')}`);
  }
};

const ensureSchemaInitialized = async () => {
  if (!schemaInitPromise) {
    schemaInitPromise = runSchemaMigrations().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
};

/** Initialize DB pools and run all table migrations (including SSO). */
const initializeDatabase = async () => {
  await getPrimaryDatabase();
  await getSecondaryDatabase();
  await ensureSchemaInitialized();
  console.info('Database connections and schema initialized successfully');
};

const initializeTables = initializeDatabase;
//previous query function -> 
// const query = async (text, params, options = {}) => {
//   const start = Date.now();
//   const { isWrite = false } = options;

//   try {
//     // For write operations, use primary database
//     // For read operations, use secondary database
//     const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

//     const res = await pool.query(text, params);
//     const duration = Date.now() - start;

//     return res;
//   } catch (error) {
//     console.error('Query error', { text, error, operation: isWrite ? 'write' : 'read' });

//     // If there's an error, try to update the database connections
//     await updatePrimaryAndSecondary();

//     // Retry the query once after updating connections
//     try {
//       const pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
//       const res = await pool.query(text, params);
//       console.info('Query succeeded after connection update');
//       return res;
//     } catch (retryError) {
//       console.error('Query failed after connection update', retryError);

//     }
//   }
// };


const query = async (text, params = [], options = {}) => {
  const start = Date.now();
  const { isWrite = false } = options;

  let pool;
  let client;

  try {
    await ensureSchemaInitialized();

    // Get connection pool
    pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

    if (!pool) {
      throw new Error('Database pool is not available');
    }

    // For large operations, use a dedicated client to avoid connection pool exhaustion
    if (Array.isArray(params) && params.length > 100) {
      client = await pool.connect();
      const res = await client.query(text, params);
      client.release();
      return res;
    }

    // Normal query flow
    const res = await pool.query(text, params);
    const duration = Date.now() - start;

    // Log slow queries
    if (duration > 1000) {
      console.warn(`Slow query detected: ${duration}ms`, {
        query: text.substring(0, 100) + '...',
        operation: isWrite ? 'write' : 'read'
      });
    }

    return res;

  } catch (error) {
    // Ensure client is released on error
    if (client) {
      client.release();
    }

    console.error('Query error', {
      text: text.substring(0, 200) + '...',
      error: error.message,
      operation: isWrite ? 'write' : 'read',
      paramCount: Array.isArray(params) ? params.length : 0
    });

    if (shouldRefreshPoolsOnError(error)) {
      console.info('Attempting to refresh database connections due to connection error');
      await refreshPoolsIfAllowed();

      try {
        pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
        if (!pool) {
          throw new Error('Database pool is still not available after refresh');
        }

        const res = await pool.query(text, params);
        console.info('Query succeeded after connection refresh');
        return res;
      } catch (retryError) {
        console.error('Query failed after connection refresh', {
          error: retryError.message,
          query: text.substring(0, 100) + '...',
        });
        throw retryError;
      }
    }

    throw error;
  }
};




const upsertData = async (tableName, data, uniqueColumns, options = {}) => {
  const columns = Object.keys(data);
  const values = Object.values(data);
  const placeholders = values.map((_, i) => `$${i + 1}`);

  try {
    await ensureSchemaInitialized();

    // Always use primary for writes
    const pool = await getPrimaryDatabase();

    // If no uniqueColumns provided, perform insert only
    if (!uniqueColumns || uniqueColumns.length === 0) {
      const insertQuery = `
        INSERT INTO ${tableName} 
        (${columns.join(', ')}) 
        VALUES (${placeholders.join(', ')})
        RETURNING *
      `;
      const result = await pool.query(insertQuery, values);
      return result.rows[0];
    }

    // Otherwise perform upsert with conflict handling
    const insertPart = `
      INSERT INTO ${tableName} 
      (${columns.join(', ')}) 
      VALUES (${placeholders.join(', ')})
    `;

    const updatePart = `
      UPDATE SET ${columns.map((col, i) => `${col} = $${i + 1}`).join(', ')}
    `;

    const conflictPart = `
      ON CONFLICT (${uniqueColumns.join(', ')}) DO ${updatePart}
    `;

    const query = `${insertPart} ${conflictPart} RETURNING *`;
    const result = await pool.query(query, values);
    return result.rows[0];
  } catch (error) {
    console.error('Upsert error', { tableName, error });

    if (shouldRefreshPoolsOnError(error)) {
      await refreshPoolsIfAllowed();
      return upsertData(tableName, data, uniqueColumns, options);
    }

    throw error;
  }
};


const getStreamingClient = async () => {
  await ensureSchemaInitialized();
  const pool = await getSecondaryDatabase();
  if (!pool) throw new Error('Database pool is not available');
  return pool.connect();
};

// Health check function
const checkDatabaseHealth = async () => {
  try {
    const primary = await getPrimaryDatabase();
    const secondary = await getSecondaryDatabase();

    const primaryHealth = await primary.query('SELECT 1');
    const secondaryHealth = secondary ? await secondary.query('SELECT 1') : null;

    return {
      primary: primaryHealth ? true : false,
      secondary: secondaryHealth ? true : false
    };
  } catch (error) {
    console.error('Database health check failed:', error);
    if (shouldRefreshPoolsOnError(error)) {
      await refreshPoolsIfAllowed();
    }
    return {
      primary: false,
      secondary: false,
    };
  }
};

// Export functions and pools
module.exports = {
  initializeDatabase,
  initializeTables,
  ensureSsoSchema,
  query,
  upsertData,
  checkDatabaseHealth,
  getStreamingClient
};
