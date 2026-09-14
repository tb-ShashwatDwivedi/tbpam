import { CustomIcon } from "../components/Buttons/Buttons";

// Radix UI Icons
import {
  HomeIcon,
  BarChartIcon as AssessmentIcon,
  ActivityLogIcon as TimelineIcon,
  CalendarIcon as EventAvailableIcon,
  StopwatchIcon as AlarmIcon,
  SlashIcon as DoDisturbOffIcon,
  PersonIcon as PeopleIcon,
  GearIcon as ConstructionIcon,
  HeartIcon as MonitorHeartIcon,
  ExclamationTriangleIcon as DangerousIcon,
  ActivityLogIcon as NetworkPingIcon,
  StackIcon as DataArrayIcon,
  ArchiveIcon as InventoryIcon,
  MagicWandIcon as PsychologyIcon,
  PinTopIcon as WhereToVoteIcon,
  RowsIcon as WorkspacesIcon,
  RocketIcon as MilitaryTechIcon,
  BarChartIcon as QueryStatsIcon,
} from "@radix-ui/react-icons";

let TBXMS_API_TOKEN = localStorage.getItem("access_token");
export default TBXMS_API_TOKEN;
export const weekdays_arr = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const default_weekDay = "Monday";
export const default_monthDay = "1";
export const default_frequency_time = "23:59:00";
export const OPENNMS_URL_LOCAL = localStorage.getItem("TBXMS_TOOL_IP");
export const OPENNMS_AUTH_TOKEN = "Basic YWRtaW46YWRtaW4=";
export const ENCRYPTION_KEY = "rp!1OOxHteR{!TOy~4!W'z2GpoUua(E]";
// export const TBXMS_BACKEND_IP = localStorage.getItem("TBXMS_BACKEND_IP")
export const TBXMS_BACKEND_IP =
  localStorage.getItem("BACKEND_URL") || "https://192.168.0.24:9001";
export const TOAST_ERROR_CONFIG = {
  toast: true,
  position: "bottom-right",
  showConfirmButton: false,
  timer: 3000,
  color: "black",
  iconColor: "red",
};
export const DURATION_ARR = [
  {
    label: "Last 6 hours",
    value: 6,
  },
  {
    label: "Last 12 hours",
    value: 12,
  },
  {
    label: "Last 24 hours",
    value: 24,
  },
  {
    label: "Last 1 week",
    value: "168",
  },
];
export const ALLOWED_IMG_TYPES = ["image/jpeg", "image/png", "image/jpg"];
export const LOGO_MAX_SIZE = "2097152"; // this value is in bytes
export const PERFORMANCE_MONTH_RANGE = 3; // 3 months rage calender will display
export const STATUS_ARR = [
  {
    label: "Active",
    value: true,
  },
  {
    label: "Inactive",
    value: false,
  },
];
export const USER_ROLE = [
  {
    label: "admin",
    value: "admin",
  },
  {
    label: "user",
    value: "user",
  },
];

export const PERFORMANCE_ENDTIME_DIFF = 5; //  in  minutes
export const DATETIME_ARR = [
  // Custom Date time dropdown array to be visible in Performance Dashboard
  {
    id: 1,
    label: "Last 15 minutes",
    value: 15 + PERFORMANCE_ENDTIME_DIFF,
    unit: "m",
  },
  {
    id: 2,
    label: "Last 30 minutes",
    value: 30 + PERFORMANCE_ENDTIME_DIFF,
    unit: "m",
  },
  {
    id: 3,
    label: "Last 1 Hour",
    value: 60 + PERFORMANCE_ENDTIME_DIFF,
    unit: "m",
  },
  {
    id: 4,
    label: "Last 2 Hour",
    value: 120 + PERFORMANCE_ENDTIME_DIFF,
    unit: "m",
  },
  {
    id: 5,
    label: "Last 6 Hour",
    value: 360 + PERFORMANCE_ENDTIME_DIFF,
    unit: "m",
  },
  {
    id: 6,
    label: "Custom",
    value: "custom",
    unit: "",
  },
];

