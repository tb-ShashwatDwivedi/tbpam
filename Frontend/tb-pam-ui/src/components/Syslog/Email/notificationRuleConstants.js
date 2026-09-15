export const EVENT_TYPE_OPTIONS = [
  { value: "breach_attempt", label: "Breach Attempt" },
  { value: "vault_failure", label: "Vault Failure" },
  { value: "admin_activity", label: "Admin Activity" },
  { value: "command_execution", label: "Command Execution" },
  { value: "vault_out_of_sync", label: "Vault Out of Sync" },
];

export const EVENT_TYPE_LABELS = Object.fromEntries(
  EVENT_TYPE_OPTIONS.map(({ value, label }) => [value, label]),
);
