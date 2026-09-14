import React, { useEffect } from 'react';
import { Info, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  detailThresholdBox,
  formulaBox,
  panelCard,
  trendNegative,
  trendPositive,
} from './themeClasses';

export default function KpiDetailPanel({ kpi, onClose }) {
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!kpi) return null;

  const hasTrend = kpi.showTrend !== false && kpi.trend != null;
  const trendColor = kpi.trendPositive ? trendPositive : trendNegative;
  const TrendIcon = kpi.trendDirection === 'up' ? TrendingUp : TrendingDown;
  const trendPrefix = kpi.trendDirection === 'up' ? '+' : '-';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/40 dark:bg-black/60"
        onClick={onClose}
        aria-hidden
      />

      <div className={`relative w-full max-w-lg shadow-2xl overflow-hidden ${panelCard}`}>
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              {kpi.categoryTitle && (
                <p className="text-[11px] theme-text-secondary">{kpi.categoryTitle}</p>
              )}
              <h2 className="text-lg font-bold theme-text-primary mt-0.5">{kpi.title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-3xl font-bold theme-text-primary tabular-nums">{kpi.value}</p>
              {hasTrend && (
                <div className={`flex items-center gap-1 mt-1 text-sm ${trendColor}`}>
                  <TrendIcon className="h-4 w-4" />
                  <span>
                    {trendPrefix}
                    {kpi.trend}% from previous
                  </span>
                </div>
              )}
            </div>
            {kpi.previousValue && (
              <div className="text-right">
                <p className="text-[10px] theme-text-secondary">Previous</p>
                <p className="text-lg font-semibold theme-text-primary tabular-nums">
                  {kpi.previousValue}
                </p>
              </div>
            )}
          </div>

          {kpi.warningThreshold != null && kpi.criticalThreshold != null && (
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className={detailThresholdBox}>
                <p className="text-[10px] theme-text-secondary">Warning Threshold</p>
                <p className="text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {kpi.warningThreshold}
                </p>
              </div>
              <div className={detailThresholdBox}>
                <p className="text-[10px] theme-text-secondary">Critical Threshold</p>
                <p className="text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  {kpi.criticalThreshold}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3 border-t theme-border-primary pt-4">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Info className="h-3.5 w-3.5 theme-text-secondary" />
                <span className="text-[11px] theme-text-secondary">Formula</span>
              </div>
              <p className={formulaBox}>{kpi.formula}</p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <Info className="h-3.5 w-3.5 theme-text-secondary" />
                <span className="text-[11px] theme-text-secondary">Data Source</span>
              </div>
              <p className="text-xs theme-text-primary">{kpi.source}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
