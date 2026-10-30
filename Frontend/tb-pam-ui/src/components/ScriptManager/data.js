export const SCRIPT_TYPES = [
  { label: 'Bash', value: 'Bash' },
  { label: 'Python', value: 'Python' },
  { label: 'PowerShell', value: 'PowerShell' },
  { label: 'Ruby', value: 'Ruby' },
];

/** Create / edit script modal — supported runtimes only */
export const CREATE_SCRIPT_TYPES = [
  { label: 'Bash', value: 'Bash' },
  { label: 'PowerShell', value: 'PowerShell' },
];
export const ALL_ASSETS = [
  { id: 1,  name: 'AD_RDP',               protocol: 'rdp' },
  { id: 4,  name: 'vault-server19',        protocol: 'ssh' },
  { id: 11, name: 'tbPAM_Server_183',      protocol: 'ssh' },
  { id: 15, name: 'koko',                  protocol: 'ssh' },
  { id: 16, name: 'tbnac2.techbridge.biz', protocol: 'ssh' },
  { id: 26, name: 'vault test 183',        protocol: 'ssh' },
  { id: 39, name: 'hitman3',               protocol: 'ssh' },
];

export const DUMMY_DEVICES = [
  { id: 1,  name: 'AD_RDP',               protocol: 'rdp', ip: '10.0.1.10', os: 'Windows Server 2022', status: 'online'  },
  { id: 4,  name: 'vault-server19',        protocol: 'ssh', ip: '10.0.1.19', os: 'Ubuntu 22.04',        status: 'online'  },
  { id: 11, name: 'tbPAM_Server_183',      protocol: 'ssh', ip: '10.0.2.183',os: 'CentOS 8',            status: 'online'  },
  { id: 15, name: 'koko',                  protocol: 'ssh', ip: '10.0.3.15', os: 'Debian 11',           status: 'online'  },
  { id: 16, name: 'tbnac2.techbridge.biz', protocol: 'ssh', ip: '10.0.3.16', os: 'Ubuntu 20.04',        status: 'offline' },
  { id: 26, name: 'vault test 183',        protocol: 'ssh', ip: '10.0.4.26', os: 'RHEL 9',              status: 'online'  },
  { id: 39, name: 'hitman3',               protocol: 'ssh', ip: '10.0.5.39', os: 'Ubuntu 22.04',        status: 'online'  },
];

export const DUMMY_SCRIPTS = [
  {
    id: 's-001',
    name: 'System Health Check',
    type: 'Bash',
    description: 'Collects CPU, memory, and disk usage metrics from target hosts.',
    tags: ['monitoring', 'health'],
    content: `#!/bin/bash
echo "=== CPU Usage ===" && top -bn1 | grep "Cpu(s)"
echo "=== Memory ===" && free -h
echo "=== Disk ===" && df -h`,
    allowedAssets: [4, 11, 26],
    createdAt: '2025-11-10',
    lastRun: '2026-03-28 14:22',
    runCount: 142,
  },
  {
    id: 's-002',
    name: 'User Account Audit',
    type: 'Python',
    description: 'Lists all local user accounts and their last login timestamps.',
    tags: ['audit', 'compliance'],
    content: `import subprocess, json
result = subprocess.run(['getent', 'passwd'], capture_output=True, text=True)
for line in result.stdout.splitlines():
    parts = line.split(':')
    print(json.dumps({'user': parts[0], 'uid': parts[2]}))`,
    allowedAssets: [11, 15],
    createdAt: '2025-12-01',
    lastRun: '2026-03-30 09:15',
    runCount: 87,
  },
  {
    id: 's-003',
    name: 'Windows Patch Status',
    type: 'PowerShell',
    description: 'Queries Windows Update status and lists pending patches.',
    tags: ['patching', 'windows'],
    content: `Get-WindowsUpdate -MicrosoftUpdate -IsInstalled:$false |
  Select-Object Title, KBArticleIDs, MsrcSeverity |
  ConvertTo-Json`,
    allowedAssets: [1],
    createdAt: '2026-01-15',
    lastRun: '2026-03-31 11:00',
    runCount: 34,
  },
  {
    id: 's-004',
    name: 'SSL Certificate Expiry Check',
    type: 'Bash',
    description: 'Checks SSL certificate expiry dates across all web servers.',
    tags: ['security', 'ssl', 'monitoring'],
    content: `#!/bin/bash
DOMAINS=("example.com" "api.example.com" "admin.example.com")
for domain in "\${DOMAINS[@]}"; do
  expiry=$(echo | openssl s_client -servername "$domain" -connect "$domain:443" 2>/dev/null | openssl x509 -noout -enddate)
  echo "$domain: $expiry"
done`,
    allowedAssets: [4, 16, 26],
    createdAt: '2026-02-20',
    lastRun: '2026-03-29 07:00',
    runCount: 210,
  },
  {
    id: 's-005',
    name: 'Service Restart',
    type: 'Bash',
    description: 'Gracefully restarts a specified system service and validates it comes back online.',
    tags: ['operations', 'maintenance'],
    content: `#!/bin/bash
SERVICE=$1
systemctl restart "$SERVICE"
sleep 3
systemctl is-active --quiet "$SERVICE" && echo "OK" || echo "FAILED"`,
    allowedAssets: [11, 39],
    createdAt: '2026-03-01',
    lastRun: '2026-03-25 16:45',
    runCount: 59,
  },
  {
    id: 's-006',
    name: 'Log Cleanup',
    type: 'Bash',
    description: 'Removes log files older than 30 days to free up disk space.',
    tags: ['maintenance', 'storage'],
    content: `#!/bin/bash
find /var/log -type f -name "*.log" -mtime +30 -exec rm -f {} \\;
echo "Cleanup complete."`,
    allowedAssets: [4, 15, 26, 39],
    createdAt: '2026-03-10',
    lastRun: '2026-03-30 02:00',
    runCount: 18,
  },
];

