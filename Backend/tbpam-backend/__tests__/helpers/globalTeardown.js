// Global Jest teardown: shut every open PG pool so the Jest process exits.

export default async () => {
  try {
    const db = await import('../../src/config/db.js');
    if (db && typeof db.closeAllPools === 'function') {
      await db.closeAllPools();
    }
  } catch (_) {
    // ignore — if the pool was never opened there's nothing to close.
  }
};
