import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { buildSeverityChartData, SEVERITY_ORDER, SEVERITY_COLORS } from './overviewUtils'

const CHART_HEIGHT = 200

const SeverityTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload
  return (
    <div className="rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs shadow-sm">
      <span className="font-medium text-gray-900 dark:text-white">{row?.name}</span>
      {': '}
      <span className="text-gray-600 dark:text-gray-300">{row?.value}</span>
    </div>
  )
}

export const SeverityMixChart = ({ bySeverity, loading }) => {
  const { rows, total } = buildSeverityChartData(bySeverity || {})
  const legendRows = SEVERITY_ORDER.map((key) => ({
    key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    value: Number(bySeverity?.[key]) || 0,
    color: SEVERITY_COLORS[key],
  }))
  const pieData = rows.length ? rows : [{ key: 'empty', name: 'None', value: 1, color: '#334155' }]

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 h-full">
      <div className="mb-2">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          Anomaly Severity Mix
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {total} total anomalies
        </p>
      </div>

      {loading ? (
        <div
          className="rounded-lg bg-gray-50 dark:bg-slate-800/50 animate-pulse"
          style={{ height: CHART_HEIGHT }}
        />
      ) : (
        <>
          <div className="relative" style={{ width: '100%', height: CHART_HEIGHT }}>
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={rows.length > 1 ? 2 : 0}
                  stroke="none"
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.key || entry.name} fill={entry.color} />
                  ))}
                </Pie>
                {rows.length > 0 && <Tooltip content={<SeverityTooltip />} />}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-2xl font-semibold text-gray-900 dark:text-white tabular-nums">
                {total}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">anomalies</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2">
            {legendRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300 min-w-0">
                  <span
                    className="inline-block h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate">{row.name}</span>
                </span>
                <span className="font-medium text-gray-900 dark:text-white tabular-nums shrink-0">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
