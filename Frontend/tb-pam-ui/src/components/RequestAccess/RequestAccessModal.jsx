import { useEffect, useState } from 'react';
import { Modal, FormInput, FormSelect, FormTextarea } from '@tb/cybersio-platform-shared';
import { Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApiData, postApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import {
  getTodayDateInputMin,
  toDateInputValue,
  validateRequestAccessDates,
  dateInputToStartISO,
  dateInputToEndISO,
} from '../../utils/requestAccessUtils';

const PRIORITY_OPTIONS = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
];

const RequestAccessModal = ({ isOpen, onClose, asset, onSuccess }) => {
  const todayMin = getTodayDateInputMin();
  const [formData, setFormData] = useState({
    description: '',
    start_date: '',
    end_date: '',
    priority: 'medium',
    comment: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [accessCheckLoading, setAccessCheckLoading] = useState(false);
  const [alreadyHasAccess, setAlreadyHasAccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const today = new Date();
    const nextMonth = new Date(today);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    setFormData({
      description: '',
      start_date: toDateInputValue(today),
      end_date: toDateInputValue(nextMonth),
      priority: 'medium',
      comment: '',
    });
    setErrors({});
    setAlreadyHasAccess(false);

    if (!asset?.identifier) return;

    let cancelled = false;
    const verifyAccess = async () => {
      setAccessCheckLoading(true);
      try {
        const res = await getApiData(
          PAM_BACKEND_API.ASSET_REQUEST_ACCESS_CHECK(asset.identifier)
        );
        if (!cancelled && res?.data?.allowed) {
          setAlreadyHasAccess(true);
        }
      } catch (err) {
        console.error('Request access modal access check error:', err);
      } finally {
        if (!cancelled) setAccessCheckLoading(false);
      }
    };

    verifyAccess();
    return () => {
      cancelled = true;
    };
  }, [isOpen, asset?.identifier]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const validate = () => {
    const next = {};
    if (!formData.description?.trim()) {
      next.description = 'Business justification is required';
    }
    Object.assign(next, validateRequestAccessDates(formData.start_date, formData.end_date));
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!asset?.identifier) {
      toast.error('No asset selected');
      return;
    }
    if (alreadyHasAccess) {
      toast.error('You already have access to this asset. You cannot submit another request.');
      return;
    }
    if (!validate()) return;

    setLoading(true);
    try {
      const accessRes = await getApiData(
        PAM_BACKEND_API.ASSET_REQUEST_ACCESS_CHECK(asset.identifier)
      );
      if (accessRes?.data?.allowed) {
        setAlreadyHasAccess(true);
        toast.error('You already have access to this asset. You cannot submit another request.');
        return;
      }

      const payload = {
        asset_id: String(asset.identifier),
        asset_name: asset.name,
        description: formData.description.trim(),
        start_date: dateInputToStartISO(formData.start_date),
        end_date: dateInputToEndISO(formData.end_date),
        priority: formData.priority,
        status: 'pending',
        type: 'Asset',
        comment: formData.comment?.trim() || null,
      };

      const res = await postApiData(PAM_BACKEND_API.ASSET_REQUESTS, payload);
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to submit request');
      }
      toast.success(res?.message || 'Access request submitted successfully');
      onSuccess?.(res?.data);
      onClose();
    } catch (err) {
      console.error('Request access submit error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to submit request');
    } finally {
      setLoading(false);
    }
  };

  if (!asset) return null;

  const initials = (asset.name || 'A').slice(0, 2).toUpperCase();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Request Access" size="lg">
      <div className="space-y-5 -mt-2">
        <div className="flex items-center gap-3 pb-1">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            {initials}
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Application</p>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">{asset.name}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Protocol: {String(asset.protocol || "—").toUpperCase()} · ID: {asset.identifier}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-4">
          <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">Asset</p>
          <p className="font-semibold text-gray-900 dark:text-white">{asset.name}</p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Remote access connection ({asset.protocol || "ssh"})
          </p>
        </div>

        <FormTextarea
          label="Business justification"
          value={formData.description}
          onChange={(e) => handleChange("description", e.target.value)}
          error={errors.description || ""}
          required
          placeholder="Explain why you need access to this asset..."
          disabled={loading || alreadyHasAccess}
          rows={4}
        />

        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            label="Start date"
            type="date"
            min={todayMin}
            value={formData.start_date}
            onChange={(e) => handleChange("start_date", e.target.value)}
            error={errors.start_date || ""}
            required
            disabled={loading || alreadyHasAccess}
          />
          <FormInput
            label="End date"
            type="date"
            min={formData.start_date && formData.start_date >= todayMin ? formData.start_date : todayMin}
            value={formData.end_date}
            onChange={(e) => handleChange("end_date", e.target.value)}
            error={errors.end_date || ""}
            required
            disabled={loading || alreadyHasAccess}
          />
        </div>

        <FormSelect
          label="Priority"
          options={PRIORITY_OPTIONS}
          value={formData.priority}
          onChange={(e) => handleChange("priority", e.target.value)}
          disabled={loading || alreadyHasAccess}
        />

        <FormTextarea
          label="Additional comment (optional)"
          value={formData.comment}
          onChange={(e) => handleChange("comment", e.target.value)}
          placeholder="Any extra notes for approvers..."
          disabled={loading || alreadyHasAccess}
          rows={2}
        />

        <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-4 py-3 text-sm text-blue-800 dark:text-blue-200">
          Your request will be sent for approval. Access is granted for the selected date range after approval.
        </div>

        {accessCheckLoading && (
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
            Checking your current access for this asset...
          </div>
        )}

        {!accessCheckLoading && alreadyHasAccess && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            You already have access to this asset. You cannot submit another request.
          </div>
        )}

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
            disabled={loading || accessCheckLoading || alreadyHasAccess}
          >
            <Send className="h-4 w-4" />
            {loading ? "Submitting..." : "Submit Request"}
          </button>
        </div>

      </div>
    </Modal>
  );
};

export default RequestAccessModal;
