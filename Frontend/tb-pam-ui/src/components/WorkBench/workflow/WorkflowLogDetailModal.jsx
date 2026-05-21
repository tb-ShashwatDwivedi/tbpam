import { Modal } from '@tb/cybersio-platform-shared';
import { statusLabel, statusBadgeClass, formatRequestDateTime } from '../../../utils/requestAccessUtils';

const DetailRow = ({ label, value }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] gap-1 sm:gap-2 text-sm py-1.5 border-b border-gray-100 dark:border-gray-800 last:border-0">
    <dt className="text-gray-500 dark:text-gray-400 shrink-0">{label}</dt>
    <dd className="text-gray-900 dark:text-gray-100 break-words">{value ?? '—'}</dd>
  </div>
);

const actionLabel = (action) => {
  if (!action) return '—';
  return String(action).replace(/_/g, ' ');
};

const WorkflowLogDetailModal = ({ isOpen, onClose, log }) => {
  if (!log) return null;

  const statusChange =
    log.previous_status != null ? (
      <div className="flex flex-wrap items-center gap-1">
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(log.previous_status)}`}>
          {statusLabel(log.previous_status)}
        </span>
        <span className="text-gray-400 text-xs">→</span>
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(log.new_status)}`}>
          {statusLabel(log.new_status)}
        </span>
      </div>
    ) : (
      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(log.new_status)}`}>
        {statusLabel(log.new_status)}
      </span>
    );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Workflow log #${log.id}`}
      size="sm"
    >
      <div className="space-y-1 -mt-1">
        <DetailRow label="Request ID" value={`#${log.request_id}`} />
        <DetailRow label="Asset" value={`${log.asset_name || '—'} (ID: ${log.asset_id ?? '—'})`} />
        <DetailRow label="Request type" value={log.request_type} />
        <DetailRow label="Requested by" value={log.request_username} />
        <DetailRow label="Action" value={actionLabel(log.action)} />
        <div className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] gap-1 sm:gap-2 text-sm py-1.5 border-b border-gray-100 dark:border-gray-800">
          <dt className="text-gray-500 dark:text-gray-400 shrink-0">Status</dt>
          <dd>{statusChange}</dd>
        </div>
        <DetailRow label="Acted by" value={log.acted_by_username} />
        <DetailRow label="Role" value={log.acted_by_role} />
        <DetailRow label="When" value={formatRequestDateTime(log.created_at)} />
        <DetailRow label="Comments" value={log.comments} />
      </div>
      <div className="flex justify-end pt-4">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
};

export default WorkflowLogDetailModal;
