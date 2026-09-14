// // Maps CyberSIO report catalog ids to tbSIEM report services and defaults.
// // Event reports use /tbsiem/download/csv|pdf. Inventory reports use dedicated Excel export APIs.

// // Locked filters are pre-applied per report and cannot be edited or removed in the UI.
// const ruleGroupsLockedFilter = (value) => ({
//   field: 'rule.groups',
//   operator: 'is',
//   value,
//   values: [],
//   startValue: '',
//   endValue: '',
//   query: `rule.groups: ${value}`,
//   customLabel: 'rule.groups',
//   locked: true,
// });

// export const SIEM_REPORT_CONFIG = {
//   'security-event': {
//     type: 'event',
//     service: 'securityEvents',
//     name: 'Security Events',
//     defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
//   },
//   // Same securityEvents service as security-event; only differ by a locked rule.groups filter.
//   'authentication-failed': {
//     type: 'event',
//     service: 'securityEvents',
//     name: 'Authentication Failed',
//     defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
//     defaultFilters: [ruleGroupsLockedFilter('authentication_failed')],
//   },
//   'authentication-success': {
//     type: 'event',
//     service: 'securityEvents',
//     name: 'Authentication Success',
//     defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
//     defaultFilters: [ruleGroupsLockedFilter('authentication_success')],
//   },
//   'mitre-attack': {
//     type: 'event',
//     service: 'mitreAttackCorrelation',
//     name: 'MITRE ATT&CK',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.mitre.id',
//       'rule.mitre.tactic',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'file-integrity': {
//     type: 'event',
//     service: 'fileIntegrityMonitoring',
//     name: 'File Integrity',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'syscheck.path',
//       'syscheck.event',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'malware-detection': {
//     type: 'event',
//     service: 'malwareDetection',
//     name: 'Malware Detection',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'data.title',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'system-configuration': {
//     type: 'event',
//     service: 'systemConfiguration',
//     name: 'System Configuration',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'data.sca.check.title',
//       'data.sca.check.file',
//       'data.sca.check.result',
//       'data.sca.policy',
//       'rule.description',
//     ],
//   },
//   // Compliance event reports — service ids match tbSIEM download/csv|pdf.
//   'pci-dss': {
//     type: 'event',
//     service: 'PCI',
//     name: 'PCI-DSS',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.pci_dss',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'nist-800-53': {
//     type: 'event',
//     service: 'NIST',
//     name: 'NIST 800-53',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.nist_800_53',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'gdpr': {
//     type: 'event',
//     service: 'GDPR',
//     name: 'GDPR',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.gdpr',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'hipaa': {
//     type: 'event',
//     service: 'HIPAA',
//     name: 'HIPAA',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.hipaa',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'gpg-13': {
//     type: 'event',
//     service: 'GPG',
//     name: 'GPG 13',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.gpg13',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'DPDP': {
//     type: 'event',
//     service: 'DPDP',
//     name: 'DPDP',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.dpdp',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   'CERT': {
//     type: 'event',
//     service: 'CERT',
//     name: 'CERT',
//     defaultColumns: [
//       'id',
//       'timestamp',
//       'agent.name',
//       'rule.cert',
//       'rule.description',
//       'rule.level',
//       'rule.id',
//     ],
//   },
//   // Inventory exports — same endpoints SIEM uses on Agents / Network Inventory pages (XLSX only).
//   'agent-inventory': {
//     type: 'inventory',
//     service: 'agentInventory',
//     name: 'Agent Inventory',
//     downloadPath: '/tbsiem/inventory/agentList/download',
//     exportColumns: [
//       'IP',
//       'ID',
//       'Name',
//       'Node Name',
//       'Status',
//       'Group',
//       'Last Keep Alive',
//       'Date Added',
//       'OS Platform',
//     ],
//     searchPlaceholder: 'Search by name, id, IP, OS, status, group...',
//     description: 'Fleet agent list export from tbSIEM inventory (Excel).',
//   },
//   'network-inventory': {
//     type: 'inventory',
//     service: 'networkInventory',
//     name: 'Network Inventory',
//     downloadPath: '/tbsiem/ESMV/agentSources/download',
//     exportColumns: [
//       'IP',
//       'Source Name',
//       'Source Type',
//       'Description',
//       'Doc Count',
//       'Status',
//       'Last Seen At',
//     ],
//     searchPlaceholder: 'Search network sources...',
//     description: 'Active/inactive network sources export from tbSIEM (Excel).',
//   },
// };

