import React, { useMemo } from 'react';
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
} from '../shared/DashboardPrimitives';
import { useDashboard } from '../../../hooks/useDashboard';

const provDeprov = [
  { m: 'Jan', prov: 42, deprov: 12 },
  { m: 'Feb', prov: 38, deprov: 18 },
  { m: 'Mar', prov: 55, deprov: 9 },
  { m: 'Apr', prov: 48, deprov: 22 },
];

const policyViolations = [
  { name: 'MFA bypass', value: 14 },
  { name: 'Excessive scope', value: 22 },
  { name: 'Stale role', value: 18 },
  { name: 'SoD', value: 9 },
];

function fmtCount(v, loading) {
  if (loading) return '…';
  if (v == null || Number.isNaN(Number(v))) return '—';
  return Number(v).toLocaleString();
}

/** Shorten bucket labels for the X-axis (full label stays in tooltip). */
function formatFailedLoginAxisLabel(label) {
  if (typeof label !== 'string' || !label) return label ?? '';
  const dash = label.indexOf(' – ');
  if (dash > 0) return label.slice(0, dash);
  return label.length > 14 ? `${label.slice(0, 12)}…` : label;
}

function TbIamDashboard() {
  const { data, errors, loading } = useDashboard();
  const realmUsersError = errors.iamRealmUsersCount;
  const adminUsersError = errors.iamAdminUsers;
  const failedLoginsError = errors.iamFailedLogins;

  const totalActiveUsers = useMemo(() => {
    const rows = data.iamRealmUsersCount;
    if (!Array.isArray(rows)) return null;
    return rows.reduce((sum, row) => sum + (Number(row?.userCount) || 0), 0);
  }, [data.iamRealmUsersCount]);

  const privilegedUserCount = useMemo(() => {
    const rows = data.iamAdminUsers;
    return Array.isArray(rows) ? rows.length : null;
  }, [data.iamAdminUsers]);

  const failedLoginsPayload =
    data.iamFailedLogins && typeof data.iamFailedLogins === 'object' ? data.iamFailedLogins : {};

  const failedLoginAttempts = useMemo(() => {
    const n = Number(failedLoginsPayload.totalEvents);
    return Number.isFinite(n) ? n : null;
  }, [failedLoginsPayload.totalEvents]);

  const failedLoginSeries = useMemo(() => {
    const buckets = failedLoginsPayload.buckets;
    if (!Array.isArray(buckets)) return [];
    return buckets.map((row) => ({
      label: row?.label ?? '',
      count: Number(row?.count) || 0,
    }));
  }, [failedLoginsPayload.buckets]);

  return (
    <div className="space-y-2 theme-text-primary">
      {(realmUsersError || adminUsersError || failedLoginsError) && (
        <div className="text-[10px] text-rose-500 dark:text-rose-400 space-y-0.5">
          {realmUsersError ? <p title={realmUsersError}>Realm users: {realmUsersError}</p> : null}
          {adminUsersError ? <p title={adminUsersError}>Admin users: {adminUsersError}</p> : null}
          {failedLoginsError ? <p title={failedLoginsError}>Failed logins: {failedLoginsError}</p> : null}
        </div>
      )}

      <KpiRow cols={3}>
        <KpiTile
          label="Total active users"
          value={fmtCount(totalActiveUsers, loading)}
          accent="emerald"
        />
        <KpiTile
          label="Privileged users"
          value={fmtCount(privilegedUserCount, loading)}
          accent="rose"
        />
        <KpiTile
          label="Failed login attempts"
          value={fmtCount(failedLoginAttempts, loading)}
          accent="amber"
        />
        {/* <KpiTile label="Policy violations" value="63" accent="violet" />
        <KpiTile label="Provisioning" value="184" accent="sky" />
        <KpiTile label="Deprovisioning" value="61" accent="slate" />
        <KpiTile label="Dormant accounts" value="219" accent="amber" /> */}
      </KpiRow>

      <ChartGrid>
        {/* <ChartCard title="Provisioning vs deprovisioning">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={provDeprov} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="m" tick={axisTickStyle} />
                <YAxis tick={axisTickStyle} width={22} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 9 }} />
                <Bar dataKey="prov" name="Provisioned" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="deprov" name="Deprovisioned" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}
        <ChartCard title="Failed login trend" className="w-full md:col-span-3">
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={failedLoginSeries} margin={chartMargins}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="label"
                  tick={axisTickStyle}
                  tickFormatter={formatFailedLoginAxisLabel}
                  minTickGap={6}
                  angle={failedLoginSeries.length > 4 ? -35 : 0}
                  textAnchor={failedLoginSeries.length > 4 ? 'end' : 'middle'}
                  height={failedLoginSeries.length > 4 ? 52 : 28}
                />
                <YAxis tick={axisTickStyle} width={28} allowDecimals={false} />
                <Tooltip
                  labelFormatter={(label) => label}
                  formatter={(v) => [v, 'Failed']}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  name="Failed"
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard>
        {/* <ChartCard title="Policy violation distribution">
          <ChartBox className="flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={policyViolations} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={58}>
                  {policyViolations.map((_, i) => (
                    <Cell key={i} fill={['#f87171', '#fb923c', '#fbbf24', '#a78bfa'][i]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
        </ChartCard> */}
      </ChartGrid>
    </div>
  );
}

export default TbIamDashboard;
