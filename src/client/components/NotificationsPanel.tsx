import { Bell, Check, X } from 'lucide-react';
import type { NotificationRecord } from '../../models/types.js';

export function NotificationsPanel({
  isOpen,
  notifications,
  unreadCount,
  onClose,
  onMarkRead,
}: {
  isOpen: boolean;
  notifications: NotificationRecord[];
  unreadCount: number;
  onClose: () => void;
  onMarkRead: (id: string) => void;
}) {
  if (!isOpen) return null;

  return (
    <aside
      aria-label="Notifications"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Notifications ({unreadCount} unread)
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notifications panel"
          className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div aria-live="polite" className="space-y-2 max-h-80 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
            No notifications yet.
          </p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                n.read
                  ? 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-600 dark:text-slate-400'
                  : 'border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {n.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {new Date(n.createdAt).toLocaleTimeString()}
                </span>
              </div>
              <p className="leading-relaxed break-words">{n.message}</p>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => onMarkRead(n.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Mark read</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
