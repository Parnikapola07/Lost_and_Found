import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { CONFIG } from '../../config/index.js';
import type { PublicHandover, PublicVerificationSession } from '../../models/types.js';

export function VerificationView({
  session,
  onSubmitAnswers,
  onProceedToHandover,
  onBack,
}: {
  session: PublicVerificationSession;
  onSubmitAnswers: (matchId: string, answers: string[]) => Promise<PublicHandover | null>;
  onProceedToHandover: (matchId: string) => void;
  onBack: () => void;
}) {
  const [answers, setAnswers] = useState<string[]>(() =>
    session.questions.map((_, idx) => session.answers[idx] ?? ''),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attemptsRemaining = Math.max(
    0,
    CONFIG.verification.maxAttempts - session.attemptsUsed,
  );
  const passed = session.result?.passed === true;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (answers.some((a) => !a.trim())) {
      setError('Please answer all 3 ownership verification questions.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmitAnswers(session.matchId, answers.map((a) => a.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="verification-heading" className="space-y-6">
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
              id="verification-heading"
              className="text-2xl font-bold text-slate-900 dark:text-slate-100"
            >
              Ownership Verification Challenge
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Answer at least {CONFIG.verification.minCorrectToPass} of{' '}
              {CONFIG.verification.questionsCount} questions derived from private details kept by the finder.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Attempts left: {attemptsRemaining} / {CONFIG.verification.maxAttempts}</span>
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-red-300 bg-red-50 text-red-800 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200 text-sm"
          >
            {error}
          </div>
        )}

        {session.result && (
          <div
            role="status"
            className={`p-4 rounded-lg border space-y-2 ${
              passed
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {passed ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {passed
                  ? `Verification Passed (${session.result.correctCount}/3 correct)`
                  : `Verification Failed (${session.result.correctCount}/3 correct)`}
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              {session.result.feedback} · Semantic confidence:{' '}
              <span className="font-mono">{Math.round(session.result.confidence * 100)}%</span>
            </p>
            {passed && (
              <button
                type="button"
                onClick={() => onProceedToHandover(session.matchId)}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>View Pickup Point &amp; One-Time Code</span>
              </button>
            )}
          </div>
        )}

        {session.locked && !passed ? (
          <div
            role="alert"
            className="p-4 rounded-lg border border-red-300 bg-red-50 text-red-900 dark:bg-red-950/50 dark:border-red-800 dark:text-red-200 text-sm space-y-1"
          >
            <p className="font-semibold">Claim Locked &amp; Escalated to Campus Security Desk</p>
            <p className="text-xs">
              Maximum {CONFIG.verification.maxAttempts} attempts reached. Please visit the Security Desk with a physical ID or ask an admin to review in the Security Desk tab.
            </p>
          </div>
        ) : (
          !passed && (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {session.questions.map((q, idx) => (
                <div key={q.id} className="space-y-1.5">
                  <label
                    htmlFor={`verify-q-${idx}`}
                    className="block text-sm font-medium text-slate-900 dark:text-slate-100"
                  >
                    Question {idx + 1}: {q.prompt}
                  </label>
                  <input
                    id={`verify-q-${idx}`}
                    type="text"
                    required
                    maxLength={CONFIG.validation.answerMaxLength}
                    value={answers[idx] ?? ''}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    placeholder="Enter specific details only the owner would know..."
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Grading with Gemini...' : 'Submit Answers for Grading'}
              </button>
            </form>
          )
        )}
      </div>
    </section>
  );
}
