import { useState } from 'react';
import { Archive, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { EnrichedMatch, PublicFoundItem, PublicLostReport } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

interface HistoryViewProps {
  lostReports: PublicLostReport[];
  foundItems: PublicFoundItem[];
  matches: EnrichedMatch[];
  onBackToDashboard: () => void;
}

export function HistoryView({
  lostReports,
  foundItems,
  matches,
  onBackToDashboard,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'all' | 'items' | 'matches'>('all');

  const completedLost = lostReports.filter(
    (r) => r.status === 'returned' || r.status === 'closed',
  );
  const completedFound = foundItems.filter(
    (f) => f.status === 'returned' || f.status === 'closed',
  );
  const archivedMatches = matches.filter(
    (m) => m.status === 'handed_over' || m.status === 'rejected',
  );

  const completedItems = [
    ...completedLost.map((r) => ({
      kind: 'Lost Report' as const,
      id: r.id,
      title: r.title,
      category: r.category,
      time: r.lostAt,
      locationLabel: r.location.label,
      publicSummary: r.attributes.public_attributes,
      status: r.status,
      imageThumb: r.imageThumb,
    })),
    ...completedFound.map((f) => ({
      kind: 'Found Item' as const,
      id: f.id,
      title: f.title,
      category: f.category,
      time: f.foundAt,
      locationLabel: f.location.label,
      publicSummary: f.publicAttributes.public_attributes,
      status: f.status,
      imageThumb: f.imageThumb,
    })),
  ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  const showItems = tab === 'all' || tab === 'items';
  const showMatches = tab === 'all' || tab === 'matches';
  const isEmpty =
    (showItems ? completedItems.length === 0 : true) &&
    (showMatches ? archivedMatches.length === 0 : true);

  return (
    <section aria-labelledby="history-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1
            id="history-heading"
            className="text-2xl font-bold text-slate-900 dark:text-slate-100"
          >
            Completed &amp; Archived History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Items removed from the active Dashboard after handover completion, case closure, or locked verification attempts.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="px-3.5 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Back to Active Dashboard
        </button>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Returned Lost Items
          </p>
          <p className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
            {completedLost.length}
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Closed Found Cases
          </p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
            {completedFound.length}
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completed / Locked Matches
          </p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
            {archivedMatches.length}
          </p>
        </div>
      </div>

      {/* Filter tabs */}
      <div
        role="group"
        aria-label="Filter completed history"
        className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
      >
        {(
          [
            ['all', 'All History'],
            ['items', `Closed Items (${completedItems.length})`],
            ['matches', `Past Matches (${archivedMatches.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isEmpty ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <Archive className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No completed or archived records yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Once an item completes handover or a claim is closed, it automatically moves here from your Active Dashboard.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {showItems && completedItems.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Returned &amp; Closed Items ({completedItems.length})</span>
              </h2>
              <ul className="space-y-3">
                {completedItems.map((row) => (
                  <li
                    key={`${row.kind}-${row.id}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {row.imageThumb && (
                        <img
                          src={row.imageThumb}
                          alt={`Thumbnail of ${row.title}`}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      )}
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {row.kind}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="break-words">{row.locationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{new Date(row.time).toLocaleString()}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {row.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                          {row.publicSummary}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 self-start sm:self-center">
                      <StatusBadge status={row.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showMatches && archivedMatches.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                <span>Resolved &amp; Locked Matches ({archivedMatches.length})</span>
              </h2>
              <ul className="space-y-3">
                {archivedMatches.map((m) => (
                  <li
                    key={m.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                        <span>Score: {m.score}/100</span>
                        <span aria-hidden="true">·</span>
                        <span>Attempts: {m.attempts}/3</span>
                        <span aria-hidden="true">·</span>
                        <span className="break-all">{m.id}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                        {m.lostReport?.title ?? m.lostId} ↔ {m.foundItem?.title ?? m.foundId}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                        {m.status === 'rejected'
                          ? 'Verification locked after 3 failed attempts. Found item released back to the open pool for other matching claims.'
                          : 'Handover confirmed with one-time pickup code and case closed.'}
                      </p>
                    </div>
                    <div className="shrink-0 self-start sm:self-center">
                      <StatusBadge status={m.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
