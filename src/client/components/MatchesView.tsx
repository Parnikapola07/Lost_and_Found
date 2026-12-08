import { ShieldCheck, Sparkles } from 'lucide-react';
import type { EnrichedMatch } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

function scoreTierLabel(score: number): string {
  if (score >= 80) return 'strong';
  if (score >= 65) return 'moderate';
  return 'borderline';
}

export function MatchesView({
  matches,
  onStartVerification,
  onOpenHandover,
}: {
  matches: EnrichedMatch[];
  onStartVerification: (matchId: string) => void;
  onOpenHandover: (matchId: string) => void;
}) {
  return (
    <section aria-labelledby="matches-heading" className="space-y-5">
      <div className="space-y-1">
        <h1
          id="matches-heading"
          className="text-2xl font-bold text-slate-900 dark:text-slate-100"
        >
          Ranked Candidate Matches
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Scored across Gemini semantic embeddings (35%), attribute overlap (30%), campus proximity (20%), and time window (15%). Hidden attributes remain sealed server-side.
        </p>
      </div>

      {matches.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No candidate matches yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Load the demo dataset or submit a matching lost/found item to see ranked matches.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {matches.map((match) => {
            const tier = scoreTierLabel(match.score);
            const isVerified = match.status === 'verified' || match.status === 'handed_over';
            const isRejected = match.status === 'rejected';

            return (
              <li
                key={match.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        Match score: {match.score} out of 100 ({tier})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{match.id}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {match.lostReport?.title ?? match.lostId} ↔{' '}
                      {match.foundItem?.title ?? match.foundId}
                    </h2>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{match.reason}</p>
                  </div>

                  <div className="shrink-0 self-start">
                    <StatusBadge status={match.status} />
                  </div>
                </div>

                {/* Public attributes comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs border-t border-b border-slate-100 dark:border-slate-800 py-3">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-0.5">
                      Lost Report Public Summary
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {match.lostReport?.attributes.public_attributes ?? 'N/A'} ·{' '}
                      {match.lostReport?.location.label ?? ''}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-0.5">
                      Found Item Public Summary (Hidden Clues Sealed)
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {match.foundItem?.publicAttributes.public_attributes ?? 'N/A'} ·{' '}
                      {match.foundItem?.location.label ?? ''}
                    </span>
                  </div>
                </div>

                {/* Component breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {(
                    [
                      ['Semantic', match.breakdown.semantic],
                      ['Attributes', match.breakdown.attributes],
                      ['Location', match.breakdown.location],
                      ['Time', match.breakdown.time],
                    ] as const
                  ).map(([label, val]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>{label}</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {val}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Verification attempts used: {match.attempts} / 3
                  </span>

                  {isVerified ? (
                    <button
                      type="button"
                      onClick={() => onOpenHandover(match.id)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Open Handover &amp; Pickup Code</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isRejected}
                      onClick={() => onStartVerification(match.id)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isRejected
                          ? 'Locked — Escalated to Security Desk'
                          : match.attempts > 0
                            ? 'Continue Ownership Verification'
                            : 'Verify Ownership (3 Questions)'}
                      </span>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
