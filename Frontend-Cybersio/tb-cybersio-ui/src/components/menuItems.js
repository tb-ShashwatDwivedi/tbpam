import {
    Brain,
    CalendarClock,
    FileBarChart,
    FileClock,
    HardDrive,
    LayoutDashboard,
    Logs,
    Settings,
} from "lucide-react";

export const menuItems = [
    {
        id: 1,
        name: 'Dashboard',
        href: '/cybersio',
        icon: LayoutDashboard,
        roles: ['admin', 'user'],
    },
    {
        id: 5,
        name: 'AI SOC Dashboard',
        href: '/cybersio/ai-soc',
        icon: Brain,
        roles: ['admin', 'user'],
    },
    {
        id: 2,
        name: 'Audit Logs',
        href: '/cybersio/auditlogs',
        icon: Logs,
        roles: ['admin', 'user'],
    },
    {
        id: 6,
        name: 'Generate Report',
        href: '/cybersio/reports',
        icon: FileBarChart,
        roles: ['admin', 'user'],
    },
    {
        id: 7,
        name: 'Scheduled Reports',
        href: '/cybersio/reports/scheduled',
        icon: CalendarClock,
        roles: ['admin', 'user'],
    },
    {
        id: 8,
        name: 'Report History',
        href: '/cybersio/reports/history',
        icon: FileClock,
        roles: ['admin', 'user'],
    },
    {
        id: 3,
        name: 'Assets',
        href: '/cybersio/assets',
        icon: HardDrive,
        roles: ['admin', 'user'],
    },
    {
        id: 4,
        name: 'Platform Administration',
        href: '/cybersio/platformAdministration',
        icon: Settings,
        roles: ['super_admin'],
    },
];
// import { Brain, HardDrive, LayoutDashboard, Logs, Settings } from "lucide-react";

// export const menuItems = [
//     {
//         id: 1,
//         name: 'Dashboard',
//         href: '/cybersio',
//         icon: LayoutDashboard,
//         roles: ['admin', 'user'],

//     },
//     {
//         id: 5,
//         name: 'AI SOC Dashboard',
//         href: '/cybersio/ai-soc',
//         icon: Brain,
//         roles: ['admin', 'user'],
//     },
//     {
//         id: 2,
//         name: 'Audit Logs',
//         href: '/cybersio/auditlogs',
//         icon: Logs,
//         roles: ['admin', 'user'],

//     },
//     {
//         id: 3,
//         name: 'Assets',
//         href: '/cybersio/assets',
//         icon: HardDrive,
//         roles: ['admin', 'user'],
//     },
//     {
//         id: 4,
//         name: 'Platform Administration',
//         href: '/cybersio/platformAdministration',
//         icon: Settings,
//         roles: ['super_admin'],
//     },
// ];