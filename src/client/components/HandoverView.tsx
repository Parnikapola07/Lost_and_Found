import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, MapPin, ShieldCheck } from 'lucide-react';
import type { PublicHandover } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

export function HandoverView({
  handover,
  canVerifyCode = true,
  onConfirm,
  onBack,
}: {
  handover: PublicHandover;
  canVerifyCode?: boolean;
  onConfirm: (handoverId: string, pickupCode: string) => Promise<void>;
  onBack: () => void;
}) {
  // Never pre-fill so the finder explicitly checks & enters the code shown by the claimant
  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!codeInput.trim()) {
      setError('Enter the one-time pickup code shown by the item owner.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(handover.id, codeInput.trim());
      setSuccessMsg('Code matched! Item marked returned to owner and case closed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code did not match.');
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

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <h1
              id="handover-heading"
              className="text-2xl font-bold text-slate-900 dark:text-slate-100"
            >
              Secure Campus Handover
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              The same one-time code is shown to both the owner and the finder. The finder checks the owner&apos;s code below to confirm return and close the case.
            </p>
          </div>
          <StatusBadge status={handover.status} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-b border-slate-100 dark:border-slate-800 py-4 text-sm">
          {/* Shared Pickup Point & One-Time Code (visible to both lost reporter and finder) */}
          <div className="space-y-4 min-w-0">
            <div className="space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Assigned Pickup Point</span>
              </span>
              <p className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                {handover.pickupPoint}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Valid until: {new Date(handover.windowEnd).toLocaleString()}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Shared One-Time Pickup Code</span>
              </span>
              <p
                data-testid="shared-pickup-code"
                className="text-2xl font-mono font-bold tracking-widest text-blue-700 dark:text-blue-400 break-all"
              >
                {handover.pickupCodeDisplay ?? 'Unavailable'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visible to both claimant &amp; finder · Finder verified:{' '}
                {handover.finderConfirmed ? 'Yes' : 'Pending'}
              </p>
            </div>
          </div>

          {/* Finder Code Verification Column */}
          <div className="min-w-0 flex flex-col justify-between p-4 rounded-lg bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Finder Code Verification Column</span>
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {canVerifyCode
                  ? 'Ask the person collecting the item for their one-time code, enter it below, and confirm if it matches.'
                  : 'Present your shared code above to the finder or Security Desk. Only the finder or Security Desk can confirm return to close the case.'}
              </p>
            </div>

            {handover.status === 'completed' ? (
              <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Code matched! Item returned to verified owner and case closed.</span>
              </div>
            ) : canVerifyCode ? (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div>
                  <label
                    htmlFor="handover-code-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Enter claimant&apos;s code to verify match *
                  </label>
                  <input
                    id="handover-code-input"
                    type="text"
                    required
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter 6-character code"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono uppercase tracking-wider rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full px-5 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Checking Code...' : 'Verify Match & Close Case'}
                </button>
              </form>
            ) : (
              <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
                Awaiting finder or Security Desk confirmation of your code{' '}
                <span className="font-mono font-bold">{handover.pickupCodeDisplay}</span>.
              </div>
            )}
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
      </div>
    </section>
  );
}
