import { Shield } from 'lucide-react';
import type {
  EnrichedMatch,
  PublicFoundItem,
  PublicHandover,
  PublicLostReport,
} from '../../models/types.js';
import { StatusBadge } from './StatusBadge.tsx';

export function AdminView({
  isAdmin,
  lostReports,
  foundItems,
  matches,
  handovers,
  onResolve,
  onSwitchToDemoAdmin,
}: {
  isAdmin: boolean;
  lostReports: PublicLostReport[];
  foundItems: PublicFoundItem[];
  matches: EnrichedMatch[];
  handovers: PublicHandover[];
  onResolve: (matchId: string, decision: 'approve' | 'reject' | 'close') => Promise<void>;
  onSwitchToDemoAdmin?: () => void;
}) {
  if (!isAdmin) {
    return (
      <section
        aria-labelledby="admin-restricted-heading"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
          <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h1 id="admin-restricted-heading" className="text-xl font-bold">
            Campus Security Desk (Admin Access Required)
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The Security Desk console manages escalated verification locks, disputes, and handover closures.
        </p>
        {onSwitchToDemoAdmin && (
          <button
            type="button"
            onClick={onSwitchToDemoAdmin}
            className="px-4 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
          >
            Switch to Demo Security Desk Role
          </button>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="admin-heading" className="space-y-6">
      <div className="space-y-1">
        <h1 id="admin-heading" className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Campus Security Desk Console
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Review all open campus items, resolve escalated verification disputes, and close verified handovers.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Lost Reports</p>
          <p className="text-xl font-bold font-mono">{lostReports.length}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Found Items</p>
          <p className="text-xl font-bold font-mono">{foundItems.length}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Matches</p>
          <p className="text-xl font-bold font-mono">{matches.length}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled Handovers</p>
          <p className="text-xl font-bold font-mono">{handovers.length}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Matches &amp; Dispute Resolution Queue
          </h2>
        </div>

        {/* Mobile card list (zero horizontal scrolling on narrow screens) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {matches.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500">No matches in queue.</p>
          ) : (
            matches.map((m) => (
              <div key={m.id} className="p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                    {m.id}
                  </span>
                  <StatusBadge status={m.status} />
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono text-slate-600 dark:text-slate-400">
                  <span>Score: {m.score}/100</span>
                  <span aria-hidden="true">·</span>
                  <span>Attempts: {m.attempts}/3</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void onResolve(m.id, 'approve')}
                    className="px-3 py-2 min-h-[40px] font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void onResolve(m.id, 'reject')}
                    className="px-3 py-2 min-h-[40px] font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => void onResolve(m.id, 'close')}
                    className="px-3 py-2 min-h-[40px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Close Case
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Match</th>
                <th className="px-4 py-3 font-semibold">Score</th>
                <th className="px-4 py-3 font-semibold">Attempts</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {matches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No matches in queue.
                  </td>
                </tr>
              ) : (
                matches.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono text-slate-900 dark:text-slate-100">
                      {m.id}
                    </td>
                    <td className="px-4 py-3 font-mono">{m.score}/100</td>
                    <td className="px-4 py-3 font-mono">{m.attempts}/3</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onResolve(m.id, 'approve')}
                          className="px-2.5 py-1.5 min-h-[36px] font-medium rounded border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void onResolve(m.id, 'reject')}
                          className="px-2.5 py-1.5 min-h-[36px] font-medium rounded border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => void onResolve(m.id, 'close')}
                          className="px-2.5 py-1.5 min-h-[36px] font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Close Case
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
