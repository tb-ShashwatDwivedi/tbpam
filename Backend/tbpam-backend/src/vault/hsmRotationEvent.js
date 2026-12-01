import { query } from '../config/db.js';

/** HSM dashboard reads notification_events (event_type=hsm_events, message like Password rotation%). */
export const logHsmPasswordRotation = async ({
  ip,
  username,
  success,
  detail = '',
  connectionId,
  source = 'vault_broker',
  escrowOk,
}) => {
  const host = String(ip || '').trim();
  if (!host) return;

  const message = success
    ? `Password rotation successful for ${host}${username ? ` (user ${username})` : ''}`
    : `Password rotation failure for ${host}: ${detail || 'unknown error'}`;

  const context = {
    ip: host,
    username: username || null,
    success: Boolean(success),
    connection_id: connectionId ?? null,
    source,
    detail: detail || null,
    escrow_ok: escrowOk ?? null,
  };

  await query(
    `INSERT INTO notification_events (event_type, message, context)
     VALUES ($1, $2, $3)`,
    ['hsm_events', message, JSON.stringify(context)],
    { isWrite: true },
  ).catch((err) => {
    console.error('[hsmRotationEvent] notification_events insert failed:', err.message);
  });
};