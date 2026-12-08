import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, MapPin } from 'lucide-react';
import type { PublicHandover } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

export function HandoverView({
  handover,
  onConfirm,
  onBack,
}: {
  handover: PublicHandover;
  onConfirm: (handoverId: string, pickupCode: string) => Promise<void>;
  onBack: () => void;
}) {
  const [codeInput, setCodeInput] = useState(handover.pickupCodeDisplay ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!codeInput.trim()) {
      setError('Enter the one-time pickup code to confirm handover.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(handover.id, codeInput.trim());
      setSuccessMsg('Handover confirmed. Case status updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="handover-heading" className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Matches</span>
      </button>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1
              id="handover-heading"
              className="text-2xl font-bold text-slate-900 dark:text-slate-100"
            >
              Secure Campus Handover
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Present the one-time verification code at the assigned pickup desk to close the case.
            </p>
          </div>
          <StatusBadge status={handover.status} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-b border-slate-100 dark:border-slate-800 py-4 text-sm">
          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Assigned Pickup Point</span>
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {handover.pickupPoint}
            </p>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Valid until: {new Date(handover.windowEnd).toLocaleString()}
            </p>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>One-Time Pickup Code (Hashed at Rest)</span>
            </span>
            <p className="text-2xl font-mono font-bold tracking-widest text-blue-700 dark:text-blue-400">
              {handover.pickupCodeDisplay ?? 'Issued to verified claimant'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Claimant confirmed: {handover.claimantConfirmed ? 'Yes' : 'Pending'} · Finder/Desk confirmed:{' '}
              {handover.finderConfirmed ? 'Yes' : 'Pending'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-red-300 bg-red-50 text-red-800 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200 text-sm"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="p-3.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {handover.status === 'completed' ? (
          <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Handover completed and both reports have been marked closed/returned.</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="handover-code-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Enter pickup code to confirm collection *
              </label>
              <input
                id="handover-code-input"
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="6-character code"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase tracking-wider rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Confirming...' : 'Confirm Handover'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