export const DEVICE_TYPE_LIST = [
  {
    label: "Linux",
    value: "linux",
    path: "/linuxPerformance",
    show: true,
  },
  {
    label: "Physical Server",
    value: "physical_server",
    path: "/physicalServerPerformance",
    show: true,
  },
  {
    label: "Firewall",
    value: "firewall",
    path: "/firewallPerformance",
    show: true,
  },
  {
    label: "Switch",
    value: "switch",
    path: "/switchPerformance",
    show: true,
  },
  {
    label: "Storage",
    value: "storage",
    path: "/storagePerformance",
    show: false,
  },
  {
    label: "UPS",
    value: "ups",
    path: "/upsPerformance",
    show: true,
  },
  {
    label: "SAN Switch",
    value: "san_switch",
    path: "/sanSwitchPerformance",
    show: false,
  },
  {
    label: "Load Balancer",
    value: "load_balancer",
    path: "/loadBalancerPerformance",
    show: false,
  },
  {
    label: "Router",
    value: "router",
    path: "/routerPerformance",
    show: true,
  },
  {
    label: "Windows",
    value: "windows",
    path: "/windowsPerformance",
    show: true,
  },
];
export const CPU_UTILIZE_LABEL = ["cpu_usage"];
export const DISK_LABEL = ["total", "used"];
export const MEMORY_LABEL = ["total", "free"];
export const CPU_LOAD_LABEL = [
  "load_average1",
  "load_average5",
  "load_average15",
];

export const POLLED_DATA_TEXT = {
  label: "Realtime Data",
  desc: "Realtime data will auto refresh in 10 sec",
};
export const HTTP_HEADER_CONFIG = {
  Accept: "application/json",
  "Content-Type": "application/json",
  Authorization: "Bearer " + TBXMS_API_TOKEN,
};

export const ROWS_LIMIT_PER_PAGE = 20; // default results per page
export const PAGINATION_OPTIONS = [10, 20, 100]; // list of result per page
export const PASSWORD_VALIDATION = {
  pattern:
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])[A-Za-z\d!@#$%^&*]{8,}$/,
  message:
    "Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one digit, and one special character (!@#$%^&*)",
};
export const PERFORMANCE_DATA_INTERVAL = 10000; // 10seconds
export const AUTO_REFRESH_DATA_INTERVAL = 60000; // 60seconds
export const ERROR_TEXT = "Something went wrong";
export const SEVERITY_LEGEND = [
  {
    severity: "Critical",
    desc: "This alarm means numerous devices on the network are affected by the alarm. Everyone who can should stop what they are doing and focus on fixing the problem.",
  },
  {
    severity: "Major",
    desc: "A device is completely down or in danger of going down. Attention needs to be paid to this problem immediately.",
  },
  {
    severity: "Minor",
    desc: "A part of a device (a service, and interface, a power supply, etc.) has stopped functioning. The device needs attention.",
  },
  {
    severity: "Warning",
    desc: "An alarm has occurred that may require action. This severity can also be used to indicate a condition that should be noted (logged) but does not require direct action.",
  },
  {
    severity: "Indeterminate",
    desc: "No Severity could be associated with this alarm.",
  },
  {
    severity: "Normal",
    desc: "Informational message. No action required.",
  },
  {
    severity: "Cleared",
    desc: "This alarm indicates that a prior error condition has been corrected and service is restored.",
  },
];
// ⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠ PLEASE DO NOT CHANGE ABOVE THIS LINE ⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠⚠

// WHILE CHANGING SOMETHING PLEASE BE CAREFUL. IN CASE OF ANY DOUBT PLEASE CONTACT DEV TEAM FIRST

export const FIREWALL_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const SWITCH_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const STORAGE_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const UPS_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const SAN_SWITCH_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const LOAD_BALANCER_REQUISITION = []; // set requistions like this ["REQ-1", "REQ-2", "REQ-3", "REQ-4"]
export const PHYSICAL_REQUISITION = [
  {
    label: "DCHVSERVER-01",
    value: 1656925480819,
  },
  {
    label: "DCHVSERVER-02",
    value: 1656925527570,
  },
  {
    label: "DCHVSERVER-03",
    value: 1656925561078,
  },
  {
    label: "i2V-VMS",
    value: 1656925598674,
  },
  {
    label: "Database-SRV",
    value: 1656925640056,
  },
  {
    label: "ATCS-VISSIM",
    value: 1656925680028,
  },
  {
    label: "ATCS-SRV",
    value: 1656925713921,
  },
];

