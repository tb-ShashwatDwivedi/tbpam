import { useEffect, useMemo, useState } from 'react';
import { Modal, FormInput, FormSelect } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import {
  AUTH_OPTIONS,
  DEFAULT_SCANNER_FORM,
  FAILURE_ACTION_OPTIONS,
  SCANNER_ENDPOINTS_BY_TYPE,
  SCANNER_TYPE_OPTIONS,
  STATUS_OPTIONS,
} from './scannerConstants';

const AddScannerModal = ({ isOpen, onClose, onSubmit, editingScanner = null }) => {
  const isEdit = Boolean(editingScanner?.id);
  const [form, setForm] = useState(DEFAULT_SCANNER_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const endpointOptions = useMemo(
    () => SCANNER_ENDPOINTS_BY_TYPE[form.scannerType] || [],
    [form.scannerType]
  );

  useEffect(() => {
    if (!isOpen) return;

    if (editingScanner) {
      setForm({
        name: editingScanner.name || '',
        scannerType: editingScanner.scannerType || 'antivirus',
        endpoint: editingScanner.endpoint || '',
        port: String(editingScanner.port ?? '443'),
        authentication: editingScanner.authentication || 'api_key',
        status: editingScanner.status || 'active',
        connectionTimeoutSec: String(editingScanner.connectionTimeoutSec ?? '30'),
        scanTimeoutSec: String(editingScanner.scanTimeoutSec ?? '300'),
        maxFileSizeMb: String(editingScanner.maxFileSizeMb ?? '1024'),
        failureAction: editingScanner.failureAction || 'block',
        tlsEnabled: Boolean(editingScanner.tlsEnabled),
      });
    } else {
      const type = DEFAULT_SCANNER_FORM.scannerType;
      const endpoints = SCANNER_ENDPOINTS_BY_TYPE[type] || [];
      setForm({
        ...DEFAULT_SCANNER_FORM,
        endpoint: endpoints[0]?.value || '',
      });
    }
    setErrors({});
  }, [isOpen, editingScanner]);

  const updateField = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'scannerType') {
        const endpoints = SCANNER_ENDPOINTS_BY_TYPE[value] || [];
        next.endpoint = endpoints.some((opt) => opt.value === prev.endpoint)
          ? prev.endpoint
          : endpoints[0]?.value || '';
      }
      return next;
    });
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Scanner name is required';
    if (!form.scannerType) nextErrors.scannerType = 'Scanner type is required';
    if (!form.endpoint) nextErrors.endpoint = 'Server / endpoint is required';

    const port = Number(form.port);
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      nextErrors.port = 'Enter a valid port (1–65535)';
    }

    ['connectionTimeoutSec', 'scanTimeoutSec', 'maxFileSizeMb'].forEach((field) => {
      const num = Number(form[field]);
      if (!Number.isFinite(num) || num <= 0) {
        nextErrors[field] = 'Enter a positive number';
      }
    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setSaving(true);
    try {
      await onSubmit?.({
        ...form,
        port: Number(form.port),
        connectionTimeoutSec: Number(form.connectionTimeoutSec),
        scanTimeoutSec: Number(form.scanTimeoutSec),
        maxFileSizeMb: Number(form.maxFileSizeMb),
      });
      onClose?.();
    } catch (err) {
      toast.error(err?.message || 'Failed to save scanner');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Scanner' : 'Add Scanner'}
      size="lg"
    >
      <p className="-mt-2 mb-5 text-sm text-slate-500 dark:text-slate-400">
        Configure integration with enterprise malware scanning solution
      </p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormInput
          label="Scanner Name"
          required
          value={form.name}
          onChange={(e) => updateField('name', e.target.value)}
          placeholder="e.g. Enterprise AV - ClamAV Pro"
          disabled={saving}
        />
        <FormSelect
          label="Scanner Type"
          required
          options={SCANNER_TYPE_OPTIONS}
          value={form.scannerType}
          onChange={(e) => updateField('scannerType', e.target.value)}
          disabled={saving}
        />
        {errors.name ? <p className="text-sm text-red-600 md:col-span-1">{errors.name}</p> : null}
        {errors.scannerType ? (
          <p className="text-sm text-red-600 md:col-span-1">{errors.scannerType}</p>
        ) : null}

        <FormSelect
          label="Server / Endpoint"
          required
          options={endpointOptions}
          value={form.endpoint}
          onChange={(e) => updateField('endpoint', e.target.value)}
          placeholder={
            endpointOptions.length ? 'Select endpoint' : 'No endpoints for this type'
          }
          disabled={saving || endpointOptions.length === 0}
        />
        <FormInput
          label="Port"
          type="number"
          value={form.port}
          onChange={(e) => updateField('port', e.target.value)}
          disabled={saving}
          min={1}
          max={65535}
          onWheel={(e) => e.target.blur()}
        />
        {errors.endpoint ? (
          <p className="text-sm text-red-600 md:col-span-1">{errors.endpoint}</p>
        ) : null}
        {errors.port ? <p className="text-sm text-red-600 md:col-span-1">{errors.port}</p> : null}

        <FormSelect
          label="Authentication"
          options={AUTH_OPTIONS}
          value={form.authentication}
          onChange={(e) => updateField('authentication', e.target.value)}
          disabled={saving}
        />
        <FormSelect
          label="Status"
          options={STATUS_OPTIONS}
          value={form.status}
          onChange={(e) => updateField('status', e.target.value)}
          disabled={saving}
        />

        <FormInput
          label="Connection Timeout (sec)"
          type="number"
          value={form.connectionTimeoutSec}
          onChange={(e) => updateField('connectionTimeoutSec', e.target.value)}
          disabled={saving}
          min={1}
          onWheel={(e) => e.target.blur()}
        />
        <FormInput
          label="Scan Timeout (sec)"
          type="number"
          value={form.scanTimeoutSec}
          onChange={(e) => updateField('scanTimeoutSec', e.target.value)}
          disabled={saving}
          min={1}
          onWheel={(e) => e.target.blur()}
        />
        {errors.connectionTimeoutSec ? (
          <p className="text-sm text-red-600 md:col-span-1">{errors.connectionTimeoutSec}</p>
        ) : null}
        {errors.scanTimeoutSec ? (
          <p className="text-sm text-red-600 md:col-span-1">{errors.scanTimeoutSec}</p>
        ) : null}

        <FormInput
          label="Max File Size (MB)"
          type="number"
          value={form.maxFileSizeMb}
          onChange={(e) => updateField('maxFileSizeMb', e.target.value)}
          disabled={saving}
          min={1}
          onWheel={(e) => e.target.blur()}
        />
        <FormSelect
          label="Failure Action"
          options={FAILURE_ACTION_OPTIONS}
          value={form.failureAction}
          onChange={(e) => updateField('failureAction', e.target.value)}
          disabled={saving}
        />
        {errors.maxFileSizeMb ? (
          <p className="text-sm text-red-600 md:col-span-1">{errors.maxFileSizeMb}</p>
        ) : null}
      </div>

      <label className="mt-5 flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={form.tlsEnabled}
          onChange={(e) => updateField('tlsEnabled', e.target.checked)}
          disabled={saving}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        Enable TLS for secure scanner communication
      </label>

      <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
          {saving ? 'Saving...' : isEdit ? 'Update Scanner' : 'Add Scanner'}
        </button>
      </div>
    </Modal>
  );
};

export default AddScannerModal;
