import { useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import type { EnrichedMatch, UserRole } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

function scoreTierLabel(score: number): string {
  if (score >= 80) return 'strong';
  if (score >= 65) return 'moderate';
  return 'borderline';
}

export function MatchesView({
  matches,
  currentUid,
  currentRole,
  onStartVerification,
  onOpenHandover,
}: {
  matches: EnrichedMatch[];
  currentUid?: string;
  currentRole?: UserRole;
  onStartVerification: (matchId: string) => void;
  onOpenHandover: (matchId: string) => void;
}) {
  const [viewFilter, setViewFilter] = useState<'active' | 'archived'>('active');

  const activeMatches = matches.filter(
    (m) => m.status !== 'handed_over' && m.status !== 'rejected',
  );
  const archivedMatches = matches.filter(
    (m) => m.status === 'handed_over' || m.status === 'rejected',
  );
  const displayed = viewFilter === 'active' ? activeMatches : archivedMatches;

  return (
    <section aria-labelledby="matches-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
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
      </div>

      <div
        role="group"
        aria-label="Filter active vs archived matches"
        className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
      >
        <button
          type="button"
          aria-pressed={viewFilter === 'active'}
          onClick={() => setViewFilter('active')}
          className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            viewFilter === 'active'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Active Matches ({activeMatches.length})
        </button>
        <button
          type="button"
          aria-pressed={viewFilter === 'archived'}
          onClick={() => setViewFilter('archived')}
          className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            viewFilter === 'archived'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Past &amp; Locked ({archivedMatches.length})
        </button>
      </div>

      {displayed.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {viewFilter === 'active' ? 'No active candidate matches' : 'No past or locked matches'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {viewFilter === 'active'
              ? 'Load the demo dataset or submit a matching lost/found item to see ranked matches.'
              : 'Completed handovers and 3-attempt locked matches will appear here.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {displayed.map((match) => {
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
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        Match score: {match.score} out of 100 ({tier})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono break-all">{match.id}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {match.lostReport?.title ?? match.lostId} ↔{' '}
                      {match.foundItem?.title ?? match.foundId}
                    </h2>
                    <p className="text-sm text-slate-700 dark:text-slate-300 break-words">
                      {match.reason}
                    </p>
                  </div>

                  <div className="shrink-0 self-start">
                    <StatusBadge status={match.status} />
                  </div>
                </div>

                {/* Public attributes comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs border-t border-b border-slate-100 dark:border-slate-800 py-3">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-0.5">
                      Lost Report Public Summary
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 break-words block">
                      {match.lostReport?.attributes.public_attributes ?? 'N/A'} ·{' '}
                      {match.lostReport?.location.label ?? ''}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-0.5">
                      Found Item Public Summary (Hidden Clues Sealed)
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 break-words block">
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

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Verification attempts used: {match.attempts} / 3
                  </span>

                  {isVerified ? (
                    <button
                      type="button"
                      onClick={() => onOpenHandover(match.id)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {match.status === 'handed_over'
                          ? 'View Closed Handover'
                          : match.finderUid === currentUid || currentRole === 'admin'
                            ? 'Check Pickup Code & Close Case'
                            : 'View One-Time Pickup Code'}
                      </span>
                    </button>
                  ) : match.finderUid === currentUid && match.claimantUid !== currentUid ? (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      Awaiting claimant ownership verification before handover code check
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isRejected}
                      onClick={() => onStartVerification(match.id)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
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
