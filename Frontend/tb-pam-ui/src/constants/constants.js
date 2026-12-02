export const ROLE = {
    SUPER_ADMIN: "tbpamadmin",
    AUDITOR: "tbpamauditer",
    USER: "tbpamuser",
}

export const ROLE_MAPPING = {
    SystemAuditor: "tbpamauditer",
    SystemAdmin: "tbpamadmin",
    User: "tbpamuser",
}

/** Map IAM/display role names to internal PAM role ids for nav and route checks */
export const normalizePamRoles = (roles = []) => {
  if (!Array.isArray(roles)) return [];
  return roles.map((role) => ROLE_MAPPING[role] || role);
};

export const ROLE_OPTIONS = Object.entries(ROLE_MAPPING).map(
  ([label, value]) => ({
    label,
    value,
  })
);
export const DEFAULT_REDIRECT = {
    [ROLE.SUPER_ADMIN]: "/pam",
    [ROLE.USER]: "/pam/workbench/assets",
    [ROLE.AUDITOR]: "/pam/activity/logs",
}

/**
 * Calendar timezone used for every day-granularity window in TBPAM
 * (asset access requests, user account validity).
 *
 * It must match the timezone the backend runs in (PAM_ACCESS_TIMEZONE, the
 * Guacamole container and the Postgres session). Guacamole interprets
 * "valid-from" / "valid-until" in the *user's* timezone, so a user whose
 * timezone differs from the calendar timezone resolves those days one day
 * early or late.
 */
export const PAM_ACCESS_TIMEZONE = "Asia/Kolkata"


/** Bypass shared Sidebar CyberSIO role gate; nav is already filtered by Guacamole perms */
export const SIDEBAR_USER_ROLE = [ROLE.SUPER_ADMIN];

export const ADMIN_ROLES = [ROLE.SUPER_ADMIN]
export const AUDIT_ROLES = [ROLE.SUPER_ADMIN, ROLE.AUDITOR]
export const USER_ROLES = [ROLE.SUPER_ADMIN, ROLE.USER]
export const ALL_ROLES = [ROLE.SUPER_ADMIN, ROLE.USER, ROLE.AUDITOR]
/** Request Access + My Asset Requests: end users and auditors only (not admin) */
export const WORKBENCH_REQUEST_ROLES = [ROLE.USER, ROLE.AUDITOR]

export const COLORS = [
    '#3BA3C6', // Sky Blue
    '#C68642', // Warm Brown
    '#6EC1B2', // Teal Mint
    '#F57F17', // Rich Orange
    '#A25DDC', // Soft Purple
    '#FFB74D', // Light Orange
    '#81C784', // Light Green
    '#FFD166', // Golden Yellow
    '#C94C4C'  // Muted Red
];

export const TIME_OPTION = [
    { label: '1 Hour', value: '1h' },
    { label: '3 Hours', value: '3h' },
    { label: '12 Hours', value: '12h' },
    { label: '1 Day', value: '1D' },
    { label: '2 Days', value: '2D' },
    { label: '3 Days', value: '3D' },
    { label: '5 Days', value: '5D' },
  ]

export const timeframeOptions = [
    { label: '1 Hour', value: '1 hour' },
    { label: '2 Hours', value: '2 hours' },
    { label: '4 Hours', value: '4 hours' },
    { label: '8 Hours', value: '8 hours' },
    { label: '12 Hours', value: '12 hours' },
    { label: '1 Day', value: '1 day' },
    { label: '3 Days', value: '3 days' },
    { label: '5 Days', value: '5 days' },
    { label: '7 Days', value: '7 days' },
  ];

export const SYSTEM_PERMISSIONS = {
  CREATE_USER: 'CREATE_USER',
  CREATE_USER_GROUP: 'CREATE_USER_GROUP',
  CREATE_CONNECTION: 'CREATE_CONNECTION',
  CREATE_CONNECTION_GROUP: 'CREATE_CONNECTION_GROUP',
  CREATE_SHARING_PROFILE: 'CREATE_SHARING_PROFILE',
  AUDIT: 'AUDIT',
  ADMINISTER: 'ADMINISTER',
};

export const PERMISSION_TYPES = {
  /** Full app: requires ADMINISTER system permission */
  ADMINISTER: 'administer',
  /** Audit modules: requires AUDIT or ADMINISTER */
  AUDIT: 'audit',
  /** Asset Connections only: any authenticated user */
  WORKBENCH: 'workbench',
};
