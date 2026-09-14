-- Rollback: CyberSIO MFA (TOTP) schema on users table
-- Reverses: migrations/20250617_cybersio_mfa.sql
--
-- Usage (adjust connection vars as needed):
--   psql -h localhost -U postgres -d <your_database> -f migrations/20250617_cybersio_mfa_rollback.sql
--
-- IMPORTANT:
-- 1. Stop the API gateway before running this (or MFA queries will fail until code is also reverted).
-- 2. After rollback, remove the MFA ALTER TABLE block from src/database/db.js
--    or the columns will be re-created on next gateway startup.

BEGIN;

DROP INDEX IF EXISTS idx_users_totp_enabled;

ALTER TABLE users
  DROP COLUMN IF EXISTS totp_enrolled_by,
  DROP COLUMN IF EXISTS totp_last_used_step,
  DROP COLUMN IF EXISTS totp_last_used_at,
  DROP COLUMN IF EXISTS totp_verified_at,
  DROP COLUMN IF EXISTS totp_secret_encrypted,
  DROP COLUMN IF EXISTS totp_enabled;

COMMIT;
