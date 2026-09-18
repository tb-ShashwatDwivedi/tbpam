import { scannerService } from './scannerService.js';

const POLL_MS = 5000;

let inFlight = false;
let timer = null;

export const processSandboxScanBatch = async () => {
  if (inFlight) return { skipped: true };
  inFlight = true;
  try {
    await scannerService.processSandboxScanBatch();
    return { skipped: false };
  } finally {
    inFlight = false;
  }
};

export const startSandboxScanScheduler = () => {
  if (timer) return;
  console.log('[Scanner] CAPE sandbox poller started — every 5 seconds');
  processSandboxScanBatch().catch((error) => {
    console.error('[Scanner] sandbox poller error:', error.message);
  });
  timer = setInterval(() => {
    processSandboxScanBatch().catch((error) => {
      console.error('[Scanner] sandbox poller error:', error.message);
    });
  }, POLL_MS);
  if (typeof timer.unref === 'function') timer.unref();
};
