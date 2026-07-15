import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { buildSessionChartRows } from './overviewUtils'

const CHART_HEIGHT = 240

const SessionTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload
  return (
    <div className="rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-sm">
      <p className="text-gray-500 dark:text-gray-400">{row?.tooltip}</p>
      <p className="mt-0.5 font-medium text-gray-900 dark:text-white">
        {row?.count ?? 0} sessions
      </p>
    </div>
  )
}

export const SessionVolumeChart = ({ sessions, loading }) => {
  const rows = buildSessionChartRows(sessions)
  const tickEvery = Math.max(1, Math.ceil(rows.length / 8))
  const peak = rows.reduce((max, row) => Math.max(max, row.count), 0)
  const yMax = Math.max(peak, 4)

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 h-full">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          Privileged Session Volume
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Sessions started per hour, last 24 hours
        </p>
      </div>

      {loading ? (
        <div
          className="rounded-lg bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          style={{ height: CHART_HEIGHT }}
        />
      ) : (
        <div style={{ width: '100%', height: CHART_HEIGHT }}>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <LineChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e5e7eb"
                strokeOpacity={0.6}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                interval={0}
                tickFormatter={(val, index) => (index % tickEvery === 0 ? val : '')}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, yMax]}
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                width={28}
              />
              <Tooltip content={<SessionTooltip />} />
              <Line
                type="monotone"
                dataKey="count"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={{ r: 3, fill: '#3b82f6', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
