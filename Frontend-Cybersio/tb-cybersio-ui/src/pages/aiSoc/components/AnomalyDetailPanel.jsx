import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { panelCard } from './themeClasses';
import DetailMetricColumn from './DetailMetricColumn';
import DetailPanelListFooter from './DetailPanelListFooter';

function formatProcessLabel(key) {
  const normalized = String(key || '').replace(/\\/g, '/');
  const parts = normalized.split('/');
  return parts[parts.length - 1] || key;
}

function formatHourLabel(hourKey) {
  const hour = Number(hourKey);
  if (Number.isNaN(hour)) return String(hourKey);
  return `${String(hour).padStart(2, '0')}:00`;
}

function formatRowLabel(key, bucketLabel) {
  if (bucketLabel === 'process') return formatProcessLabel(key);
  return key;
}

function formatLatestLogin(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AnomalyDetailPanel({
  detail,
  onClose,
  onListScroll,
  loadingMore = false,
  hasMore = false,
  listRef,
  sentinelRef,
}) {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!detail) return null;

  const rows = detail.rows || [];
  const isLogin = detail.bucketLabel === 'login';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={onClose} aria-hidden />

      <div className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}>
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold theme-text-primary">{detail.title}</h2>
              <p className="text-[11px] theme-text-secondary mt-0.5">
                {detail.total != null ? `${detail.total} total` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ul
            ref={listRef}
            className="max-h-[360px] overflow-y-auto overflow-x-hidden space-y-2 border-t theme-border-primary pt-3"
            onScroll={onListScroll}
          >
            {rows.length === 0 && !loadingMore && (
              <li className="text-[11px] theme-text-secondary py-2">No details available</li>
            )}
            {rows.map((row) => {
              const latestLogin = formatLatestLogin(row.latestLogin);
              const showLoginStats =
                isLogin
                && (row.failedAttempts != null || row.successfulAttempts != null || latestLogin);

              return (
                <li
                  key={row.key}
                  className="rounded-lg border theme-border-primary theme-bg-primary px-2.5 py-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="text-[11px] font-semibold theme-text-primary truncate"
                        title={row.key}
                      >
                        {formatRowLabel(row.key, detail.bucketLabel)}
                      </p>
                      {showLoginStats && (
                        <p className="text-[10px] theme-text-secondary mt-1 tabular-nums">
                          {row.successfulAttempts ?? 0} ok / {row.failedAttempts ?? 0} failed
                          {latestLogin ? ` · ${latestLogin}` : ''}
                        </p>
                      )}
                    </div>
                    <DetailMetricColumn
                      label={isLogin ? 'Attempts' : 'Occurrences'}
                      value={row.occurrences ?? row.docCount ?? '—'}
                    />
                  </div>
                  {isLogin && row.hours?.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t theme-border-primary pt-2">
                      {row.hours.map((hour) => (
                        <li
                          key={`${row.key}-${hour.key}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="text-[10px] theme-text-secondary">
                            {formatHourLabel(hour.key)}
                          </span>
                          <span className="text-[10px] font-semibold tabular-nums theme-text-primary">
                            {hour.occurrences ?? hour.docCount ?? '—'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
            {hasMore && <li ref={sentinelRef} className="h-1 list-none" aria-hidden />}
            <DetailPanelListFooter loadingMore={loadingMore} />
          </ul>
        </div>
      </div>
    </div>
  );
}
