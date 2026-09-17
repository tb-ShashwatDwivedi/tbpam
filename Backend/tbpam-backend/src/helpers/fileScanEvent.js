const trimTo = (value, maxLength) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
};

export const normalizeTransferPath = (value) => {
  const path = trimTo(value, 512);
  return path?.replace(/\/{2,}/g, '/') ?? null;
};

export const normalizeTransferDirection = (value) => {
  const direction = String(value || '').trim().toLowerCase();
  if (direction === 'upload' || direction === 'inbound') return 'inbound';
  if (direction === 'download' || direction === 'outbound') return 'outbound';
  return null;
};

export const normalizeTransferStatus = (value) => {
  const status = String(value || '').trim().toLowerCase();
  return ['in_progress', 'completed', 'failed'].includes(status) ? status : null;
};

export const parseFileScanPagination = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
};

export const sanitizeFileScanMetadata = (input = {}) => ({
  fileName: trimTo(input.fileName, 512),
  username: trimTo(input.username, 255),
  sessionId: trimTo(input.sessionId, 255),
  transferId: trimTo(input.transferId, 255),
  connectionId: trimTo(input.connectionId, 255),
  connectionName: trimTo(input.connectionName, 255),
  assetHostname: trimTo(input.assetHostname, 255),
  assetIp: trimTo(input.assetIp, 64),
  source: normalizeTransferPath(input.source),
  destination: normalizeTransferPath(input.destination),
  contentType: trimTo(input.contentType, 128),
  direction: normalizeTransferDirection(input.direction),
});
