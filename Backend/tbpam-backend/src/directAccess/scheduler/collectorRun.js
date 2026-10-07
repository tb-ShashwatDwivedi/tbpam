import { initReady } from '../../config/db.js';
import { directAccessConfig } from '../config/directAccessConfig.js';
import { directAccessRepository } from '../repository/directAccessRepository.js';
import { collectLinuxTargetBounded } from '../collectors/linuxSshCollector.js';

let intervalHandle = null;
let running = false;

const runWorkerPool = async (targets, workers) => {
  let skippedDisabled = 0;
  let skippedMaintenance = 0;
  const queue = [];

  for (const target of targets) {
    if (target.maintenance) {
      skippedMaintenance += 1;
      continue;
    }
    queue.push(target);
  }

  let ok = 0;
  let failed = 0;
  let eventsInserted = 0;
  let linesScanned = 0;
  const errors = [];
  let sharedIndex = 0;

  const worker = async () => {
    while (true) {
      const idx = sharedIndex;
      sharedIndex += 1;
      if (idx >= queue.length) break;
      const target = queue[idx];
      const result = await collectLinuxTargetBounded(target);
      if (result.ok) {
        ok += 1;
        eventsInserted += result.inserted || 0;
        linesScanned += result.linesScanned || 0;
      } else {
        failed += 1;
        errors.push({
          connectionId: target.connection_id,
          connectionName: target.connection_name,
          error: result.error,
        });
      }
    }
  };

  const pool = Array.from({ length: Math.min(workers, queue.length || 1) }, () => worker());
  await Promise.all(pool);

  return {
    skippedDisabled,
    skippedMaintenance,
    ran: queue.length,
    ok,
    failed,
    eventsInserted,
    linesScanned,
    errors,
  };
};

export const collectLinuxTargetByConnectionId = async (connectionId) => {
  await initReady;
  const targets = await directAccessRepository.listLinuxSshTargets();
  const target = targets.find((t) => t.connection_id === Number(connectionId));
  if (!target) {
    return { ok: false, error: 'target_not_found' };
  }
  if (target.maintenance) {
    return { ok: false, error: 'target_maintenance' };
  }
  return collectLinuxTargetBounded(target);
};

export const runDirectAccessCollectorOnce = async () => {
  await initReady;
  if (running) {
    return { skipped: true, reason: 'already_running_in_process' };
  }

  const locked = await directAccessRepository.tryAdvisoryLock(directAccessConfig.advisoryLockKey);
  if (!locked) {
    console.warn('[DirectAccess] collector skipped — advisory lock held');
    return { skipped: true, reason: 'advisory_lock' };
  }

  running = true;
  const startedAt = new Date();
  try {
    const targets = await directAccessRepository.listLinuxSshTargets();
    const stats = await runWorkerPool(targets, directAccessConfig.workers);

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();

    await directAccessRepository.insertCollectorRun({
      startedAt,
      finishedAt,
      targetsTotal: targets.length,
      targetsOk: stats.ok,
      targetsFailed: stats.failed,
      summary: {
        ...stats,
        totalTargets: targets.length,
        durationMs,
      },
    });

    console.log('[DirectAccess] collector run finished', {
      totalTargets: targets.length,
      ...stats,
      durationMs,
    });

    return {
      skipped: false,
      totalTargets: targets.length,
      skippedDisabled: stats.skippedDisabled,
      skippedMaintenance: stats.skippedMaintenance,
      ran: stats.ran,
      ok: stats.ok,
      failed: stats.failed,
      eventsInserted: stats.eventsInserted,
      linesScanned: stats.linesScanned,
      durationMs,
      errors: stats.errors,
    };
  } finally {
    running = false;
    await directAccessRepository.releaseAdvisoryLock(directAccessConfig.advisoryLockKey);
  }
};

export const startDirectAccessScheduler = () => {
  if (!directAccessConfig.enabled) {
    console.log('[DirectAccess] disabled (DIRECT_ACCESS_ENABLED!=true)');
    return { enabled: false };
  }

  if (intervalHandle) {
    return { enabled: true };
  }

  const ms = directAccessConfig.intervalSec * 1000;
  intervalHandle = setInterval(() => {
    runDirectAccessCollectorOnce().catch((err) => {
      console.error('[DirectAccess] scheduled run failed:', err.message);
    });
  }, ms);
  if (typeof intervalHandle.unref === 'function') {
    intervalHandle.unref();
  }

  console.log('[DirectAccess] scheduler started', {
    intervalSec: directAccessConfig.intervalSec,
    workers: directAccessConfig.workers,
    gateways: directAccessConfig.gatewayIps.length,
  });

  // Prefetch before anyone opens the page. Delay so startup migrations can finish.
  const boot = setTimeout(() => {
    runDirectAccessCollectorOnce().catch((err) => {
      console.error('[DirectAccess] startup run failed:', err.message);
    });
  }, 20000);
  if (typeof boot.unref === 'function') boot.unref();

  return { enabled: true };
};

export default startDirectAccessScheduler;
