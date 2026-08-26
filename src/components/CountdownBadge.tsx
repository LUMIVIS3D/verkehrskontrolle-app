import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface Props {
  expiresAt: string;
  className?: string;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Abgelaufen';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h} Std. ${m} Min.`;
  return `${m} Min.`;
}

export default function CountdownBadge({ expiresAt, className = '' }: Props) {
  const [ms, setMs] = useState(() => new Date(expiresAt).getTime() - Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      setMs(new Date(expiresAt).getTime() - Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const expired = ms <= 0;
  const urgent  = !expired && ms < 6 * 3_600_000; // < 6 h

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
      expired ? 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400' :
      urgent  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300' :
                'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
    } ${className}`}>
      <Clock className="w-3 h-3" />
      Wird gelöscht in {formatCountdown(ms)}
    </span>
  );
}
