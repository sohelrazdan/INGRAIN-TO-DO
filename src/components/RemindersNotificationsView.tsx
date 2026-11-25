import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, BellRing, Check, CheckCheck, Send, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  getPushStatus,
  sendTestPushNotification,
  subscribeToPush,
  unsubscribeFromPush,
  type PushStatus,
} from '../lib/pushClient';
import type { Task } from '../types';
import { formatDateByPreference } from '../utils/taskLogic';
import { ImportanceLabel } from './StatusControls';

interface RemindersViewProps {
  onSelectTask: (task: Task) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({ onSelectTask }) => {
  const { user, tasks, settings, updateTask, snoozeTaskReminder, pushToast } = useWorkspace();
  const [pushStatus, setPushStatus] = useState<PushStatus>({
    supported: false,
    permission: 'default',
    subscribed: false,
  });
  const [busy, setBusy] = useState(false);

  const refreshPushStatus = async () => {
    setPushStatus(await getPushStatus());
  };

  useEffect(() => {
    void refreshPushStatus();
  }, []);

  const allReminders = useMemo(() => {
    const items: Array<{
      id: string;
      task: Task;
      label: string;
      triggerAt: string;
      recurrence: string;
      status: string;
    }> = [];
    for (const t of tasks) {
      if (t.archived) continue;
      for (const r of t.reminders || []) {
        items.push({
          id: r.id,
          task: t,
          label: r.label,
          triggerAt: r.triggerAt,
          recurrence: r.recurrence,
          status: r.status,
        });
      }
    }
    return items.sort((a, b) => a.triggerAt.localeCompare(b.triggerAt));
  }, [tasks]);

  const handleTogglePush = async () => {
    if (!user) return;
    setBusy(true);
    try {
      if (pushStatus.subscribed) {
        await unsubscribeFromPush(user.uid);
        pushToast('Device unsubscribed from push reminders', 'info');
      } else {
        const res = await subscribeToPush(user.uid);
        if (res.ok) {
          pushToast('Mobile & desktop Web Push enabled!', 'success');
        } else {
          pushToast(res.error || 'Could not enable push notifications', 'error');
        }
      }
      await refreshPushStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const result = await sendTestPushNotification(user.uid, tasks[0]?.title, tasks[0]?.id);
      if (result.sent > 0) {
        pushToast('Test push dispatched to your device', 'success');
      } else {
        pushToast(result.error || 'Enable Web Push on this device first to receive OS notifications.', 'info');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
          Reminders &amp; Push Notifications
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Server-scheduled Web Push delivery with deduplication and interactive notification actions
        </p>
      </div>

      {/* Web Push Device Control Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#6366F1]/20 text-[#6366F1] flex items-center justify-center shrink-0">
            {pushStatus.subscribed ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
              {pushStatus.subscribed ? 'Web Push Active on This Device' : 'Enable Background Push Notifications'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Permission: <strong className="text-slate-700 dark:text-slate-200">{pushStatus.permission}</strong> · Supports Mark Completed, Snooze 10m, Snooze 1h, and Open Task directly from OS notifications.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy || !pushStatus.supported}
            onClick={() => void handleTogglePush()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              pushStatus.subscribed
                ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                : 'bg-[#6366F1] text-white hover:bg-[#4F46E5]'
            } disabled:opacity-50`}
          >
            {pushStatus.subscribed ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            {pushStatus.subscribed ? 'Disable on Device' : 'Enable Push Notifications'}
          </button>

          {pushStatus.subscribed && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTestPush()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Send Test Push
            </button>
          )}
        </div>
      </section>

      {/* Scheduled Reminders List */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
            Scheduled Reminders ({allReminders.length})
          </h2>
        </div>
        {allReminders.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No task reminders scheduled. Open any task to schedule one-time or recurring reminders.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {allReminders.map((item) => (
              <li key={item.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button type="button" onClick={() => onSelectTask(item.task)} className="text-left min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#101828] dark:text-slate-100 hover:text-[#6366F1] truncate">
                    {item.task.title}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{item.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateByPreference(item.triggerAt, settings.dateFormat, settings.timezone, true)}</span>
                    {item.recurrence !== 'none' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#6366F1] capitalize">{item.recurrence}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <ImportanceLabel value={item.task.importance} />
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void snoozeTaskReminder(item.task.id, 10)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Snooze 10m
                  </button>
                  <button
                    type="button"
                    onClick={() => void snoozeTaskReminder(item.task.id, 60)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Snooze 1h
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove reminder for ${item.task.title}`}
                    onClick={() =>
                      void updateTask(item.task.id, {
                        reminders: item.task.reminders.filter((r) => r.id !== item.id),
                      })
                    }
                    className="p-1.5 rounded text-slate-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

interface NotificationsViewProps {
  onOpenTaskById: (taskId: string) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ onOpenTaskById }) => {
  const { notifications, settings, markNotificationRead, markAllNotificationsRead, deleteNotification } =
    useWorkspace();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter]
  );
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Notification Centre
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {unreadCount} unread · {notifications.length} total alerts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-md text-xs font-semibold ${
                filter === 'all'
                  ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-md text-xs font-semibold tabular-nums ${
                filter === 'unread'
                  ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101828] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
        {visible.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500 dark:text-slate-400">
            You&apos;re all caught up.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((n) => (
              <li
                key={n.id}
                className={`px-5 py-4 flex items-start justify-between gap-4 transition-colors ${
                  !n.read ? 'bg-[#EEF2FF]/45 dark:bg-[#6366F1]/10' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void markNotificationRead(n.id, true);
                    if (n.taskId) onOpenTaskById(n.taskId);
                  }}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#101828] dark:text-slate-100 hover:text-[#6366F1]">
                      {n.title}
                    </span>
                    {!n.read && (
                      <span className="text-[11px] font-semibold text-[#6366F1]">Unread</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{n.message}</p>
                  <div className="text-[11px] text-slate-400 mt-1.5 tabular-nums capitalize">
                    {n.type} · {formatDateByPreference(n.createdAt, settings.dateFormat, settings.timezone, true)}
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={n.read ? 'Mark notification unread' : 'Mark notification read'}
                    onClick={() => void markNotificationRead(n.id, !n.read)}
                    className="p-1.5 rounded text-slate-400 hover:text-[#6366F1]"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    onClick={() => void deleteNotification(n.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
