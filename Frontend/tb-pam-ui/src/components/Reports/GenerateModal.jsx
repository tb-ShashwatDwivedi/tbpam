import { useEffect, useState } from 'react';
import { X, Mail, Plus, Trash2, FileText, Loader2, Download, Send } from 'lucide-react';

const inputCls = 'w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const labelCls = 'block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5 uppercase tracking-wide';
const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const getTableForReportType = (id) => {
  switch (id) {
    case 'audit':
      return 'login_logs';
    case 'password':
      return 'password_logs';
    case 'session':
      return 'session_logs';
    default:
      return '';
  }
};

const getInvalidRecipients = (recipients) =>
  recipients
    .map((r) => r.trim())
    .filter((r) => r.length > 0)
    .filter((r) => !EMAIL_REGEX.test(r));

const GenerateModal = ({ isOpen, onClose, reportType, onGenerate }) => {
  const [dateRange, setDateRange] = useState('last_7_days');
  const [action, setAction] = useState(null);
  const [emailFormat, setEmailFormat] = useState('PDF');
  const [table, setTable] = useState('');
  const [recipients, setRecipients] = useState(['']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTable(getTableForReportType(reportType?.id));
    setError(null);
    setSuccess(false);
    setRecipients(['']);
  }, [reportType, isOpen]);

  if (!isOpen) return null;

  const addRecipient = () => setRecipients(prev => [...prev, '']);
  const removeRecipient = (i) => setRecipients(prev => prev.filter((_, idx) => idx !== i));
  const updateRecipient = (i, val) => {
    setError(null);
    setRecipients(prev => prev.map((r, idx) => idx === i ? val : r));
  };

  const runReport = async ({ format, emailDistribution, emailOnly, successLabel }) => {
    setError(null);

    const resolvedTable = table || getTableForReportType(reportType?.id);
    const invalidRecipients = getInvalidRecipients(recipients);

    if (invalidRecipients.length > 0) {
      setError(
        invalidRecipients.length === 1
          ? `Invalid email: ${invalidRecipients[0]}`
          : 'One or more recipient emails are invalid.'
      );
      return;
    }

    if (emailOnly && emailDistribution.length === 0) {
      setError('Add at least one recipient to send the report by email.');
      return;
    }

    setLoading(true);
    setAction(emailOnly ? 'SEND' : format);
    const payload = {
      type: reportType?.id,
      format,
      dateRange,
      table: resolvedTable,
      emailDistribution,
      emailOnly,
    };
    try {
      if (onGenerate) await onGenerate(payload);
      setSuccess(successLabel);
      setTimeout(() => { setSuccess(false); onClose(); }, 1200);
    } catch (err) {
      console.error('Report generation failed:', err);
      setError(err?.message || 'Failed to generate report. Please try again.');
    } finally {
      setLoading(false);
      setAction(null);
    }
  };

  const handleDownload = (format) =>
    runReport({
      format,
      emailDistribution: [],
      emailOnly: false,
      successLabel: 'Report downloaded successfully!',
    });

  const handleSend = () => {
    const filledRecipients = recipients.map((r) => r.trim()).filter(Boolean);
    runReport({
      format: emailFormat,
      emailDistribution: filledRecipients,
      emailOnly: true,
      successLabel: 'Report sent successfully!',
    });
  };

  const hasRecipients = recipients.some((r) => r.trim().length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white">Run Report</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">{reportType?.title || 'Audit Report'} · On-demand</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

          <div>
            <label className={labelCls}>Date Range</label>
            <select className={inputCls} value={dateRange} onChange={e => setDateRange(e.target.value)}>
              <option value="last_7_days">Last 7 days</option>
              <option value="last_30_days">Last 30 days</option>
              <option value="last_90_days">Last 90 days</option>
              <option value="last_year">Last year</option>
            </select>
          </div>

          {/* Email Distribution */}
          <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-800 dark:text-white">Email Distribution</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Optional — use Send Email to deliver the report. Download buttons save a copy locally only.
                </p>
                <div>
                  <label className={labelCls}>Email Format</label>
                  <select
                    className={inputCls}
                    value={emailFormat}
                    onChange={(e) => setEmailFormat(e.target.value)}
                  >
                    <option value="PDF">PDF</option>
                    <option value="CSV">CSV</option>
                  </select>
                </div>
                {recipients.map((r, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      type="text"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="recipient@company.com (optional)"
                      value={r}
                      onChange={e => updateRecipient(i, e.target.value)}
                      className={`${inputCls} flex-1`}
                    />
                    {recipients.length > 1 && (
                      <button type="button" onClick={() => removeRecipient(i)} className="p-2 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addRecipient}
                  className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium mt-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add recipient
                </button>
              </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 shrink-0 space-y-3">
          {error && (
            <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
          )}
          {success && (
            <p className="text-xs text-green-600 dark:text-green-400 font-medium">{success}</p>
          )}
          <div className="flex items-center justify-end gap-3 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleDownload('CSV')}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading && action === 'CSV' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {loading && action === 'CSV' ? 'Downloading...' : 'Download CSV'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload('PDF')}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading && action === 'PDF' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {loading && action === 'PDF' ? 'Downloading...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || !hasRecipients}
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading && action === 'SEND' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {loading && action === 'SEND' ? 'Sending...' : 'Send Email'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GenerateModal;
