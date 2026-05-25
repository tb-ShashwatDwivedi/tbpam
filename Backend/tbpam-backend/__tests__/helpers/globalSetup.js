// Global Jest setup: load .env, trigger TBPAM's idempotent schema bootstrap,
// and sanity-check we're pointing at a real Guacamole DB before any test runs.

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load the real TBPAM .env, and override any stale env from the parent shell
// (e.g. if a previous gateway test session left PGHOST/PGDATABASE set).
dotenv.config({ path: path.join(__dirname, '..', '..', '.env'), override: true });

export default async () => {
  if (!process.env.PGHOST || !process.env.PGDATABASE) {
    throw new Error(
      'TBPAM tests require PGHOST/PGDATABASE from .env. Refusing to run with an unconfigured DB.'
    );
  }

  // Importing db.js triggers createTable() which runs every CREATE TABLE IF
  // NOT EXISTS + ALTER TABLE … ADD COLUMN IF NOT EXISTS statement, including
  // Plan 2 sidecars. All statements are idempotent and additive.
  const db = await import('../../src/config/db.js');

  // Wait for createTable() (idempotent, fires on module load) to finish before
  // any test runs.
  if (db.initReady) {
    await db.initReady;
  }

  // Quick sanity select to make sure we reach the DB at all.
  await db.query('SELECT 1');
};
