import { directAccessConfig } from '../config/directAccessConfig.js';
import { notificationService } from '../../services/notificationService.js';

export const directAccessAlerter = {};

directAccessAlerter.notifyFinding = async (finding, event) => {
  try {
    await notificationService.triggerNotification(
      directAccessConfig.notificationEventType,
      {
        finding_id: finding.id,
        finding_type: finding.finding_type,
        severity: finding.severity,
        hostname: finding.hostname,
        username: finding.username,
        source_ip: finding.source_client_ip,
        connection_id: finding.connection_id,
        reason: finding.reason_code,
        detail: finding.reason_detail,
        event_time: event?.event_time,
      },
    );
  } catch (err) {
    console.error('[DirectAccess] notification failed:', err.message);
  }
};

export default directAccessAlerter;
