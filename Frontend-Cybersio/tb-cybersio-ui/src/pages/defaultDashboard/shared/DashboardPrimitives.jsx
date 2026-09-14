import React from 'react';
import { ResponsiveContainer } from 'recharts';
import { Card } from '@tb/cybersio-platform-shared';

export const CHART_HEIGHT_CLASS = 'h-[128px]';
export const CHART_HEIGHT_PX = 128;
export const CHART_DONUT_HEIGHT_PX = 168;

export function getChartBoxHeight(className = '') {
  const custom = className.match(/(?:!)?h-\[(\d+)px\]/);
  if (custom) return Number(custom[1]);
  return /168/.test(className) ? CHART_DONUT_HEIGHT_PX : CHART_HEIGHT_PX;
}

function isResponsiveContainer(element) {
  return React.isValidElement(element) && element.type === ResponsiveContainer;
}

export function KpiRow({ children }) {
  return (
    <div className="flex flex-nowrap gap-1 w-full">
      {React.Children.map(children, (child) =>
        child ? <div className="flex-1 min-w-0 basis-0">{child}</div> : null,
      )}
    </div>
  );
}

export function ChartGrid({ children }) {
  return <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5">{children}</div>;
}

export function ChartBox({ children, className = '' }) {
  const height = getChartBoxHeight(className);
  return (
    <div
      className={`w-full min-w-0 theme-text-secondary ${CHART_HEIGHT_CLASS} ${className}`}
      style={{ height, minHeight: height }}
    >
      {React.Children.map(children, (child) => {
        if (!isResponsiveContainer(child)) return child;
        return React.cloneElement(child, { width: '100%', height });
      })}
    </div>
  );
}

export function KpiTile({ label, value, sub, accent = 'slate' }) {
  const ring = {
    emerald: 'ring-emerald-500/30',
    amber: 'ring-amber-500/30',
    rose: 'ring-rose-500/30',
    sky: 'ring-sky-500/30',
    violet: 'ring-violet-500/30',
    slate: 'ring-white/10',
  }[accent] || 'ring-white/10';

  return (
    <Card className={`!p-2 ring-1 ${ring} min-h-[72px]`} fullHeight>
      <p className="text-[10px] leading-tight theme-text-secondary truncate" title={label}>
        {label}
      </p>
      <p className="text-lg font-bold leading-tight mt-0.5 theme-text-primary tabular-nums">{value}</p>
      {sub ? <p className="text-[9px] theme-text-secondary mt-0.5">{sub}</p> : null}
    </Card>
  );
}

export function SectionTitle({ children }) {
  return <h3 className="text-[11px] font-semibold theme-text-primary mb-1">{children}</h3>;
}

export function ChartCard({ title, children, className = '' }) {
  return (
    <Card className={`!p-2 ${className}`} fullHeight>
      <SectionTitle>{title}</SectionTitle>
      <div className="w-full min-w-0">{children}</div>
    </Card>
  );
}

/** Compact margins; left stays small positive so Y ticks rarely clip. */
export const chartMargins = { top: 4, right: 6, left: 16, bottom: 4 };

export const axisTickStyle = { fontSize: 9, fill: 'currentColor' };

/** Recharts PieChart margin for dashboard donuts (room for custom legend below). */
export const dashboardDonutChartMargin = { top: 10, right: 6, bottom: 4, left: 6 };

/** ChartBox classes for donut + custom legend (SIEM / SOAR alignment). */
export const dashboardDonutChartBoxClassName =
  '!h-[168px] !min-h-[168px] flex flex-col justify-between';

function resolveDonutLegendLabel(item) {
  const fromDatum = item?.payload?.name;
  if (fromDatum != null && String(fromDatum).trim() !== '') return String(fromDatum);
  const raw = item?.value;
  if (raw == null || raw === '' || raw === 'value') return null;
  return String(raw);
}

/** Horizontal legend with colored labels (Recharts Legend `content`). */
export function DashboardDonutLegend({ payload }) {
  if (!payload?.length) return null;

  const seen = new Set();
  const items = payload
    .map((item) => {
      const label = resolveDonutLegendLabel(item);
      if (!label || seen.has(label)) return null;
      seen.add(label);
      return { label, color: item.color };
    })
    .filter(Boolean);

  if (!items.length) return null;

  return (
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 pt-3">
      {items.map((item) => (
        <span
          key={item.label}
          className="inline-flex items-center gap-1.5 text-[10px] font-medium leading-none"
        >
          <span
            className="h-2 w-2 shrink-0 rounded-[2px] border border-white/50 shadow-sm"
            style={{ backgroundColor: item.color }}
            aria-hidden
          />
          <span style={{ color: item.color }}>{item.label}</span>
        </span>
      ))}
    </div>
  );
}
