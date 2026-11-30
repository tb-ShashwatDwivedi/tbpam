import { initReady } from '../../config/db.js';
import { directAccessConfig } from '../config/directAccessConfig.js';
import { directAccessRepository } from '../repository/directAccessRepository.js';
import { collectLinuxTargetBounded } from '../collectors/linuxSshCollector.js';
import { collectWindowsTargetBounded } from '../collectors/windowsWinrmCollector.js';
import { resetDirectAccessVaultFailureCache } from '../credentials/resolveCredentials.js';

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
    // Windows hosts are pulled over WinRM, Linux hosts over SSH. Everything after the transport
    // (dedupe, fingerprint, correlation, findings) is shared.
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
      const collect = target.source_os === 'windows'
        ? collectWindowsTargetBounded(target)
        : collectLinuxTargetBounded(target);
      const result = await collect;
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

  // Bounded below the pool size so a wide collect cannot starve ordinary API traffic.
  const poolSize = Math.max(1, Math.min(workers, directAccessConfig.maxConcurrentTargets));
  const pool = Array.from({ length: Math.min(poolSize, queue.length || 1) }, () => worker());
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

/**
 * Linux (SSH) and Windows (WinRM) hosts in one worker pool.
 *
 * `includeWindows` is forced on for on-demand collection: a user picking a Windows asset and
 * hitting Refresh must work even when scheduled Windows collection is switched off, otherwise
 * the collect endpoint answers "target not found" for a host that plainly exists.
 */
const listAllTargets = async ({ includeWindows } = {}) => {
  const withWindows = includeWindows ?? directAccessConfig.windowsEnabled;
  const linux = await directAccessRepository.listLinuxSshTargets();
  if (!withWindows) return linux;
  const windows = await directAccessRepository.listWindowsTargets();
  return [...linux, ...windows];
};

export const collectLinuxTargetByConnectionId = async (connectionId) => {
  await initReady;
  resetDirectAccessVaultFailureCache();
  await directAccessRepository.purgeOlderThanDays(directAccessConfig.retentionDays);
  // includeWindows: true — an on-demand pull must find Windows hosts even when the scheduled
  // Windows collection is disabled.
  const targets = await listAllTargets({ includeWindows: true });
  const target = targets.find((t) => t.connection_id === Number(connectionId));
  if (!target) {
    return { ok: false, error: 'target_not_found' };
  }
  if (target.maintenance) {
    return { ok: false, error: 'target_maintenance' };
  }
  return target.source_os === 'windows'
    ? collectWindowsTargetBounded(target)
    : collectLinuxTargetBounded(target);
};

/**
 * @param {string} [sourceOs] - 'linux' | 'windows' to collect only that family. The UI sends
 *   this so "Refresh list" on the Windows page never reports Linux event counts on a page that
 *   filters to source_os='windows'. Omitted by the scheduler, which honours windowsEnabled.
 */
export const runDirectAccessCollectorOnce = async ({ sourceOs } = {}) => {
  await initReady;
  if (running) {
    return { skipped: true, reason: 'already_running_in_process' };
  }

  const { locked, client } = await directAccessRepository.tryAdvisoryLock(directAccessConfig.advisoryLockKey);
  if (!locked) {
    console.warn('[DirectAccess] collector skipped — advisory lock held');
    return { skipped: true, reason: 'advisory_lock' };
  }

  running = true;
  const startedAt = new Date();
  resetDirectAccessVaultFailureCache();
  try {
    const purged = await directAccessRepository.purgeOlderThanDays(directAccessConfig.retentionDays);
    if (purged.eventsDeleted || purged.runsDeleted) {
      console.log('[DirectAccess] retention purge', purged);
    }
    // An explicit family wins over windowsEnabled: a Windows-only run requested by the UI must
    // collect Windows hosts even if the scheduler would skip them.
    let targets = await listAllTargets({ includeWindows: Boolean(sourceOs) || undefined });
    const scope = String(sourceOs || '').toLowerCase();
    if (scope === 'linux' || scope === 'windows') {
      targets = targets.filter((t) => t.source_os === scope);
    }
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
    await directAccessRepository.releaseAdvisoryLock(directAccessConfig.advisoryLockKey, client);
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
