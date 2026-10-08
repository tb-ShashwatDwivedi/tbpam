import { directAccessConfig } from '../directAccess/config/directAccessConfig.js';
import { enrichEventRowTimes } from '../directAccess/time/logEventTime.js';
import { directAccessRepository } from '../directAccess/repository/directAccessRepository.js';
import {
  runDirectAccessCollectorOnce,
  collectLinuxTargetByConnectionId,
} from '../directAccess/scheduler/collectorRun.js';

export const directAccessService = {};

const collectInFlight = new Set();

const collectKey = (connectionId) => (connectionId ? `t:${connectionId}` : 'all');

directAccessService.getConfig = async () => ({
  status: 200,
  success: true,
  data: {
    enabled: directAccessConfig.enabled,
    intervalSec: directAccessConfig.intervalSec,
    workers: directAccessConfig.workers,
    correlationWindowSec: directAccessConfig.correlationWindowSec,
    gatewayIps: directAccessConfig.gatewayIps,
    collectorSourceIps: directAccessConfig.collectorSourceIps,
    initialLookbackDays: directAccessConfig.initialLookbackDays,
    overlapSecDefault: directAccessConfig.overlapSecDefault,
    sshVerifyHost: directAccessConfig.sshVerifyHost,
    // Windows activity page needs these to explain itself when WinRM is switched off.
    windowsEnabled: directAccessConfig.windowsEnabled,
    winrmPortDefault: directAccessConfig.winrmPortDefault,
    winrmScheme: directAccessConfig.winrmScheme,
    winrmTransport: directAccessConfig.winrmTransport,
    logTimezone: directAccessConfig.logTimezone,
    logWallClockUtcOffsetMinutes: directAccessConfig.logWallClockUtcOffsetMinutes,
  },
});

directAccessService.getSummary = async () => {
  const data = await directAccessRepository.getSummary();
  return { status: 200, success: true, data };
};

directAccessService.listFindings = async (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const intervalDays = Number.parseInt(String(query.interval || '30d').replace('d', ''), 10) || 30;
  const result = await directAccessRepository.listFindings({
    page,
    limit,
    status: query.status,
    search: query.search,
    intervalDays,
  });
  return {
    status: 200,
    success: true,
    data: result.data,
    pagination: result.pagination,
  };
};

directAccessService.patchFinding = async (id, body) => {
  const row = await directAccessRepository.patchFinding(id, { status: body.status });
  if (!row) {
    return { status: 404, success: false, message: 'Finding not found' };
  }
  return { status: 200, success: true, data: row };
};

directAccessService.listTargets = async () => {
  const rows = await directAccessRepository.listTargetsForUi();
  return { status: 200, success: true, data: rows };
};

directAccessService.listSshAssets = async (query = {}) => {
  const limit = Math.min(500, Number.parseInt(query.limit, 10) || 80);
  const rows = await directAccessRepository.listSshAssets({
    search: query.search,
    limit,
  });
  return { status: 200, success: true, data: rows };
};

directAccessService.listRdpAssets = async (query = {}) => {
  const limit = Math.min(500, Number.parseInt(query.limit, 10) || 80);
  const rows = await directAccessRepository.listRdpAssets({
    search: query.search,
    limit,
  });
  return { status: 200, success: true, data: rows };
};

directAccessService.patchTarget = async (connectionId, body) => {
  const row = await directAccessRepository.patchTarget(connectionId, {
    enabled: body.enabled,
    maintenance: body.maintenance,
    resetCheckpoint: body.resetCheckpoint,
  });
  if (!row) {
    return { status: 404, success: false, message: 'Target not found' };
  }
  const hint = body.resetCheckpoint
    ? `Checkpoint cleared. Next collect reads the last ${directAccessConfig.initialLookbackDays} day(s) of auth logs on that host.`
    : undefined;
  return { status: 200, success: true, data: row, message: hint };
};

directAccessService.collectTarget = async (connectionId) => {
  const key = collectKey(connectionId);
  if (collectInFlight.has(key) || collectInFlight.has('all')) {
    return { status: 409, success: false, message: 'Collect already in progress', data: { busy: true } };
  }
  collectInFlight.add(key);
  try {
    const result = await collectLinuxTargetByConnectionId(connectionId);
    if (!result.ok) {
      return { status: 400, success: false, message: result.error, data: result };
    }
    return { status: 200, success: true, data: result };
  } finally {
    collectInFlight.delete(key);
  }
};

directAccessService.listRuns = async (query = {}) => {
  const limit = Math.min(50, Number.parseInt(query.limit, 10) || 20);
  const rows = await directAccessRepository.listRecentRuns(limit);
  return { status: 200, success: true, data: rows };
};

directAccessService.triggerRun = async (query = {}) => {
  if (collectInFlight.has('all') || collectInFlight.size > 0) {
    return { status: 409, success: false, message: 'Collect already in progress', data: { busy: true } };
  }
  collectInFlight.add('all');
  try {
    const scope = String(query.sourceOs || '').toLowerCase();
    const result = await runDirectAccessCollectorOnce({
      sourceOs: scope === 'linux' || scope === 'windows' ? scope : undefined,
    });
    return { status: 200, success: true, data: result };
  } finally {
    collectInFlight.delete('all');
  }
};

directAccessService.getEvent = async (id) => {
  const row = await directAccessRepository.getLoginEventDetail(id);
  if (!row) {
    return { status: 404, success: false, message: 'Event not found' };
  }
  return { status: 200, success: true, data: enrichEventRowTimes(row) };
};

directAccessService.listEvents = async (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(2000, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const intervalDays = Number.parseInt(String(query.interval || '30d').replace('d', ''), 10) || 30;
  const connectionId = query.connectionId
    ? Number.parseInt(query.connectionId, 10)
    : undefined;
  const result = await directAccessRepository.listLoginEvents({
    page,
    limit,
    outcome: query.outcome,
    connectionId: Number.isFinite(connectionId) ? connectionId : undefined,
    search: query.search,
    sourceIp: query.sourceIp,
    intervalDays,
    sourceOs: query.sourceOs,
  });
  return {
    status: 200,
    success: true,
    data: (result.data || []).map(enrichEventRowTimes),
    pagination: result.pagination,
  };
};

directAccessService.reprocessCorrelation = async (query = {}) => {
  const { reprocessStoredEvents } = await import('../directAccess/correlation/reprocessCorrelation.js');
  const intervalDays = Number.parseInt(String(query.interval || '7d').replace('d', ''), 10) || 7;
  const limit = Math.min(2000, Number.parseInt(query.limit, 10) || 500);
  const data = await reprocessStoredEvents({ intervalDays, limit });
  return { status: 200, success: true, data };
};

export default directAccessService;