export const REACT_APP_MAX_NODE_COUNT = 13; // please set Nodes Count as per site agreement
export const SIDEBAR_MENU = [
  {
    id: 1,
    label: "Dashboard",
    link: "/dashboard",
    icon: (
      <CustomIcon title="Dashboard">
        <HomeIcon />
      </CustomIcon>
    ),
    item_name: "dashboard",
    show: true, // don't change this
    roles: ["user", "admin"],
  },
  {
    id: 2,
    label: "Performance Dashboard",
    link: "/performanceDashboard",
    icon: (
      <CustomIcon title="Performance Dashboard">
        <AssessmentIcon />
      </CustomIcon>
    ),
    item_name: "performance_dashboard_menu",
    show: true, // don't change this
    roles: ["user", "admin"],
  },
  {
    id: 3,
    label: "Fault Overview",
    link: "/home",
    icon: (
      <CustomIcon title="Fault Overview">
        <DangerousIcon />
      </CustomIcon>
    ),
    item_name: "fault_overview_menu",
    show: false, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 5,
    label: "Node Inventory",
    link: "/nodes",
    icon: (
      <CustomIcon title="Node Management">
        <InventoryIcon />
      </CustomIcon>
    ),
    item_name: "node_availability_menu",
    show: false, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 6,
    label: "Topology",
    link: "/topology",
    icon: (
      <CustomIcon title="Topology">
        <TimelineIcon />
      </CustomIcon>
    ),
    item_name: "topology_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 7,
    label: "Events",
    link: "/nodeEvents",
    icon: (
      <CustomIcon title="Events">
        <EventAvailableIcon />
      </CustomIcon>
    ),
    item_name: "event_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 8,
    label: "Alarms",
    link: "/nodeAlarms",
    icon: (
      <CustomIcon title="Alarms">
        <AlarmIcon />
      </CustomIcon>
    ),
    item_name: "alarm_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 9,
    label: "Outages",
    link: "/nodeOutages",
    icon: (
      <CustomIcon title="Outages">
        <DoDisturbOffIcon />
      </CustomIcon>
    ),
    item_name: "outage_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 10,
    label: "Reports",
    link: "/reports",
    icon: (
      <CustomIcon title="Reports">
        <AssessmentIcon />
      </CustomIcon>
    ),
    item_name: "report_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 11,
    label: "Users",
    link: "/users",
    icon: (
      <CustomIcon title="Users">
        <PeopleIcon />
      </CustomIcon>
    ),
    item_name: "user_management_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 12,
    label: "Troubleshoot Tools",
    link: "/troubleshoot",
    icon: (
      <CustomIcon title="Troubleshoot Tools">
        <ConstructionIcon />
      </CustomIcon>
    ),
    item_name: "troubleshoot_tool_menu",
    show: false, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 13,
    label: "Baseline SLA",
    link: "/baselinesla",
    icon: (
      <CustomIcon title="Baseline SLA">
        <MonitorHeartIcon />
      </CustomIcon>
    ),
    item_name: "baseline_sla_menu",
    show: false, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 14,
    label: "Node Availability",
    link: "/nodesavailability",
    icon: (
      <CustomIcon title="Node Availability">
        <NetworkPingIcon />
      </CustomIcon>
    ),
    item_name: "node_availability_menu",
    show: false, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 15,
    label: "Master Data",
    link: "/masterData",
    icon: (
      <CustomIcon title="Master Data Management">
        <DataArrayIcon />
      </CustomIcon>
    ),
    item_name: "master_data_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 16,
    label: "Roles",
    link: "/roles",
    icon: (
      <CustomIcon title="Roles Management">
        <PsychologyIcon />
      </CustomIcon>
    ),
    item_name: "role_management_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 17,
    label: "Nodes Management",
    link: "/nodesManagement",
    icon: (
      <CustomIcon title="Nodes Management">
        <InventoryIcon />
      </CustomIcon>
    ),
    item_name: "node_management_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 18,
    label: "Privileges",
    link: "/privileges",
    icon: (
      <CustomIcon title="Privileges">
        <MilitaryTechIcon />
      </CustomIcon>
    ),
    item_name: "privilege_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 18,
    label: "Category Management",
    link: "/categorymanagement",
    icon: (
      <CustomIcon title="Category Management">
        <WorkspacesIcon />
      </CustomIcon>
    ),
    item_name: "category_management_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
  {
    id: 19,
    label: "Monitoring Locations",
    link: "/monitoringlocations",
    icon: (
      <CustomIcon title="Monitoring Locations">
        <WhereToVoteIcon />
      </CustomIcon>
    ),
    item_name: "monitoring_location_menu",
  },
  {
    id: 20,
    label: "RCA",
    link: "/rca",
    icon: (
      <CustomIcon title="Root Cause Analysis">
        <QueryStatsIcon />
      </CustomIcon>
    ),
    item_name: "rca_menu",
    show: true, // set false to hide this menu from sidebar
    roles: ["user", "admin"],
  },
];

export const OS_TYPE = [
  {
    label: "Windows",
    value: "windows",
  },
  {
    label: "Linux",
    value: "linux",
  },
];

export const BAR_WIDTH = 20; // width of bar graph chart
