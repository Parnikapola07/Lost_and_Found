import { useState } from 'react';
import { Archive, ArrowRight, FolderSearch, PlusCircle } from 'lucide-react';
import type { PublicFoundItem, PublicLostReport } from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

interface DashboardViewProps {
  lostReports: PublicLostReport[];
  foundItems: PublicFoundItem[];
  matchCount: number;
  completedCount: number;
  loading: boolean;
  onReportLost: () => void;
  onReportFound: () => void;
  onViewMatches: () => void;
  onViewHistory: () => void;
  onLoadDemo: () => void;
}

export function DashboardView({
  lostReports,
  foundItems,
  matchCount,
  completedCount,
  loading,
  onReportLost,
  onReportFound,
  onViewMatches,
  onViewHistory,
  onLoadDemo,
}: DashboardViewProps) {
  const [filter, setFilter] = useState<'all' | 'lost' | 'found'>('all');

  const activeLost = lostReports.filter(
    (r) => r.status !== 'returned' && r.status !== 'closed',
  );
  const activeFound = foundItems.filter(
    (f) => f.status !== 'returned' && f.status !== 'closed',
  );

  const combinedRows = [
    ...(filter !== 'found'
      ? activeLost.map((r) => ({
          kind: 'Lost Report' as const,
          id: r.id,
          title: r.title,
          category: r.category,
          time: r.lostAt,
          locationLabel: r.location.label,
          publicSummary: r.attributes.public_attributes,
          status: r.status,
          imageThumb: r.imageThumb,
        }))
      : []),
    ...(filter !== 'lost'
      ? activeFound.map((f) => ({
          kind: 'Found Item' as const,
          id: f.id,
          title: f.title,
          category: f.category,
          time: f.foundAt,
          locationLabel: f.location.label,
          publicSummary: f.publicAttributes.public_attributes,
          status: f.status,
          imageThumb: f.imageThumb,
        }))
      : []),
  ].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  return (
    <section aria-labelledby="dashboard-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1
            id="dashboard-heading"
            className="text-2xl font-bold text-slate-900 dark:text-slate-100"
          >
            Active Reports &amp; Campus Feed
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Open, matched, and verifying items. Completed handovers move automatically to History.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReportLost}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            <span>Report Lost</span>
          </button>
          <button
            type="button"
            onClick={onReportFound}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            <span>Report Found</span>
          </button>
        </div>
      </div>

      {/* Summary metrics strip (single flat container with hairline dividers) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Lost Reports
          </p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
            {activeLost.length}
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Found Items
          </p>
          <p className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100">
            {activeFound.length}
          </p>
        </div>
        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Matches
            </p>
            <p className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-400">
              {matchCount}
            </p>
          </div>
          {matchCount > 0 && (
            <button
              type="button"
              onClick={onViewMatches}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap shrink-0"
            >
              <span>Inspect Matches</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Segmented interactive filter control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter active items by report type"
          className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
        >
          {(['all', 'lost', 'found'] as const).map((tab) => {
            const label =
              tab === 'all' ? 'All Active' : tab === 'lost' ? 'Lost Reports' : 'Found Items';
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab)}
                className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            onClick={onViewHistory}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Completed History ({completedCount})</span>
          </button>
        )}
      </div>

      {/* Reports list */}
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading reports">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : combinedRows.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
          <FolderSearch
            className="w-10 h-10 text-slate-400 mx-auto"
            aria-hidden="true"
          />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {completedCount > 0
                ? 'All active reports are resolved'
                : 'No active reports yet'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {completedCount > 0
                ? `${completedCount} completed item(s) have moved to your History tab. Submit a new report anytime.`
                : 'Submit a lost or found item report, or load the campus demo dataset to watch all five agents collaborate immediately.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {completedCount > 0 ? (
              <button
                type="button"
                onClick={onViewHistory}
                className="px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
              >
                View Completed History ({completedCount})
              </button>
            ) : (
              <button
                type="button"
                onClick={onLoadDemo}
                className="px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
              >
                Load Demo Data
              </button>
            )}
            <button
              type="button"
              onClick={onReportLost}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Report Lost Item
            </button>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {combinedRows.map((row) => (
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
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                )}
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {row.kind}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{row.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="break-words">{row.locationLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{new Date(row.time).toLocaleString()}</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
                    {row.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
                    {row.publicSummary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                <StatusBadge status={row.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
