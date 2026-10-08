export const outcomeLabel = (o) => {
  const map = {
    pam_brokered: 'PAM access',
    pam_brokered_noise: 'PAM access',
    direct_access: 'Direct access',
    suspicious: 'Failed',
    collector_self: 'Safe',
    pending: 'Pending',
  };
  return map[o] || o || '—';
};

export const outcomeClass = (o) => {
  if (o === 'pam_brokered' || o === 'pam_brokered_noise') return 'text-emerald-600 dark:text-emerald-400';
  if (o === 'direct_access' || o === 'suspicious') return 'text-red-500';
  if (o === 'collector_self') return 'text-sky-600 dark:text-sky-400';
  return 'text-slate-500';
};
