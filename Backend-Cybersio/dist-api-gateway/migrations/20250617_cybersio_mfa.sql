-- CyberSIO MFA (TOTP) columns for local/LDAP users
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS totp_verified_at TIMESTAMP NULL,
  ADD COLUMN IF NOT EXISTS totp_last_used_at TIMESTAMP NULL,
  ADD COLUMN IF NOT EXISTS totp_last_used_step BIGINT NULL,
  ADD COLUMN IF NOT EXISTS totp_enrolled_by UUID NULL REFERENCES users(user_id);

CREATE INDEX IF NOT EXISTS idx_users_totp_enabled ON users(totp_enabled);

COMMIT;
