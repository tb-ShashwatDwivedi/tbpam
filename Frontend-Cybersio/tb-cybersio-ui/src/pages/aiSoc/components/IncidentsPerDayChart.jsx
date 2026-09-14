import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity } from 'lucide-react';
import { iconWell } from './themeClasses';

function formatTickDate(value) {
  if (typeof value !== 'string' || value.length < 10) return value;
  // Hourly buckets: "2026-07-27 11:00"
  if (value.length >= 16 && value.includes(' ')) {
    return value.slice(11, 16);
  }
  return value.slice(5, 10);
}

function formatTooltipDate(value) {
  if (typeof value !== 'string' || value.length < 10) return value;
  // Hourly buckets: "2026-07-27 11:00"
  if (value.length >= 16 && value.includes(' ')) {
    const date = new Date(value.replace(' ', 'T'));
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return value;
  }
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value ?? 0;
  return (
    <div className="rounded-lg border theme-border-primary theme-bg-primary px-2.5 py-1.5 shadow-sm">
      <p className="text-[10px] theme-text-secondary">{formatTooltipDate(label)}</p>
      <p className="text-[11px] font-semibold theme-text-primary tabular-nums mt-0.5">
        {value} incident{value === 1 ? '' : 's'}
      </p>
    </div>
  );
}

export default function IncidentsPerDayChart({ data, loading = false }) {
  const series = useMemo(() => {
    if (!Array.isArray(data)) return [];
    return data.map((row) => ({
      date: row?.date ?? '',
      incidents: Number(row?.incidents) || 0,
    }));
  }, [data]);

  const total = useMemo(
    () => series.reduce((sum, row) => sum + row.incidents, 0),
    [series],
  );
  

  const rotateTicks = series.length > 12;

  return (
    <section className="rounded-xl p-4 border theme-border-primary theme-bg-secondary overflow-hidden h-full">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-md shrink-0 ${iconWell}`}>
            <Activity className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold theme-text-primary">Incidents Trend</h3>
            {/* <p className="text-[10px] theme-text-secondary mt-0.5">
              {loading ? 'Loading…' : `${total} total in selected range`}
            </p> */}
          </div>
        </div>
      </div>

      <div className="h-[200px] w-full min-w-0">
        {loading && series.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[11px] theme-text-secondary">
            Loading chart…
          </div>
        ) : series.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[11px] theme-text-secondary">
            No incident trend data
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              margin={{ top: 8, right: 8, left: 0, bottom: rotateTicks ? 8 : 0 }}
            >
              <defs>
                <linearGradient id="aiSocIncidentsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                className="theme-text-secondary opacity-20"
              />
              <XAxis
                dataKey="date"
                tickFormatter={formatTickDate}
                tick={{ fontSize: 10, fill: 'currentColor' }}
                className="theme-text-secondary"
                axisLine={false}
                tickLine={false}
                minTickGap={8}
                angle={rotateTicks ? -30 : 0}
                textAnchor={rotateTicks ? 'end' : 'middle'}
                height={rotateTicks ? 40 : 24}
              />
              <YAxis
                allowDecimals={false}
                width={32}
                tick={{ fontSize: 10, fill: 'currentColor' }}
                className="theme-text-secondary"
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#0ea5e9', strokeOpacity: 0.35 }} />
              <Area
                type="monotone"
                dataKey="incidents"
                name="Incidents"
                stroke="#0ea5e9"
                strokeWidth={2}
                fill="url(#aiSocIncidentsFill)"
                dot={{ r: 2, fill: '#0ea5e9', strokeWidth: 0 }}
                activeDot={{ r: 4, fill: '#0284c7', strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
