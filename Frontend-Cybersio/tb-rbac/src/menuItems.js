import { LayoutDashboard as Dashboard, Search, Section as Security, FileWarning as Warning, Settings, Cloud, Expand as ExpandLess, Expand as ExpandMore, Shield, Bug, FileText, Activity, Lock, Globe, Server, Github, Briefcase, ChevronRight, ChevronDown } from 'lucide-react';

export const menuItems = [
    {
        id: 'dashboard',
        title: 'Dashboard',
        icon: Dashboard,
        path: '/siem/Dashboard'
    },
    {
        id: 'discover',
        title: 'Discover',
        icon: Search,
        path: '/siem/discover',
        module: 'discover'
    },
    {
        id: 'endpoint-security',
        title: 'Endpoint Security',
        icon: Shield,
        module: 'endpointSecurity',
        children: [
            {
                id: 'system-config',
                title: 'System Configuration',
                path: '/siem/systemConfiguration',
                icon: Settings,
                
            },
            {
                id: 'malware-detection',
                title: 'Malware Detection',
                path: '/siem/malwareDetection',
                icon: Bug,
                
            },
            {
                id: 'file-integrity',
                title: 'File Integrity',
                path: '/siem/fileIntegrityMonitoring',
                icon: FileText,
               
            }
        ]
    },
    {
        id: 'threat-detection',
        title: 'Threat Detection',
        icon: Warning,
        module: 'threatDetection',
        children: [
            {
                id: 'security-events',
                title: 'Security Events',
                path: '/siem/securityEvents',
                icon: Activity,
                
            },
            {
                id: 'vulnerability-detection',
                title: 'Vulnerability Detection',
                path: '/siem/vulnerablilityDetection',
                icon: Bug,
                
            },
            {
                id: 'mitre-attack',
                title: 'MITRE ATT&CK',
                path: '/siem/mitreAttackCorrelation',
                icon: Shield,
                
            }
        ]
    },
    {
        id: 'security-operations',
        title: 'Security Operations',
        icon: Security,
        module: 'securityOperations',
        children: [
            {
                id: 'pci-dss',
                title: 'PCI-DSS',
                path: '/siem/PCI',
                icon: Lock,
                
            },
            {
                id: 'nist-800-53',
                title: 'NIST 800-53',
                path: '/siem/NIST',
                icon: FileText,
                
            },
            {
                id: 'gdpr',
                title: 'GDPR',
                path: '/siem/GDPR',
                icon: Globe,
                
            },
            {
                id: 'hipaa',
                title: 'HIPAA',
                path: '/siem/HIPAA',
                icon: Briefcase,
               
            },
            {
                id: 'tsc',
                title: 'TSC',
                path: '/siem/TSC',
                icon: Settings,
               
            }
        ]
    },
    {
        id: 'cloud-security',
        title: 'Cloud Security',
        icon: Cloud,
        module: 'cloudSecurity',
        children: [
            {
                id: 'aws',
                title: 'AWS',
                path: '/siem/aws',
                icon: Server,
               
            },
            {
                id: 'google-cloud',
                title: 'Google Cloud',
                path: '/siem/googleCloud',
                icon: Cloud,
                
            },
            {
                id: 'docker',
                title: 'Docker',
                path: '/siem/docker',
                icon: Server,
                
            },
            {
                id: 'github',
                title: 'GitHub',
                path: '/siem/gitHub',
                icon: Github,
                
            },
            {
                id: 'office365',
                title: 'Office 365',
                path: '/siem/office365',
                icon: Briefcase,
               
            }
        ]
    }
];