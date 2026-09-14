import React from 'react';
import { RefreshCw } from 'lucide-react';
import { DASHBOARD_TIMEFRAMES } from '../../../hooks/dashboardTimeframe';
import { tabActive, tabInactive } from './themeClasses';

const TIMEFRAME_LABELS = {
  '24h': '24h',
  '7d': '7d',
  '30d': '30d',
};

export default function DashboardHeader({
  lastUpdated,
  onRefresh,
  timeframeId,
  onTimeframeChange,
  loading = false,
}) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-base font-semibold leading-tight theme-text-primary">
          AI SOC Dashboard
        </h1>
        <p className="text-[10px] leading-tight theme-text-secondary mt-0.5">
          Real-time KPI Intelligence
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
        <div className="flex items-center gap-1">
          {DASHBOARD_TIMEFRAMES.map((tf) => {
            const isActive = timeframeId === tf.id;
            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => onTimeframeChange(tf.id)}
                disabled={loading}
                className={`px-2.5 py-1 text-[10px] rounded-lg border transition-colors whitespace-nowrap ${
                  isActive ? tabActive : tabInactive
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {TIMEFRAME_LABELS[tf.id] ?? tf.id}
              </button>
            );
          })}
        </div>

        <span className="text-[10px] theme-text-secondary whitespace-nowrap hidden sm:inline">
          Updated {lastUpdated}
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border theme-border-primary theme-text-primary theme-bg-primary hover:theme-bg-tertiary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>
    </header>
  );
}
