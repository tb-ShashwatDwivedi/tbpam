import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { innerCard, trendNegative, trendPositive } from './themeClasses';

export default function KpiCard({ kpi, onClick }) {
  const hasTrend = kpi.showTrend !== false && kpi.trend != null;
  const trendColor = kpi.trendPositive ? trendPositive : trendNegative;
  const TrendIcon = kpi.trendDirection === 'up' ? TrendingUp : TrendingDown;
  const interactive = Boolean(onClick);
  const Tag = interactive ? 'button' : 'div';

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={interactive ? () => onClick(kpi) : undefined}
      className={`text-left w-full p-3 ${interactive ? 'cursor-pointer hover:theme-bg-tertiary transition-colors' : ''} ${innerCard}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] theme-text-secondary truncate">{kpi.title}</span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl font-bold theme-text-primary tabular-nums leading-none">{kpi.value}</p>
          {hasTrend && (
            <div className={`flex items-center gap-0.5 mt-1.5 text-[10px] ${trendColor}`}>
              <TrendIcon className="h-3 w-3 shrink-0" />
              <span>{kpi.trend}% vs prev</span>
            </div>
          )}
          {kpi.sub && (
            <p className="text-[10px] theme-text-secondary mt-1.5 truncate">{kpi.sub}</p>
          )}
        </div>
      </div>
    </Tag>
  );
}
