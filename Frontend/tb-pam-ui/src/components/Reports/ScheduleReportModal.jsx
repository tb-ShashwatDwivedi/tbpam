import { useState, useEffect } from 'react';
import { X, Calendar, Mail, Plus, Trash2, Clock } from 'lucide-react';
import {
  FormInput,
} from "@tb/cybersio-platform-shared";
import { validateRecipients } from "../../utils/reportRecipients";
const REPORT_TYPES = [
  'Audit Report',  'Session Activity',
  'Password Rotation',
];

const FREQUENCIES = [
  { value: 'Daily', label: 'Daily', hint: 'Runs every day at a specified time' },
  { value: 'Weekly', label: 'Weekly', hint: 'Runs once a week on a chosen day' },
  { value: 'Monthly', label: 'Monthly', hint: 'Runs on a chosen day each month' },
];

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const normalizeTimeForInput = (value) => {
  if (!value) return '08:00';
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '08:00';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
};

const inputCls = 'w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const labelCls = 'block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 uppercase tracking-wide';

const ScheduleReportModal = ({ reportType, schedule, onClose, onSave }) => {
  const isEdit = !!schedule;

  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [format, setFormat] = useState('PDF');
  const [frequency, setFrequency] = useState('Weekly');
  const [runTime, setRunTime] = useState('08:00');
  const [dayOfWeek, setDayOfWeek] = useState('Monday');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [recipients, setRecipients] = useState(['']);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEdit) {
      setName(schedule.name || '');
      setType(schedule.type || '');
      setFormat(schedule.format || 'PDF');
      setFrequency(schedule.frequency || 'Weekly');
      setRunTime(normalizeTimeForInput(schedule.run_time ?? schedule.runTime));
      setDayOfWeek(schedule.day_of_week ?? schedule.dayOfWeek ?? 'Monday');
      setDayOfMonth(String(schedule.day_of_month ?? schedule.dayOfMonth ?? '1'));
      const rawRecipients = schedule.recipients;
      const recipientList = Array.isArray(rawRecipients)
        ? rawRecipients
        : typeof rawRecipients === 'string'
          ? (() => {
              try {
                const parsed = JSON.parse(rawRecipients);
                return Array.isArray(parsed) ? parsed : [];
              } catch {
                return [];
              }
            })()
          : [];
      setRecipients(recipientList.length ? recipientList : ['']);
    } else if (reportType) {
      setType(reportType.title || '');
      setName(`${reportType.title} — ${frequency}`);
    }
    setError('');
  }, [isEdit, schedule?.id, reportType?.title]);

  useEffect(() => {
    if (!isEdit && type) {
      setName(`${type} — ${frequency}`);
    }
  }, [type, frequency]);

  const addRecipient = () => setRecipients(prev => [...prev, '']);
  const removeRecipient = (i) => {
    setError('');
    setRecipients(prev => prev.filter((_, idx) => idx !== i));
  };
  const updateRecipient = (i, val) => {
    setError('');
    setRecipients(prev => prev.map((r, idx) => idx === i ? val : r));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const { valid, message, recipients: filled } = validateRecipients(recipients);
    if (!valid) {
      setError(message);
      return;
    }
    setError('');

    onSave({
      name,
      type,
      format,
      frequency,
      runTime,
      dayOfWeek: frequency === 'Weekly' ? dayOfWeek : undefined,
      dayOfMonth: frequency === 'Monthly' ? dayOfMonth : undefined,
      recipients: filled,
    });

  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center">
              <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white">
                {isEdit ? 'Edit Scheduled Report' : 'Schedule Report'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {isEdit ? 'Update schedule, frequency, and distribution' : 'Set up automatic report generation with email delivery'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

          {/* Report Name */}
          <div>
            <FormInput
              label="Report Name"
              required
              value={name}
              placeholder="e.g. Weekly Audit Summary"
              onChange={e => setName(e.target.value)}
              className={inputCls}
            />
          </div>

          {/* Type + Format */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Report Type</label>
              <select required className={inputCls} value={type} onChange={e => setType(e.target.value)}>
                <option value="">Select type...</option>
                {REPORT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Output Format</label>
              <select className={inputCls} value={format} onChange={e => setFormat(e.target.value)}>
                <option value="PDF">PDF</option>
                <option value="CSV">CSV</option>
                <option value="XLSX">XLSX</option>
              </select>
            </div>
          </div>

          {/* Frequency */}
          <div>
            <label className={labelCls}>Frequency</label>
            <div className="grid grid-cols-3 gap-2">
              {FREQUENCIES.map(f => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFrequency(f.value)}
                  className={`flex flex-col items-center gap-1 px-3 py-3 rounded-lg border text-sm font-medium transition-colors ${frequency === f.value
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                    }`}
                >
                  <Clock className="w-4 h-4" />
                  {f.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-1.5">
              {FREQUENCIES.find(f => f.value === frequency)?.hint}
            </p>
          </div>

          {/* Schedule Time */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Run Time</label>
              <input
                type="time"
                value={runTime}
                onChange={e => setRunTime(e.target.value)}
                className={inputCls}
              />
            </div>
            {frequency === 'Weekly' && (
              <div>
                <label className={labelCls}>Day of Week</label>
                <select className={inputCls} value={dayOfWeek} onChange={e => setDayOfWeek(e.target.value)}>
                  {DAYS_OF_WEEK.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}
            {frequency === 'Monthly' && (
              <div>
                <label className={labelCls}>Day of Month</label>
                <select className={inputCls} value={dayOfMonth} onChange={e => setDayOfMonth(e.target.value)}>
                  {Array.from({ length: 30 }, (_, i) => i + 1).map(d => (
                    <option key={d} value={String(d)}>{d}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Email Distribution */}
          <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-800 dark:text-white">Email Distribution</span>
              <span className="text-xs font-medium text-red-500 dark:text-red-400">*</span>
              <span className="ml-auto text-xs text-gray-400">Report auto-sent on completion</span>
            </div>
            <div className="space-y-2">
              {recipients.map((r, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="recipient@company.com"
                    value={r}
                    onChange={e => updateRecipient(i, e.target.value)}
                    className={`${inputCls} flex-1`}
                  />
                  {recipients.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRecipient(i)}
                      className="p-2 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addRecipient}
                className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Add recipient
              </button>
              {error && (
                <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors"
            >
              <Calendar className="w-4 h-4" />
              {isEdit ? 'Update Schedule' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ScheduleReportModal;
