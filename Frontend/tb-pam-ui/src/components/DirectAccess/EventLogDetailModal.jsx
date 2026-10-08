import { X } from 'lucide-react';
import { formatDirectAccessEventTime } from './directAccessFormatTime';
import { outcomeLabel } from './directAccessOutcome';

const EventLogDetailModal = ({ event, loading, onClose }) => {
  if (!event && !loading) return null;

  const detail = event?.correlation_detail;
  let detailJson = null;
  if (detail) {
    try {
      detailJson = typeof detail === 'string' ? JSON.parse(detail) : detail;
    } catch {
      detailJson = detail;
    }
  }

  // Windows stores the event itself as JSON; Linux stores the raw auth.log line as text.
  const isWindows = event?.source_os === 'windows';
  const rawText = (() => {
    const raw = event?.raw_line;
    if (!raw) return event?.message || '—';
    if (isWindows && String(raw).trim().startsWith('{')) {
      try {
        return JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        return String(raw);
      }
    }
    return String(raw);
  })();
  const rawLabel = isWindows ? 'Raw Security event' : 'Raw auth.log line';

  const logonTypeLabel = (() => {
    const v = String(event?.auth_method || '').trim();
    if (!v) return null;
    const pretty = v.replace(/_/g, ' ');
    return pretty.charAt(0).toUpperCase() + pretty.slice(1);
  })();
  const eventId = (() => {
    const raw = event?.raw_line;
    if (!raw || !String(raw).trim().startsWith('{')) return null;
    try {
      return JSON.parse(raw).EventId ?? null;
    } catch {
      return null;
    }
  })();

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-700">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Log event</h2>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4 text-sm">
          {loading && !event ? (
            <p className="text-slate-500">Loading…</p>
          ) : (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="text-slate-500">Time</dt>
                <dd>{formatDirectAccessEventTime(event)}</dd>
                <dt className="text-slate-500">Asset</dt>
                <dd>{event.connection_name || event.hostname || '—'}</dd>
                <dt className="text-slate-500">Outcome</dt>
                <dd>{outcomeLabel(event.correlation_outcome)}</dd>
                <dt className="text-slate-500">OS user</dt>
                <dd>{event.username || '—'}</dd>
                <dt className="text-slate-500">Source IP</dt>
                <dd className="font-mono text-xs">{event.source_client_ip || '—'}</dd>
                <dt className="text-slate-500">Auth</dt>
                <dd>{event.auth_result || '—'}</dd>
                {isWindows && logonTypeLabel && (
                  <>
                    <dt className="text-slate-500">Logon type</dt>
                    <dd>{logonTypeLabel}</dd>
                  </>
                )}
                {isWindows && eventId != null && (
                  <>
                    <dt className="text-slate-500">Event id</dt>
                    <dd className="font-mono text-xs">{eventId}</dd>
                  </>
                )}
              </dl>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Message</p>
                <p className="rounded-lg bg-slate-50 dark:bg-slate-800/80 p-3 text-xs break-words">
                  {event.message || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">
                  {rawLabel}
                  {loading && <span className="ml-2 font-normal text-slate-400">(loading full line…)</span>}
                </p>
                <pre className="rounded-lg bg-slate-50 dark:bg-slate-800/80 p-3 text-xs font-mono whitespace-pre-wrap break-all overflow-x-auto max-h-48">
                  {rawText}
                </pre>
              </div>
              {detailJson && Object.keys(detailJson).length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-1">Correlation</p>
                  <pre className="rounded-lg bg-slate-50 dark:bg-slate-800/80 p-3 text-xs font-mono whitespace-pre-wrap overflow-x-auto max-h-40">
                    {JSON.stringify(detailJson, null, 2)}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default EventLogDetailModal;