// // tbSOAR default report templates — download via /tbsoar/v1/reports/:id/download
// // with optional date_range / start_date / end_date / relative_time query overrides.
// export const SOAR_REPORT_CONFIG = {
//   'incident-summary': {
//     type: 'soar',
//     service: 'incidentSummary',
//     module: 'incident_summary',
//     name: 'Incident Summary',
//     // Must match tbSOAR seeded template `name` from GET /tbsoar/v1/reports
//     templateName: 'Incident Summary Report',
//     defaultFormat: 'csv',
//     description: 'Incident management overview from tbSOAR (IM incidents).',
//     exportColumns: [
//       'Incident ID',
//       'Name',
//       'Source',
//       'SIEM Rule ID',
//       'External ID',
//       'Label',
//       'Event Type',
//       'Severity',
//       'Status',
//       'Assigned Analyst',
//       'Created Time',
//       'Resolved Time',
//       'Resolution Duration (seconds)',
//     ],
//   },
//   'playbook-execution': {
//     type: 'soar',
//     service: 'playbookExecutionSummary',
//     module: 'playbook_execution_summary',
//     name: 'Playbook Execution',
//     // Must match tbSOAR seeded template `name` from GET /tbsoar/v1/reports
//     templateName: 'Playbook Execution Summary Report',
//     defaultFormat: 'pdf',
//     description: 'Playbook execution performance from tbSOAR (PM executions).',
//     exportColumns: [
//       'Execution ID',
//       'Playbook Name',
//       'Incident ID',
//       'Scope',
//       'Triggered By',
//       'Execution Status',
//       'Start Time',
//       'End Time',
//       'Execution Duration (seconds)',
//     ],
//   },
// };

// /** Unified catalog id → report config (SIEM event/inventory + SOAR defaults). */
// export const REPORT_CONFIG = {
//   ...SIEM_REPORT_CONFIG,
//   ...SOAR_REPORT_CONFIG,
// };

// /** SOAR default-report relative presets (matches tbSOAR API date_range). */
// export const SOAR_REPORT_RELATIVE_OPTIONS = [
//   { label: 'Last 24 hours', value: '24h' },
//   { label: 'Last 7 days', value: '7d' },
//   { label: 'Last 30 days', value: '30d' },
//   { label: 'Last 60 days', value: '60d' },
// ];

// export const mapRelativeToSoarDateRange = (relative) => {
//   switch (String(relative || '').toLowerCase()) {
//     case '24h':
//       return '24H';
//     case '7d':
//       return '7D';
//     case '30d':
//       return '30D';
//     case '60d':
//       return '60D';
//     default:
//       return null;
//   }
// };

// export const mapTimeRangeTypeToSoarDateRange = (timeRangeType) => {
//   switch (timeRangeType) {
//     case 'last_24_hours':
//       return '24H';
//     case 'last_7_days':
//       return '7D';
//     case 'last_30_days':
//       return '30D';
//     case 'last_60_days':
//       return '60D';
//     default:
//       return null;
//   }
// };

// export const MAX_SCHEDULE_RECIPIENT_EMAILS = 5;

// // Same RBAC roles SIEM uses to gate schedule create/pause/edit/delete actions.
// export const ADMIN_ROLES = ['admin', 'super_admin', 'tbsiemadmin', 'cyb.admin'];

