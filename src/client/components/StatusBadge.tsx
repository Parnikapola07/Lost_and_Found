import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  SearchCheck,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ItemStatus, MatchStatus } from '../../models/types.js';

type StatusValue = ItemStatus | MatchStatus | 'scheduled' | 'completed' | 'expired';

const STATUS_META: Record<
  StatusValue,
  { label: string; classes: string; Icon: typeof Clock }
> = {
  open: {
    label: 'Open',
    classes:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    Icon: Clock,
  },
  matched: {
    label: 'Match Found',
    classes:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
    Icon: SearchCheck,
  },
  suggested: {
    label: 'Suggested Match',
    classes:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
    Icon: SearchCheck,
  },
  verifying: {
    label: 'Verifying Ownership',
    classes:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
    Icon: Lock,
  },
  verified: {
    label: 'Ownership Verified',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    Icon: ShieldCheck,
  },
  handed_over: {
    label: 'Handed Over',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  returned: {
    label: 'Returned',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  closed: {
    label: 'Closed',
    classes:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Escalated / Rejected',
    classes:
      'bg-red-50 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800',
    Icon: XCircle,
  },
  scheduled: {
    label: 'Pickup Scheduled',
    classes:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
    Icon: Clock,
  },
  completed: {
    label: 'Completed',
    classes:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  expired: {
    label: 'Expired',
    classes:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
    Icon: AlertTriangle,
  },
};

export function StatusBadge({ status }: { status: StatusValue }) {
  const meta = STATUS_META[status] ?? STATUS_META.open;
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${meta.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
