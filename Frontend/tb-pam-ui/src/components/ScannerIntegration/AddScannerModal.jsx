import { useEffect, useMemo, useState } from 'react';
import { Modal, FormInput, FormSelect } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import {
  DEFAULT_SCANNER_FORM,
  FAILURE_ACTION_OPTIONS,
  MALWARE_ACTION_OPTIONS,
  SCANNER_TYPE_OPTIONS,
  STATUS_OPTIONS,
  getScannerTypeLabel,
  validateServerEndpoint,
} from './scannerConstants';

const Field = ({ error, hint, children }) => (
  <div className="space-y-1">
    {children}
    {error ? (
      <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
    ) : hint ? (
      <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
    ) : null}
  </div>
);

const AddScannerModal = ({
  isOpen,
  onClose,
  onSubmit,
  editingScanner = null,
  existingScanners = [],
}) => {
  const isEdit = Boolean(editingScanner?.id);
  const [form, setForm] = useState(DEFAULT_SCANNER_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const usedTypes = useMemo(
    () =>
      new Set(
        existingScanners
          .filter((s) => s.id !== editingScanner?.id)
          .map((s) => s.scannerType)
          .filter(Boolean)
      ),
    [existingScanners, editingScanner?.id]
  );

  const scannerTypeOptions = useMemo(
    () => SCANNER_TYPE_OPTIONS.filter((opt) => !usedTypes.has(opt.value)),
    [usedTypes]
  );

  useEffect(() => {
    if (!isOpen) return;

    if (editingScanner) {
      setForm({
        name: editingScanner.name || '',
        scannerType: editingScanner.scannerType || 'antimalware',
        serverEndpoint: editingScanner.serverEndpoint || '',
        status: editingScanner.status || 'active',
        connectionTimeoutSec: String(editingScanner.connectionTimeoutSec ?? '30'),
        scanTimeoutSec: String(editingScanner.scanTimeoutSec ?? '300'),
        maxFileSizeMb: String(editingScanner.maxFileSizeMb ?? '1024'),
        failureAction: editingScanner.failureAction || 'block',
        malwareAction: editingScanner.malwareAction || 'block',
      });
    } else {
      const defaultType = scannerTypeOptions[0]?.value || DEFAULT_SCANNER_FORM.scannerType;
      setForm({ ...DEFAULT_SCANNER_FORM, scannerType: defaultType });
    }
    setErrors({});
  }, [isOpen, editingScanner, scannerTypeOptions]);

  const updateField = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = 'Scanner name is required';
    if (!form.scannerType) nextErrors.scannerType = 'Scanner type is required';

    const endpointError = validateServerEndpoint(form.serverEndpoint);
    if (endpointError) nextErrors.serverEndpoint = endpointError;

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
        serverEndpoint: form.serverEndpoint.trim().replace(/\/+$/, ''),
        connectionTimeoutSec: Number(form.connectionTimeoutSec),
        scanTimeoutSec: Number(form.scanTimeoutSec),
        maxFileSizeMb: Number(form.maxFileSizeMb),
      });
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save scanner');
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
        Add antimalware and/or sandbox scanners for SFTP transfer inspection.
      </p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field error={errors.name}>
          <FormInput
            label="Scanner Name"
            required
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="e.g. ClamAV - Production"
            disabled={saving}
          />
        </Field>

        <Field
          error={errors.scannerType}
          hint={
            isEdit
              ? 'Scanner type cannot be changed to a type that already exists'
              : usedTypes.size
                ? `${getScannerTypeLabel([...usedTypes][0])} already configured — pick the other type`
                : undefined
          }
        >
          <FormSelect
            label="Scanner Type"
            required
            options={
              isEdit
                ? SCANNER_TYPE_OPTIONS.filter(
                    (opt) =>
                      opt.value === editingScanner.scannerType || !usedTypes.has(opt.value)
                  )
                : scannerTypeOptions
            }
            value={form.scannerType}
            onChange={(e) => updateField('scannerType', e.target.value)}
            disabled={saving || (!isEdit && scannerTypeOptions.length === 0)}
          />
        </Field>

        <div className="md:col-span-2">
          <Field
            error={errors.serverEndpoint}
            hint="Base URL — no /scan or /health path. Example: http://192.168.0.236:8088"
          >
            <FormInput
              label="Server Endpoint"
              required
              value={form.serverEndpoint}
              onChange={(e) => updateField('serverEndpoint', e.target.value)}
              placeholder="http://192.168.0.236:8088"
              disabled={saving}
            />
          </Field>
        </div>

        <Field>
          <FormSelect
            label="Status"
            options={STATUS_OPTIONS}
            value={form.status}
            onChange={(e) => updateField('status', e.target.value)}
            disabled={saving}
          />
        </Field>

        <Field
          hint="When scanner is unavailable (not when malware is found). tbpam-core reads allowed from scan API."
        >
          <FormSelect
            label="On Scan Failure"
            options={FAILURE_ACTION_OPTIONS}
            value={form.failureAction}
            onChange={(e) => updateField('failureAction', e.target.value)}
            disabled={saving}
          />
        </Field>

        <Field hint="When malware is found. tbpam-core follows terminal/allowed/scanStatus from the scan API.">
          <FormSelect
            label="On Malware"
            options={MALWARE_ACTION_OPTIONS}
            value={form.malwareAction}
            onChange={(e) => updateField('malwareAction', e.target.value)}
            disabled={saving}
          />
        </Field>

        <Field error={errors.connectionTimeoutSec}>
          <FormInput
            label="Connection Timeout (sec)"
            type="number"
            value={form.connectionTimeoutSec}
            onChange={(e) => updateField('connectionTimeoutSec', e.target.value)}
            disabled={saving}
            min={1}
            onWheel={(e) => e.target.blur()}
          />
        </Field>

        <Field error={errors.scanTimeoutSec}>
          <FormInput
            label="Scan Timeout (sec)"
            type="number"
            value={form.scanTimeoutSec}
            onChange={(e) => updateField('scanTimeoutSec', e.target.value)}
            disabled={saving}
            min={1}
            onWheel={(e) => e.target.blur()}
          />
        </Field>

        <Field error={errors.maxFileSizeMb} hint="Files larger than this are rejected before scan.">
          <FormInput
            label="Max File Size (MB)"
            type="number"
            value={form.maxFileSizeMb}
            onChange={(e) => updateField('maxFileSizeMb', e.target.value)}
            disabled={saving}
            min={1}
            onWheel={(e) => e.target.blur()}
          />
        </Field>
      </div>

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