// export const FREQUENCY_OPTIONS = [
//   { value: 'daily', label: 'Daily' },
//   { value: 'weekly', label: 'Weekly' },
//   { value: 'monthly', label: 'Monthly' },
//   { value: 'custom', label: 'Custom (cron expression)' },
// ];

// export const buildCronExpression = (frequency, time, customCron) => {
//   if (frequency === 'custom') {
//     return customCron?.trim();
//   }
//   const [hourStr, minuteStr] = time.split(':');
//   const hour = parseInt(hourStr, 10);
//   const minute = parseInt(minuteStr, 10);

//   switch (frequency) {
//     case 'daily':
//       return `${minute} ${hour} * * *`;
//     case 'weekly':
//       // every Sunday at given time
//       return `${minute} ${hour} * * 0`;
//     case 'monthly':
//       // 1st of every month at given time
//       return `${minute} ${hour} 1 * *`;
//     default:
//       return `${minute} ${hour} * * *`;
//   }
// };

// // tbSOAR report-schedules expect execution_time as HH:MM:SS.
// export const normalizeExecutionTime = (time) => {
//   const value = String(time || '').trim();
//   if (!value) return '';
//   const [hour = '00', minute = '00', second = '00'] = value.split(':');
//   const pad = (part) => String(part).padStart(2, '0');
//   return `${pad(hour)}:${pad(minute)}:${pad(second)}`;
// };

// // Convert an ISO/date string to a YYYY-MM-DD window bound for schedule payloads.
// export const toReportDateOnly = (value) => {
//   if (!value) return null;
//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) {
//     const str = String(value);
//     return str.length >= 10 ? str.slice(0, 10) : null;
//   }
//   return date.toISOString().slice(0, 10);
// };

// export const mapRelativeToTimeRangeType = (relative) => {
//   switch (relative) {
//     case '15m':
//       return 'last_15_minutes';
//     case '30m':
//       return 'last_30_minutes';
//     case '1h':
//       return 'last_1_hour';
//     case '24h':
//       return 'last_24_hours';
//     case '7d':
//       return 'last_7_days';
//     case '30d':
//       return 'last_30_days';
//     case '60d':
//       return 'last_60_days';
//     case '90d':
//       return 'last_90_days';
//     case '365d':
//       return 'last_1_year';
//     default:
//       return 'last_24_hours';
//   }
// };

// Maps CyberSIO report catalog ids to tbSIEM report services and defaults.
// Event reports use /tbsiem/download/csv|pdf. Inventory reports use dedicated Excel export APIs.

// Locked filters are pre-applied per report and cannot be edited or removed in the UI.
const ruleGroupsLockedFilter = (value) => ({
  field: 'rule.groups',
  operator: 'is',
  value,
  values: [],
  startValue: '',
  endValue: '',
  query: `rule.groups: ${value}`,
  customLabel: 'rule.groups',
  locked: true,
});

