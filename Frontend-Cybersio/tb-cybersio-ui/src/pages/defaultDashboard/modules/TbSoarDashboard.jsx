import React, { useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  KpiTile,
  KpiRow,
  ChartCard,
  ChartGrid,
  ChartBox,
  chartMargins,
  axisTickStyle,
  dashboardDonutChartMargin,
  dashboardDonutChartBoxClassName,
  DashboardDonutLegend,
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';


function fmtMttrMinutes(value, loading) {
  if (loading) return '…';
  const s = String(value ?? '').trim();
  if (!s || s === 'null' || s === 'undefined') return '—';
  return s;
}

function fmtPercent(value, loading) {
  if (loading) return '…';
  const s = String(value ?? '').trim();
  if (!s || s === 'null' || s === 'undefined') return '—';
  return `${s}%`;
}

function fmtInt(val, loading) {
  if (loading) return '…';
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString() : '—';
}

function TbSoarDashboard() {
  const { data, loading } = useDashboard();
  const mttr = data.soarMttr && typeof data.soarMttr === 'object' ? data.soarMttr : {};
  const playbook = data.soarPlaybookOverview && typeof data.soarPlaybookOverview === 'object' ? data.soarPlaybookOverview : {};
  const resolution = data.soarResolutionRate && typeof data.soarResolutionRate === 'object' ? data.soarResolutionRate : {};
  const executionMode = data.soarExecutionMode && typeof data.soarExecutionMode === 'object' ? data.soarExecutionMode : {};
  const caseOverview =
    data.soarCaseOverview && typeof data.soarCaseOverview === 'object' ? data.soarCaseOverview : {};
  const incidentSeverity =
    data.soarIncidentSeverityCount && typeof data.soarIncidentSeverityCount === 'object'
      ? data.soarIncidentSeverityCount
      : {};

  const incidentsPerDaySeries = useMemo(() => {
    const raw = data.soarIncidentsPerDay;
    if (!Array.isArray(raw)) return [];
    return raw.map((row) => ({
      date: row?.date ?? '',
      incidents: Number(row?.incidents) || 0,
    }));
  }, [data.soarIncidentsPerDay]);

  const playbookPieData = useMemo(() => {
    const s = Number(playbook.success) || 0;
    const f = Number(playbook.failed) || 0;
    const total = Number(playbook.total_executed);
    const other = Number.isFinite(total) ? Math.max(0, total - s - f) : 0;
    const slices = [];
    if (s > 0) slices.push({ name: 'Success', value: s, fill: '#22c55e' });
    if (f > 0) slices.push({ name: 'Failed', value: f, fill: '#ef4444' });
    if (other > 0) slices.push({ name: 'Other', value: other, fill: '#94a3b8' });
    if (slices.length > 0) return slices;
    return [{ name: 'No data', value: 1, fill: '#e2e8f0' }];
  }, [playbook]);

  const casePieData = useMemo(() => {
    const slices = [
      { name: 'Open', value: Number(caseOverview.open_cases) || 0, fill: '#f59e0b' },
      { name: 'Pending', value: Number(caseOverview.pending_cases) || 0, fill: '#6366f1' },
      { name: 'Resolved', value: Number(caseOverview.resolved_cases) || 0, fill: '#22c55e' },
      { name: 'Closed', value: Number(caseOverview.closed_cases) || 0, fill: '#64748b' },
    ].filter((x) => x.value > 0);
    if (slices.length > 0) return slices;
    return [{ name: 'No cases', value: 1, fill: '#e2e8f0' }];
  }, [caseOverview]);

  const severityBarData = useMemo(
    () => [
      { severity: 'Critical', count: Number(incidentSeverity.critical) || 0, fill: '#7f1d1d' },
      { severity: 'High', count: Number(incidentSeverity.high) || 0, fill: '#ea580c' },
      { severity: 'Medium', count: Number(incidentSeverity.medium) || 0, fill: '#ca8a04' },
      { severity: 'Low', count: Number(incidentSeverity.low) || 0, fill: '#16a34a' },
    ],
    [incidentSeverity],
  );

  const showExecDetail = useCallback((entry) => {
    const name = entry?.name ?? entry?.payload?.name;
    if (name === 'Failed') {
      toast.error('Failed executions — opening details');
    } else {
      toast.success(`Execution details: ${name ?? 'segment'}`);
    }
  }, []);

  const onSeverityClick = (data) => {
    toast(`Filtered incidents: ${data?.activeLabel ?? 'severity'}`, { icon: '🔍' });
  };

  return (
    <div className="space-y-2 theme-text-primary">
      <KpiRow>
        <KpiTile
          label="MTTR (min)"
          value={fmtMttrMinutes(mttr.mttr_minutes, loading)}
          accent="emerald"
        />
        <KpiTile
          label="Resolution rate %"
          value={fmtPercent(resolution.resolution_rate, loading)}
          accent="sky"
        />
        <KpiTile
          label="Playbook success %"
          value={fmtPercent(playbook.success_rate, loading)}
          accent="emerald"
        />
        <KpiTile
          label="Automation rate %"
          value={fmtPercent(executionMode.auto_response_rate, loading)}
          accent="violet"
        />
      </KpiRow>

      <div className="space-y-1.5 w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
          <ChartCard title="Incident trend" className="w-full min-w-0">
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={incidentsPerDaySeries} margin={chartMargins}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis
                    dataKey="date"
                    tick={axisTickStyle}
                    tickFormatter={(d) => {
                      if (typeof d !== 'string' || d.length < 10) return d;
                      if (d.length >= 16 && d.includes(' ')) return d.slice(11, 16);
                      return d.slice(5, 10);
                    }}
                    minTickGap={8}
                    angle={incidentsPerDaySeries.length > 12 ? -30 : 0}
                    textAnchor={incidentsPerDaySeries.length > 12 ? 'end' : 'middle'}
                    height={incidentsPerDaySeries.length > 12 ? 40 : 28}
                  />
                  <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                  <Tooltip
                    labelFormatter={(d) => {
                      if (typeof d !== 'string' || d.length < 16 || !d.includes(' ')) return d;
                      const date = new Date(d.replace(' ', 'T'));
                      if (Number.isNaN(date.getTime())) return d;
                      return date.toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    }}
                    formatter={(v) => [v, 'Incidents']}
                  />
                  <Line
                    type="monotone"
                    dataKey="incidents"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    name="Incidents"
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>
          <ChartCard title="Playbook execution success vs failure" className="w-full min-w-0">
            <ChartBox className={dashboardDonutChartBoxClassName}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={dashboardDonutChartMargin}>
                  <Pie
                    data={playbookPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={34}
                    outerRadius={50}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                    onClick={showExecDetail}
                  >
                    {playbookPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v, n) => [v, n]} />
                  <Legend content={<DashboardDonutLegend />} verticalAlign="bottom" />
                </PieChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>
        </div>

        {/* <ChartCard title="Case closure analytics">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={caseBySev} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="sev" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={28} />
                <Tooltip formatter={(v) => [`${v} h`, 'Avg closure']} />
                <Bar dataKey="hours" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Playbook execution trend">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={execTrend} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="t" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={28} />
                <Tooltip formatter={(v) => [v, 'Executions']} />
                <Line type="monotone" dataKey="n" stroke="#a855f7" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 w-full">
          <ChartCard title="Case overview" className="w-full min-w-0">
            <ChartBox className={dashboardDonutChartBoxClassName}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={dashboardDonutChartMargin}>
                  <Pie
                    data={casePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={34}
                    outerRadius={50}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                  >
                    {casePieData.map((entry, i) => (
                      <Cell key={`${entry.name}-${i}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v, n) => [v, n]} />
                  <Legend content={<DashboardDonutLegend />} verticalAlign="bottom" />
                </PieChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>
          <ChartCard title="Incidents by severity" className="w-full min-w-0">
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={severityBarData}
                  margin={chartMargins}
                  onClick={(state) => {
                    if (state?.activeLabel) onSeverityClick(state);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis dataKey="severity" tick={axisTickStyle} />
                  <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                  <Tooltip formatter={(v) => [v, 'Incidents']} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Count">
                    {severityBarData.map((entry) => (
                      <Cell key={entry.severity} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </ChartCard>
        </div>
      </div>

      {/* <KpiRow cols={3}>
        <KpiTile label="Manual cases" value="47" accent="amber" />
        <KpiTile label="Automated cases" value="128" accent="emerald" />
        <KpiTile label="Automated ratio %" value="73.14" accent="sky" />
      </KpiRow> */}

      {/* <KpiRow cols={2}>
        <KpiTile label="Pending cases" value="23" accent="amber" />
        <KpiTile label="Resolution bottlenecks" value="7" accent="rose" />
      </KpiRow>

      <ChartGrid>
        <ChartCard title="Automation impact">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={socLine} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="t" tick={axisTickStyle} />
                <YAxis yAxisId="left" tick={axisTickStyle} width={26} />
                <YAxis yAxisId="right" orientation="right" tick={axisTickStyle} width={26} />
                <Tooltip />
                <Line yAxisId="left" type="monotone" dataKey="avgRes" name="Avg resolution (h)" stroke="#38bdf8" strokeWidth={2} dot={{ r: 2 }} />
                <Line yAxisId="right" type="monotone" dataKey="autoRate" name="Automation %" stroke="#c084fc" strokeWidth={2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        <ChartCard title="Analyst workload">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workload} layout="vertical" margin={{ top: 4, right: 8, left: 32, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" horizontal={false} />
                <XAxis type="number" tick={axisTickStyle} />
                <YAxis type="category" dataKey="user" width={36} tick={axisTickStyle} />
                <Tooltip formatter={(v) => [v, 'Cases']} />
                <Bar dataKey="cases" fill="#64748b" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
      </ChartGrid> */}
    </div>
  );
}

export default TbSoarDashboard;
