export const headerTabs = [
  { key: 'ciso-view', label: 'CISO View' },
  { key: 'soc-view', label: 'SOC View' },
  { key: 'red-team-view', label: 'Red Team View' },
  { key: 'ai-insights', label: 'AI Insights' },
];

export const ringCards = [
  {
    key: 'risk',
    title: 'Risk Score',
    subtitle: 'Enterprise Composite',
    value: 73,
    color: '#f43f5e',
  },
  {
    key: 'breach',
    title: 'Breach Likelihood',
    subtitle: '30-Day Forecast',
    value: 68,
    color: '#f97316',
  },
  {
    key: 'attack',
    title: 'Attack Success Rate',
    subtitle: 'Red Team Exercises',
    value: 41,
    color: '#eab308',
  },
  {
    key: 'control',
    title: 'Control Effectiveness',
    subtitle: 'Mitigations In Place',
    value: 82,
    color: '#22c55e',
  },
];

export const metricCards = [
  {
    key: 'mttd',
    title: 'Mean Time to Detect',
    value: '4.2h',
    trend: '+18% vs last month',
    trendTone: 'positive',
  },
  {
    key: 'critical-vuln',
    title: 'Critical Vulns Open',
    value: '28',
    trend: '3 new this week',
    trendTone: 'negative',
  },
  {
    key: 'controls',
    title: 'Controls Passing',
    value: '87%',
    trend: '+14% vs last quarter',
    trendTone: 'positive',
  },
  {
    key: 'exposure',
    title: 'Estimated Breach Cost',
    value: 'Rs 4.8Cr',
    trend: '+12% risk exposure',
    trendTone: 'negative',
  },
];
