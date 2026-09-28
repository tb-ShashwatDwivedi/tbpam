import { Modal, FormTextarea } from '@tb/cybersio-platform-shared';
import { useEffect, useState } from 'react';
import { formatLogTimestamp, getScanResultMeta } from './fileActivityLogConstants';
import { getFailureActionLabel, getMalwareActionLabel } from './scannerConstants';

const Detail = ({ label, value }) => (
  <div className="min-w-0">
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    <p className="mt-0.5 truncate text-sm font-medium text-slate-900 dark:text-white" title={value || '-'}>
      {value || '-'}
    </p>
  </div>
);

const FileReviewModal = ({ isOpen, file, saving, onClose, onSubmit }) => {
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (isOpen) setComment('');
  }, [isOpen, file?.id]);

  const result = getScanResultMeta(file?.scanResult);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Review held file"
      size="lg"
    >
      <p className="-mt-2 mb-4 text-sm text-slate-500 dark:text-slate-400">
        Approving continues the original SFTP transfer if the user session is still open.
        Rejecting discards the held file.
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Detail label="File" value={file?.fileName} />
        {/* <Detail label="Size" value={file?.fileSize} /> */}
        <Detail label="User" value={file?.user} />
        <Detail label="Session" value={file?.sessionId} />
        <Detail label="Source" value={file?.source} />
        <Detail label="Destination" value={file?.destination} />
        <Detail label="Scanner" value={file?.scanner} />
        <Detail
          label="Scan result"
          value={
            [result.label, file?.threat].filter(Boolean).join(' — ')
          }
        />
        <Detail
          label="Hold reason"
          value={file?.reason ? String(file.reason).replace(/_/g, ' ') : '-'}
        />
        <Detail
          label="On malware detected"
          value={getMalwareActionLabel(file?.malwarePolicy) || '-'}
        />
        <Detail
          label="On scan failure"
          value={getFailureActionLabel(file?.failurePolicy) || '-'}
        />
        <Detail
          label="CAPE score"
          value={file?.sandboxScore != null ? String(file.sandboxScore) : '-'}
        />
        <Detail label="Submitted" value={formatLogTimestamp(file?.timestamp)} />
      </div>

      {file?.userMessage ? (
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{file.userMessage}</p>
      ) : null}
{/* 
      <div className="mt-4">
        <FormTextarea
          label="Comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Optional reason for this decision"
          disabled={saving}
        />
      </div> */}

      <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={saving}
          onClick={() => onSubmit?.({ decision: 'reject', comment })}
        >
          {saving ? 'Saving...' : 'Reject'}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving}
          onClick={() => onSubmit?.({ decision: 'approve', comment })}
        >
          {saving ? 'Saving...' : 'Approve'}
        </button>
      </div>
    </Modal>
  );
};

export default FileReviewModal;
