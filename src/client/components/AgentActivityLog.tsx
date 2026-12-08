import { Bot, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import type { AgentLogEntry } from '../../models/types.js';

export function AgentActivityLog({ logs }: { logs: AgentLogEntry[] }) {
  return (
    <section
      aria-labelledby="agent-log-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
          <h2
            id="agent-log-heading"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Live Agent Activity Log
          </h2>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {logs.length} step(s)
        </span>
      </div>

      <div aria-live="polite" className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Submit a report or click Load Demo Data to watch the five cooperating agents run in real time.
          </p>
        ) : (
          <ol className="space-y-2">
            {logs.map((entry) => {
              const Icon =
                entry.status === 'success'
                  ? CheckCircle2
                  : entry.status === 'failure'
                    ? XCircle
                    : MinusCircle;
              const statusColor =
                entry.status === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : entry.status === 'failure'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-500 dark:text-slate-400';

              return (
                <li
                  key={entry.id}
                  className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 font-semibold text-slate-900 dark:text-slate-100">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${statusColor}`} aria-hidden="true" />
                      <span>{entry.agent} Agent</span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-normal text-slate-600 dark:text-slate-400 break-words">
                        {entry.action.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {entry.durationMs}ms
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                    {entry.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>Status: {entry.status}</span>
                    {entry.fallbackMode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400">fallback mode</span>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
