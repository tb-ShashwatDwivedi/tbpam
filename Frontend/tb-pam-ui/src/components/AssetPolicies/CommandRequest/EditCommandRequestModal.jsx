import { useEffect, useState } from 'react';
import { Modal, FormSelect, FormTextarea } from '@tb/cybersio-platform-shared';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, putApiData, patchApiData } from '../../../utils/api_new';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';
import { isSameApprovedCommandText } from '../../../utils/commandRequestUtils';

const PRIORITY_OPTIONS = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
];

const EditCommandRequestModal = ({ isOpen, onClose, request, onSuccess }) => {
  const [formData, setFormData] = useState({
    description: '',
    priority: 'medium',
    command: '',
    comment: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [restrictionLoading, setRestrictionLoading] = useState(false);
  const [commandRestricted, setCommandRestricted] = useState(null);
  const [commandAlreadyApproved, setCommandAlreadyApproved] = useState(false);
  const [commandRedundantOnRequest, setCommandRedundantOnRequest] = useState(false);

  useEffect(() => {
    if (!isOpen || !request) return;
    setFormData({
      description: request.description || '',
      priority: request.priority || 'medium',
      command: request.command || '',
      comment: request.comment || '',
    });
    setErrors({});
    setCommandRestricted(null);
    setCommandAlreadyApproved(false);
    setCommandRedundantOnRequest(false);
  }, [isOpen, request?.id]);

  useEffect(() => {
    if (!isOpen || !request?.asset_id || !formData.command?.trim()) {
      setCommandRestricted(null);
      setCommandAlreadyApproved(false);
      setCommandRedundantOnRequest(false);
      setRestrictionLoading(false);
      return;
    }

    const redundantOnThisRequest =
      request.status === 'approved' &&
      isSameApprovedCommandText(formData.command, request.command);
    setCommandRedundantOnRequest(redundantOnThisRequest);

    let cancelled = false;
    const timer = setTimeout(async () => {
      setRestrictionLoading(true);
      try {
        const res = await getApiData(PAM_BACKEND_API.COMMAND_REQUEST_RESTRICTION_CHECK, {
          asset_id: String(request.asset_id),
          command: formData.command.trim(),
          exclude_request_id: String(request.id),
        });
        if (!cancelled) {
          setCommandRestricted(Boolean(res?.data?.restricted));
          setCommandAlreadyApproved(Boolean(res?.data?.already_approved));
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Command restriction check error:', err);
          setCommandRestricted(null);
        }
      } finally {
        if (!cancelled) setRestrictionLoading(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, request?.asset_id, formData.command]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validate = () => {
    const next = {};
    if (!formData.description?.trim()) {
      next.description = 'Business justification is required';
    }
    if (!formData.command?.trim()) {
      next.command = 'Command is required';
    } else if (commandAlreadyApproved) {
      next.command = 'This command is already approved for this asset.';
    } else if (commandRedundantOnRequest && !hasMetaChanges()) {
      next.command = 'This command is already approved for this asset.';
    } else if (commandRestricted === false) {
      next.command = 'This command is not restricted for you on this asset.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const hasMetaChanges = () =>
    formData.description.trim() !== (request.description || '').trim() ||
    formData.priority !== (request.priority || 'medium') ||
    (formData.comment?.trim() || '') !== (request.comment?.trim() || '');

  const handleSubmit = async () => {
    if (!request?.id) return;

    if (
      request.status === 'approved' &&
      isSameApprovedCommandText(formData.command, request.command) &&
      !hasMetaChanges()
    ) {
      toast.success('This command is already approved for this asset');
      onClose();
      return;
    }

    if (!validate()) return;

    setLoading(true);
    try {
      const checkRes = await getApiData(PAM_BACKEND_API.COMMAND_REQUEST_RESTRICTION_CHECK, {
        asset_id: String(request.asset_id),
        command: formData.command.trim(),
        exclude_request_id: String(request.id),
      });
      if (checkRes?.data?.already_approved) {
        setCommandAlreadyApproved(true);
        setErrors((prev) => ({
          ...prev,
          command: 'This command is already approved for this asset.',
        }));
        toast.error('This command is already approved for this asset.');
        return;
      }
      if (!checkRes?.data?.restricted) {
        const message =
          checkRes?.message ||
          'This command is not restricted for you on this asset.';
        setCommandRestricted(false);
        setErrors((prev) => ({ ...prev, command: message }));
        toast.error(message);
        return;
      }

      const payload = {
        asset_id: String(request.asset_id),
        asset_name: request.asset_name,
        description: formData.description.trim(),
        command: formData.command.trim(),
        priority: formData.priority,
        comment: formData.comment?.trim() || null,
      };

      const res = await putApiData(PAM_BACKEND_API.COMMAND_REQUEST_EDIT(request.id), payload);
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to update request');
      }
      if (/already approved/i.test(res?.message || '')) {
        toast.success(res.message);
        onSuccess?.(res?.data);
        onClose();
        return;
      }

      if (request.status === 'rejected') {
        const statusRes = await patchApiData(PAM_BACKEND_API.COMMAND_REQUEST_STATUS(request.id), {
          status: 'pending',
          comment: formData.comment?.trim() || null,
          comments: formData.comment?.trim() || null,
        });
        if (statusRes?.success === false) {
          throw new Error(statusRes?.message || 'Request saved but failed to resubmit');
        }
      }

      toast.success(res?.message || 'Command request updated successfully');
      onSuccess?.(res?.data);
      onClose();
    } catch (err) {
      console.error('Update command request error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update request');
    } finally {
      setLoading(false);
    }
  };

  if (!request) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Edit command request #${request.id}`} size="lg">
      <div className="space-y-5 -mt-2">
        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">Asset</p>
          <p className="font-semibold text-gray-900 dark:text-white">{request.asset_name}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">ID: {request.asset_id}</p>
        </div>

        <FormTextarea
          label="Business justification"
          value={formData.description}
          onChange={(e) => handleChange('description', e.target.value)}
          error={errors.description || ''}
          required
          placeholder="Explain why you need access to this asset..."
          disabled={loading}
          rows={4}
        />

        <FormSelect
          label="Priority"
          options={PRIORITY_OPTIONS}
          value={formData.priority}
          onChange={(e) => handleChange('priority', e.target.value)}
          disabled={loading}
        />

        <FormTextarea
          label="Command"
          value={formData.command}
          onChange={(e) => handleChange('command', e.target.value)}
          error={errors.command || ''}
          required
          placeholder="Enter the command to be executed..."
          disabled={loading}
          rows={2}
        />

        {(commandAlreadyApproved || commandRedundantOnRequest) && formData.command?.trim() && (
          <div className="rounded-lg bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-900 dark:text-green-200">
            This command is already approved for this asset.
            {commandRedundantOnRequest && hasMetaChanges()
              ? ' You can still save changes to justification or comments.'
              : ' You cannot add it again.'}
          </div>
        )}

        <FormTextarea
          label="Additional comment (optional)"
          value={formData.comment}
          onChange={(e) => handleChange('comment', e.target.value)}
          disabled={loading}
          rows={2}
        />

        {request.status === 'rejected' && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            Saving will resubmit this request as pending for approval.
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
          <button type="button" className="btn btn-secondary flex-1" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary flex-1 inline-flex items-center justify-center gap-2"
            onClick={handleSubmit}
            disabled={
              loading ||
              restrictionLoading ||
              commandRestricted === false ||
              commandAlreadyApproved ||
              (commandRedundantOnRequest && !hasMetaChanges())
            }
          >
            <Save className="h-4 w-4" />
            {loading ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default EditCommandRequestModal;
