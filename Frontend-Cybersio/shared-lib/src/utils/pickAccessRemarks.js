/**
 * Resolve remarks / decision reason from self-service API payloads (any role).
 */
export function pickAccessRemarks(...sources) {
  const keys = [
    "remarks",
    "remark",
    "decisionReason",
    "decision_reason",
    "decisionRemarks",
    "decision_remarks",
    "requestRemarks",
    "request_remarks",
    "managerRemarks",
    "manager_remarks",
    "userRemarks",
    "user_remarks",
    "approvalRemarks",
    "approval_remarks",
    "grantRemarks",
    "grant_remarks",
    "revokeRemarks",
    "revoke_remarks",
    "comment",
    "comments",
    "notes",
    "note",
  ];

  for (const src of sources) {
    if (!src || typeof src !== "object") continue;
    for (const key of keys) {
      const value = String(src[key] ?? "").trim();
      if (value) return value;
    }
    const nested = [
      src.request,
      src.accessRequest,
      src.access_request,
      src.grantAccessRequest,
      src.grant_access_request,
    ];
    for (const n of nested) {
      if (!n || typeof n !== "object") continue;
      for (const key of keys) {
        const value = String(n[key] ?? "").trim();
        if (value) return value;
      }
    }
  }

  return "";
}
