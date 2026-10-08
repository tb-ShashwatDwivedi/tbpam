import { directAccessRepository } from '../repository/directAccessRepository.js';
import { reprocessLoginEvent } from './directAccessCorrelator.js';

/**
 * Re-evaluate correlation for stored events (does not re-fetch from targets).
 * Clears findings is NOT done — only updates event outcome; new findings may duplicate-fingerprint skip.
 */
export const reprocessStoredEvents = async ({ intervalDays = 7, limit = 500 } = {}) => {
  const rows = await directAccessRepository.listLoginEventsForReprocess({ intervalDays, limit });
  let processed = 0;
  for (const row of rows) {
    await reprocessLoginEvent(row, { connection_name: row.connection_name, skipFindings: true });
    processed += 1;
  }
  return { processed, candidates: rows.length };
};

export default reprocessStoredEvents;
