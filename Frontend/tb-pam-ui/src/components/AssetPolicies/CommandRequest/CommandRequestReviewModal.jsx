import { useEffect, useState } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import { Check, X, Pause, History } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, patchApiData } from '../../../utils/api_new';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import {
  statusLabel,
  statusBadgeClass,
  formatRequestDate,
  formatRequestDateTime,
} from '../../../utils/requestAccessUtils';

const DetailRow = ({ label, value }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-1 sm:gap-3 text-sm">
    <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className="text-gray-900 dark:text-gray-100 break-words">{value ?? '—'}</dd>
  </div>
);

const CommandRequestReviewModal = ({
  isOpen,
  onClose,
  request,
  canApprove = false,
  onSuccess,
}) => {
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !request?.id) {
      setComment('');
      setLogs([]);
      return;
    }
    setComment(request.comment || '');
    fetchLogs(request.id);
  }, [isOpen, request?.id]);

  const fetchLogs = async (requestId) => {
    setLogsLoading(true);
    try {
      const res = await getApiData(
        PAM_BACKEND_API.ASSET_REQUEST_LOGS(0, 20, '', String(requestId), '')
      );
      setLogs(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error('Command request workflow logs fetch error:', err);
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const changeStatus = async (newStatus) => {
    if (!request?.id) return;
    if (newStatus === 'rejected' && !comment.trim()) {
      toast.error('Comment is required to reject a request');
      return;
    }

    setLoading(true);
    try {
      const commentText = comment.trim() || null;
      const res = await patchApiData(PAM_BACKEND_API.COMMAND_REQUEST_STATUS(request.id), {
        status: newStatus,
        comment: commentText,
        comments: commentText,
      });
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to update status');
      }
      toast.success(res?.message || 'Request updated');
      onSuccess?.(res?.data);
      onClose();
    } catch (err) {
      console.error('Command request status change error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update request');
    } finally {
      setLoading(false);
    }
  };

  if (!request) return null;

  const showActions = canApprove && ['pending', 'hold', 'rejected'].includes(request.status);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Command request #${request.id} — ${request.asset_name}`}
      size="xl"
    >
      <div className="space-y-5 -mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${statusBadgeClass(request.status)}`}>
            {statusLabel(request.status)}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">
            Priority: {request.priority}
          </span>
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/40 p-4 space-y-3">
          <DetailRow label="Asset" value={`${request.asset_name} (ID: ${request.asset_id})`} />
          <DetailRow label="Requested by" value={request.username} />
          <DetailRow label="Command" value={request.command} />
          <DetailRow label="Type" value={request.type} />
          <DetailRow
            label="Access period"
            value={`${formatRequestDate(request.start_date)} — ${formatRequestDate(request.end_date)}`}
          />
          <DetailRow label="Submitted" value={formatRequestDateTime(request.created_at)} />
          <DetailRow label="Last updated" value={formatRequestDateTime(request.updated_at)} />
          <div>
            <dt className="text-gray-500 dark:text-gray-400 text-sm mb-1">Justification</dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{request.description || '—'}</dd>
          </div>
        </div>

        {showActions && (
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-4">
            <label className="block text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
              Comment
            </label>
            <textarea
              className="w-full min-h-[80px] rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
              placeholder="Add approval notes or rejection reason..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={loading}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary inline-flex items-center gap-2"
                disabled={loading}
                onClick={() => changeStatus('approved')}
              >
                <Check className="h-4 w-4" /> Approve
              </button>
              <button
                type="button"
                className="btn btn-secondary inline-flex items-center gap-2"
                disabled={loading}
                onClick={() => changeStatus('hold')}
              >
                <Pause className="h-4 w-4" /> Hold
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                disabled={loading}
                onClick={() => changeStatus('rejected')}
              >
                <X className="h-4 w-4" /> Reject
              </button>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center gap-2 mb-3">
            <History className="h-4 w-4 text-gray-500" />
            <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-100">Workflow history</h4>
          </div>
          {logsLoading ? (
            <p className="text-sm text-gray-500">Loading workflow logs...</p>
          ) : logs.length === 0 ? (
            <p className="text-sm text-gray-500">No workflow logs found.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-md border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-medium text-gray-900 dark:text-white capitalize">
                      {log.action?.replace(/_/g, ' ')}
                    </span>
                    {log.previous_status != null ? (
                      <span className="text-xs text-gray-500">
                        {statusLabel(log.previous_status)} → {statusLabel(log.new_status)}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-500">{statusLabel(log.new_status)}</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {log.acted_by_username} · {formatRequestDateTime(log.created_at)}
                  </p>
                  {log.comments && (
                    <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">{log.comments}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-gray-200 dark:border-gray-700">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CommandRequestReviewModal;
