import { useEffect } from 'react';
import { AlertCircle, Lock, ShieldOff, WifiOff } from 'lucide-react';
import { getTableErrorDisplay } from '../../utils/tableErrorDisplay';
import { isPamSessionExpiredError, redirectToLoginAfterUnauthorized } from '../../utils/pamApiAuth';

const toneStyles = {
  auth: {
    wrap: 'border-amber-200/80 bg-amber-50/90 dark:border-amber-900/50 dark:bg-amber-950/30',
    icon: 'text-amber-600 dark:text-amber-400',
    title: 'text-amber-900 dark:text-amber-100',
    detail: 'text-amber-800/90 dark:text-amber-200/80',
    Icon: Lock,
  },
  denied: {
    wrap: 'border-orange-200/80 bg-orange-50/90 dark:border-orange-900/50 dark:bg-orange-950/25',
    icon: 'text-orange-600 dark:text-orange-400',
    title: 'text-orange-950 dark:text-orange-100',
    detail: 'text-orange-900/85 dark:text-orange-200/80',
    Icon: ShieldOff,
  },
  warning: {
    wrap: 'border-amber-200/70 bg-amber-50/80 dark:border-amber-900/40 dark:bg-amber-950/20',
    icon: 'text-amber-600 dark:text-amber-400',
    title: 'text-amber-950 dark:text-amber-100',
    detail: 'text-amber-900/80 dark:text-amber-200/75',
    Icon: WifiOff,
  },
  danger: {
    wrap: 'border-red-200/70 bg-red-50/80 dark:border-red-900/40 dark:bg-red-950/20',
    icon: 'text-red-600 dark:text-red-400',
    title: 'text-red-950 dark:text-red-100',
    detail: 'text-red-900/80 dark:text-red-200/75',
    Icon: AlertCircle,
  },
  neutral: {
    wrap: 'border-slate-200/80 bg-slate-50/90 dark:border-slate-700/60 dark:bg-slate-900/40',
    icon: 'text-slate-500 dark:text-slate-400',
    title: 'text-slate-800 dark:text-slate-100',
    detail: 'text-slate-600 dark:text-slate-300',
    Icon: AlertCircle,
  },
};

/**
 * Compact inline state when a shared Table fetch fails (replaces loud "API Error: …" UI).
 */
export default function TableFetchError({ error, className = '' }) {
  const { title, detail, tone } = getTableErrorDisplay(error);
  const style = toneStyles[tone] || toneStyles.neutral;
  const Icon = style.Icon;

  useEffect(() => {
    if (tone === 'auth') {
      void redirectToLoginAfterUnauthorized();
    }
  }, [tone, error]);

  return (
    <div
      className={`mx-auto my-6 flex max-w-lg items-start gap-3 rounded-lg border px-4 py-3 text-left ${style.wrap} ${className}`}
      role="status"
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.icon}`} aria-hidden />
      <div className="min-w-0">
        <p className={`text-sm font-medium leading-snug ${style.title}`}>{title}</p>
        {detail ? (
          <p className={`mt-0.5 text-xs leading-relaxed ${style.detail}`}>{detail}</p>
        ) : null}
      </div>
    </div>
  );
}
