import { useEffect, useState } from 'react';
import { Modal, FormSelect, FormTextarea } from '@tb/cybersio-platform-shared';
import { Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, postApiData } from '../../../utils/api_new';
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api';

const PRIORITY_OPTIONS = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
];

const CommandRequestModal = ({ isOpen, onClose, asset, onSuccess }) => {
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
  const [restrictionMessage, setRestrictionMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      description: '',
      priority: 'medium',
      command: '',
      comment: '',
    });
    setErrors({});
    setCommandRestricted(null);
    setCommandAlreadyApproved(false);
    setRestrictionMessage('');
  }, [isOpen, asset?.identifier]);

  useEffect(() => {
    if (!isOpen || !asset?.identifier || !formData.command?.trim()) {
      setCommandRestricted(null);
      setCommandAlreadyApproved(false);
      setRestrictionMessage('');
      setRestrictionLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setRestrictionLoading(true);
      try {
        const res = await getApiData(PAM_BACKEND_API.COMMAND_REQUEST_RESTRICTION_CHECK, {
          asset_id: String(asset.identifier),
          command: formData.command.trim(),
        });
        if (cancelled) return;
        const restricted = Boolean(res?.data?.restricted);
        const alreadyApproved = Boolean(res?.data?.already_approved);
        setCommandRestricted(restricted);
        setCommandAlreadyApproved(alreadyApproved);
        setRestrictionMessage(
          restricted
            ? ''
            : res?.message ||
                'This command is not restricted for you on this asset. Request only blocked commands.'
        );
      } catch (err) {
        if (!cancelled) {
          console.error('Command restriction check error:', err);
          setCommandRestricted(null);
          setRestrictionMessage('');
        }
      } finally {
        if (!cancelled) setRestrictionLoading(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, asset?.identifier, formData.command]);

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
    } else if (commandRestricted === false) {
      next.command =
        restrictionMessage ||
        'This command is not restricted for you on this asset.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!asset?.identifier) {
      toast.error('No asset selected');
      return;
    }
    if (!validate()) return;

    setLoading(true);
    try {
      const checkRes = await getApiData(PAM_BACKEND_API.COMMAND_REQUEST_RESTRICTION_CHECK, {
        asset_id: String(asset.identifier),
        command: formData.command.trim(),
      });
      if (!checkRes?.data?.restricted) {
        const message =
          checkRes?.message ||
          'This command is not restricted for you on this asset. You cannot submit this request.';
        setCommandRestricted(false);
        setRestrictionMessage(message);
        setErrors((prev) => ({ ...prev, command: message }));
        toast.error(message);
        return;
      }

      const payload = {
        asset_id: String(asset.identifier),
        asset_name: asset.name,
        description: formData.description.trim(),
        priority: formData.priority,
        status: 'pending',
        type: 'Command',
        command: formData.command.trim(),
      };

      const res = await postApiData(PAM_BACKEND_API.CREATE_ASSET_REQUESTS_COMMAND, payload);
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to submit request');
      }
      toast.success(res?.message || 'Command request submitted successfully');
      onSuccess?.(res?.data);
      onClose();
    } catch (err) {
      console.error('Command request submit error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to submit request');
    } finally {
      setLoading(false);
    }
  };

  if (!asset) return null;

  const initials = (asset.name || 'A').slice(0, 2).toUpperCase();
  const submitDisabled =
    loading || restrictionLoading || commandRestricted === false || commandAlreadyApproved;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Request Command Access" size="lg">
      <div className="space-y-5 -mt-2">
        <div className="flex items-center gap-3 pb-1">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            {initials}
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Application</p>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">{asset.name}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Protocol: {String(asset.protocol || '—').toUpperCase()} · ID: {asset.identifier}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">Asset</p>
          <p className="font-semibold text-gray-900 dark:text-white">{asset.name}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Remote access connection ({asset.protocol || 'ssh'})
          </p>
        </div>

        <FormTextarea
          label="Business justification"
          value={formData.description}
          onChange={(e) => handleChange('description', e.target.value)}
          error={errors.description || ''}
          required
          placeholder="Explain why you need to run this command..."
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
          placeholder="Enter the exact restricted command (must match policy)..."
          disabled={loading}
          rows={2}
        />

        {restrictionLoading && formData.command?.trim() && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Checking whether this command is restricted for you...
          </p>
        )}

        {!restrictionLoading && commandRestricted === false && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            {restrictionMessage}
          </div>
        )}

        {!restrictionLoading && commandAlreadyApproved && formData.command?.trim() && (
          <div className="rounded-lg bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-900 dark:text-green-200">
            This command is already approved for this asset. You do not need to submit another request.
          </div>
        )}

        {!restrictionLoading &&
          commandRestricted === true &&
          !commandAlreadyApproved &&
          formData.command?.trim() && (
          <div className="rounded-lg bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-900 dark:text-green-200">
            This command is restricted for you on this asset. You may submit a request for approval.
          </div>
        )}

        <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
          Command requests are only for commands blocked by Commands ACL policy. The command must match exactly.
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            className="btn btn-secondary flex-1"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary flex-1 inline-flex items-center justify-center gap-2"
            onClick={handleSubmit}
            disabled={submitDisabled}
          >
            <Send className="h-4 w-4" />
            {loading ? 'Submitting...' : 'Submit Request'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CommandRequestModal;