export const SIEM_REPORT_CONFIG = {
  'security-event': {
    type: 'event',
    service: 'securityEvents',
    name: 'Security Events',
    defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
  },
  // Same securityEvents service as security-event; only differ by a locked rule.groups filter.
  'authentication-failed': {
    type: 'event',
    service: 'securityEvents',
    name: 'Authentication Failed',
    defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
    defaultFilters: [ruleGroupsLockedFilter('authentication_failed')],
  },
  'authentication-success': {
    type: 'event',
    service: 'securityEvents',
    name: 'Authentication Success',
    defaultColumns: ['id', 'timestamp', 'agent.name', 'rule.description', 'rule.level', 'rule.id'],
    defaultFilters: [ruleGroupsLockedFilter('authentication_success')],
  },
  'mitre-attack': {
    type: 'event',
    service: 'mitreAttackCorrelation',
    name: 'MITRE ATT&CK',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.mitre.id',
      'rule.mitre.tactic',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'file-integrity': {
    type: 'event',
    service: 'fileIntegrityMonitoring',
    name: 'File Integrity',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'syscheck.path',
      'syscheck.event',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'malware-detection': {
    type: 'event',
    service: 'malwareDetection',
    name: 'Malware Detection',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'data.title',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'system-configuration': {
    type: 'event',
    service: 'systemConfiguration',
    name: 'System Configuration',
    defaultColumns: [
      'id',
      'timestamp',
      'data.sca.check.title',
      'data.sca.check.file',
      'data.sca.check.result',
      'data.sca.policy',
      'rule.description',
    ],
  },
  // Compliance event reports — service ids match tbSIEM download/csv|pdf.
  'pci-dss': {
    type: 'event',
    service: 'PCI',
    name: 'PCI-DSS',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.pci_dss',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'nist-800-53': {
    type: 'event',
    service: 'NIST',
    name: 'NIST 800-53',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.nist_800_53',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'gdpr': {
    type: 'event',
    service: 'GDPR',
    name: 'GDPR',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.gdpr',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'hipaa': {
    type: 'event',
    service: 'HIPAA',
    name: 'HIPAA',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.hipaa',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'gpg-13': {
    type: 'event',
    service: 'GPG',
    name: 'GPG 13',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.gpg13',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'DPDP': {
    type: 'event',
    service: 'DPDP',
    name: 'DPDP',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.dpdp',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  'CERT': {
    type: 'event',
    service: 'CERT',
    name: 'CERT',
    defaultColumns: [
      'id',
      'timestamp',
      'agent.name',
      'rule.cert',
      'rule.description',
      'rule.level',
      'rule.id',
    ],
  },
  // Inventory exports — same endpoints SIEM uses on Agents / Network Inventory pages (XLSX only).
  'agent-inventory': {
    type: 'inventory',
    service: 'agentInventory',
    name: 'Agent Inventory',
    downloadPath: '/tbsiem/inventory/agentList/download',
    exportColumns: [
      'IP',
      'ID',
      'Name',
      'Node Name',
      'Status',
      'Group',
      'Last Keep Alive',
      'Date Added',
      'OS Platform',
    ],
    searchPlaceholder: 'Search by name, id, IP, OS, status, group...',
    description: 'Fleet agent list export from tbSIEM inventory (Excel).',
  },
  'network-inventory': {
    type: 'inventory',
    service: 'networkInventory',
    name: 'Network Inventory',
    downloadPath: '/tbsiem/ESMV/agentSources/download',
    exportColumns: [
      'IP',
      'Source Name',
      'Source Type',
      'Description',
      'Doc Count',
      'Status',
      'Last Seen At',
    ],
    searchPlaceholder: 'Search network sources...',
    description: 'Active/inactive network sources export from tbSIEM (Excel).',
  },
};

// tbSOAR default report templates — download via /tbsoar/v1/reports/:id/download
// with optional date_range / start_date / end_date / relative_time query overrides.
export const SOAR_REPORT_CONFIG = {
  'incident-summary': {
    type: 'soar',
    service: 'incidentSummary',
    module: 'incident_summary',
    name: 'Incident Summary',
    // Must match tbSOAR seeded template `name` from GET /tbsoar/v1/reports
    templateName: 'Incident Summary Report',
    defaultFormat: 'csv',
    description: 'Incident management overview from tbSOAR (IM incidents).',
    exportColumns: [
      'Incident ID',
      'Name',
      'Source',
      'SIEM Rule ID',
      'External ID',
      'Label',
      'Event Type',
      'Severity',
      'Status',
      'Assigned Analyst',
      'Created Time',
      'Resolved Time',
      'Resolution Duration (seconds)',
    ],
  },
  'playbook-execution': {
    type: 'soar',
    service: 'playbookExecutionSummary',
    module: 'playbook_execution_summary',
    name: 'Playbook Execution',
    // Must match tbSOAR seeded template `name` from GET /tbsoar/v1/reports
    templateName: 'Playbook Execution Summary Report',
    defaultFormat: 'pdf',
    description: 'Playbook execution performance from tbSOAR (PM executions).',
    exportColumns: [
      'Execution ID',
      'Playbook Name',
      'Incident ID',
      'Scope',
      'Triggered By',
      'Execution Status',
      'Start Time',
      'End Time',
      'Execution Duration (seconds)',
    ],
  },
};

/** Unified catalog id → report config (SIEM event/inventory + SOAR defaults). */
export const REPORT_CONFIG = {
  ...SIEM_REPORT_CONFIG,
  ...SOAR_REPORT_CONFIG,
};

/** SOAR default-report relative presets (matches tbSOAR API date_range). */
export const SOAR_REPORT_RELATIVE_OPTIONS = [
  { label: 'Last 24 hours', value: '24h' },
  { label: 'Last 7 days', value: '7d' },
  { label: 'Last 30 days', value: '30d' },
  { label: 'Last 60 days', value: '60d' },
];

export const mapRelativeToSoarDateRange = (relative) => {
  switch (String(relative || '').toLowerCase()) {
    case '24h':
      return '24H';
    case '7d':
      return '7D';
    case '30d':
      return '30D';
    case '60d':
      return '60D';
    default:
      return null;
  }
};

export const mapTimeRangeTypeToSoarDateRange = (timeRangeType) => {
  switch (timeRangeType) {
    case 'last_24_hours':
      return '24H';
    case 'last_7_days':
      return '7D';
    case 'last_30_days':
      return '30D';
    case 'last_60_days':
      return '60D';
    default:
      return null;
  }
};

export const MAX_SCHEDULE_RECIPIENT_EMAILS = 5;

// Same RBAC roles SIEM uses to gate schedule create/pause/edit/delete actions.
export const ADMIN_ROLES = ['admin', 'super_admin', 'tbsiemadmin', 'cyb.admin'];

export const FREQUENCY_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom (cron expression)' },
];

export const buildCronExpression = (frequency, time, customCron) => {
  if (frequency === 'custom') {
    return customCron?.trim();
  }
  const [hourStr, minuteStr] = time.split(':');
  const hour = parseInt(hourStr, 10);
  const minute = parseInt(minuteStr, 10);

  switch (frequency) {
    case 'daily':
      return `${minute} ${hour} * * *`;
    case 'weekly':
      // every Sunday at given time
      return `${minute} ${hour} * * 0`;
    case 'monthly':
      // 1st of every month at given time
      return `${minute} ${hour} 1 * *`;
    default:
      return `${minute} ${hour} * * *`;
  }
};

// tbSOAR report-schedules expect execution_time as HH:MM:SS.
export const normalizeExecutionTime = (time) => {
  const value = String(time || '').trim();
  if (!value) return '';
  const [hour = '00', minute = '00', second = '00'] = value.split(':');
  const pad = (part) => String(part).padStart(2, '0');
  return `${pad(hour)}:${pad(minute)}:${pad(second)}`;
};

// Convert an ISO/date string to a YYYY-MM-DD window bound for schedule payloads.
export const toReportDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const str = String(value);
    return str.length >= 10 ? str.slice(0, 10) : null;
  }
  return date.toISOString().slice(0, 10);
};

export const mapRelativeToTimeRangeType = (relative) => {
  switch (relative) {
    case '15m':
      return 'last_15_minutes';
    case '30m':
      return 'last_30_minutes';
    case '1h':
      return 'last_1_hour';
    case '24h':
      return 'last_24_hours';
    case '7d':
      return 'last_7_days';
    case '30d':
      return 'last_30_days';
    case '60d':
      return 'last_60_days';
    case '90d':
      return 'last_90_days';
    case '365d':
      return 'last_1_year';
    default:
      return 'last_24_hours';
  }
};

