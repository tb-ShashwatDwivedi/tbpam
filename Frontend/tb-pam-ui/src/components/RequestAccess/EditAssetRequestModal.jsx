import { useEffect, useState } from 'react';
import { Modal, FormInput, FormSelect, FormTextarea } from '@tb/cybersio-platform-shared';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { putApiData } from '../../utils/api_new';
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

const EditAssetRequestModal = ({ isOpen, onClose, request, onSuccess }) => {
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

  useEffect(() => {
    if (!isOpen || !request) return;
    let startDate = toDateInputValue(request.start_date);
    let endDate = toDateInputValue(request.end_date);
    if (startDate && startDate < todayMin) startDate = todayMin;
    if (endDate && endDate < todayMin) endDate = todayMin;
    if (startDate && endDate && endDate < startDate) {
      endDate = startDate;
    }
    setFormData({
      description: request.description || '',
      start_date: startDate,
      end_date: endDate,
      priority: request.priority || 'medium',
      comment: request.comment || '',
    });
    setErrors({});
  }, [isOpen, request?.id]);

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
    if (!request?.id) return;
    if (!validate()) return;

    setLoading(true);
    try {
      const nextStatus = request.status === 'rejected' ? 'pending' : request.status;
      const payload = {
        asset_id: String(request.asset_id),
        asset_name: request.asset_name,
        description: formData.description.trim(),
        start_date: dateInputToStartISO(formData.start_date),
        end_date: dateInputToEndISO(formData.end_date),
        priority: formData.priority,
        status: nextStatus,
        type: request.type || 'Asset',
        comment: formData.comment?.trim() || null,
      };

      const res = await putApiData(PAM_BACKEND_API.ASSET_REQUEST_BY_ID(request.id), payload);
      if (res?.success === false) {
        throw new Error(res?.message || 'Failed to update request');
      }
      toast.success(res?.message || 'Request updated successfully');
      onSuccess?.(res?.data);
      onClose();
    } catch (err) {
      console.error('Update asset request error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update request');
    } finally {
      setLoading(false);
    }
  };

  if (!request) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Edit request #${request.id}`} size="lg">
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
          disabled={loading}
          rows={4}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormInput
            label="Start date"
            type="date"
            min={todayMin}
            value={formData.start_date}
            onChange={(e) => handleChange('start_date', e.target.value)}
            error={errors.start_date || ''}
            required
            disabled={loading}
          />
          <FormInput
            label="End date"
            type="date"
            min={formData.start_date && formData.start_date >= todayMin ? formData.start_date : todayMin}
            value={formData.end_date}
            onChange={(e) => handleChange('end_date', e.target.value)}
            error={errors.end_date || ''}
            required
            disabled={loading}
          />
        </div>

        <FormSelect
          label="Priority"
          options={PRIORITY_OPTIONS}
          value={formData.priority}
          onChange={(e) => handleChange('priority', e.target.value)}
          disabled={loading}
        />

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
            disabled={loading}
          >
            <Save className="h-4 w-4" />
            {loading ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default EditAssetRequestModal;