export const DUMMY_EXECUTIONS = [
  {
    id: 'e-001',
    scriptName: 'System Health Check',
    scriptId: 's-001',
    initiatedBy: 'alice',
    devices: ['vault-server19', 'tbPAM_Server_183', 'vault test 183'],
    startedAt: '2026-03-28 14:22:05',
    duration: '12s',
    status: 'success',
    results: {
      'vault-server19':   { status: 'success', output: 'CPU: 12% | Mem: 4.2GB/16GB | Disk: 42%' },
      'tbPAM_Server_183': { status: 'success', output: 'CPU: 8%  | Mem: 3.8GB/16GB | Disk: 38%' },
      'vault test 183':   { status: 'success', output: 'CPU: 25% | Mem: 7.1GB/32GB | Disk: 51%' },
    },
  },
  {
    id: 'e-002',
    scriptName: 'User Account Audit',
    scriptId: 's-002',
    initiatedBy: 'alice',
    devices: ['tbPAM_Server_183', 'koko'],
    startedAt: '2026-03-30 09:15:30',
    duration: '7s',
    status: 'partial',
    results: {
      'tbPAM_Server_183': { status: 'success', output: '14 accounts found' },
      'koko':             { status: 'failed',  output: 'Connection timeout' },
    },
  },
  {
    id: 'e-003',
    scriptName: 'SSL Certificate Expiry Check',
    scriptId: 's-004',
    initiatedBy: 'eve',
    devices: ['vault-server19', 'vault test 183'],
    startedAt: '2026-03-29 07:00:12',
    duration: '5s',
    status: 'success',
    results: {
      'vault-server19': { status: 'success', output: 'example.com: notAfter=Sep 10 2026' },
      'vault test 183': { status: 'success', output: 'api.example.com: notAfter=Aug 22 2026' },
    },
  },
  {
    id: 'e-004',
    scriptName: 'Windows Patch Status',
    scriptId: 's-003',
    initiatedBy: 'charlie',
    devices: ['AD_RDP'],
    startedAt: '2026-03-31 11:00:00',
    duration: '43s',
    status: 'success',
    results: {
      'AD_RDP': { status: 'success', output: '3 patches pending (KB5031354, KB5030219, KB5030216)' },
    },
  },
  {
    id: 'e-005',
    scriptName: 'Log Cleanup',
    scriptId: 's-006',
    initiatedBy: 'dave',
    devices: ['vault-server19', 'koko', 'hitman3'],
    startedAt: '2026-03-30 02:00:01',
    duration: '18s',
    status: 'failed',
    results: {
      'vault-server19': { status: 'failed', output: 'Permission denied: /var/log/secure' },
      'koko':           { status: 'failed', output: 'Permission denied: /var/log/secure' },
      'hitman3':        { status: 'failed', output: 'Command not found: find' },
    },
  },
];
