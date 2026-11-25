import React, { useMemo } from 'react';
import { Bell, CheckCircle2, Circle, MessageSquare } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Importance, Task } from '../types';
import { computeAgendaSummary, formatDateShort, formatDateTimeShort } from '../utils/taskLogic';

interface AgendaViewProps {
  onOpenComments: (task: Task) => void;
  onOpenReminder: (task: Task) => void;
  onAddTask: () => void;
}

const IMPORTANCE_TEXT: Record<Importance, string> = {
  High: 'text-red-600 dark:text-red-400',
  Medium: 'text-orange-600 dark:text-orange-400',
  Low: 'text-emerald-600 dark:text-emerald-400',
};

export const AgendaView: React.FC<AgendaViewProps> = ({ onOpenComments, onOpenReminder, onAddTask }) => {
  const { user, tasks, comments, updateTask } = useApp();

  const summary = useMemo(() => computeAgendaSummary(tasks), [tasks]);

  const commentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of comments) {
      map.set(c.taskId, (map.get(c.taskId) || 0) + 1);
    }
    return map;
  }, [comments]);

  const canModify = (task: Task) =>
    user?.role === 'Admin' || task.createdBy === user?.id || task.assignedTo === user?.id || !task.assignedTo;

  const renderSection = (
    heading: string,
    items: Task[],
    options: { isOverdue?: boolean; showReminderTime?: boolean; emptyText: string }
  ) => (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
      <div
        className={`flex items-center justify-between px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 ${
          options.isOverdue && items.length > 0
            ? 'bg-red-50/70 dark:bg-red-950/30'
            : 'bg-slate-50/80 dark:bg-slate-900/60'
        }`}
      >
        <h2
          className={`text-xs font-bold uppercase tracking-wider ${
            options.isOverdue && items.length > 0
              ? 'text-red-700 dark:text-red-400'
              : 'text-[#101828] dark:text-slate-200'
          }`}
        >
          {heading}
        </h2>
        <span
          className={`text-xs font-semibold tabular-nums ${
            options.isOverdue && items.length > 0
              ? 'text-red-600 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">{options.emptyText}</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((task) => {
            const count = commentCounts.get(task.id) || 0;
            const editable = canModify(task);
            return (
              <li
                key={task.id}
                className={`flex items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors ${
                  options.isOverdue
                    ? 'bg-red-50/30 dark:bg-red-950/15 hover:bg-red-50/60 dark:hover:bg-red-950/25'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={!editable}
                    aria-label={`Mark "${task.title}" as completed`}
                    onClick={() => void updateTask(task.id, { status: 'Completed' })}
                    className="text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors disabled:opacity-30 shrink-0"
                    title={editable ? 'Mark as Completed' : 'Not authorized to update'}
                  >
                    {task.status === 'Completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>

                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    #{task.serialNumber}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-medium truncate ${
                        options.isOverdue
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-[#101828] dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className={`font-semibold ${IMPORTANCE_TEXT[task.importance]}`}>{task.importance}</span>
                      <span>{task.assignedToName || 'Unassigned'}</span>
                      {task.dueDate && (
                        <span
                          className={`tabular-nums ${
                            options.isOverdue ? 'font-semibold text-red-600 dark:text-red-400' : ''
                          }`}
                        >
                          Due {formatDateShort(task.dueDate)}
                        </span>
                      )}
                      {options.showReminderTime && task.reminderAt && (
                        <span className="tabular-nums text-[#4F46E5] dark:text-[#818CF8] font-medium">
                          Reminder {formatDateTimeShort(task.reminderAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Comments for ${task.title}`}
                    onClick={() => onOpenComments(task)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-slate-500 dark:text-slate-400 hover:text-[#4F46E5] hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{count}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!editable}
                    aria-label={`Reminder for ${task.title}`}
                    onClick={() => onOpenReminder(task)}
                    className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 ${
                      task.reminderAt ? 'text-[#4F46E5] dark:text-[#818CF8]' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    title={task.reminderAt ? `Reminder: ${formatDateTimeShort(task.reminderAt)}` : 'Set reminder'}
                  >
                    <Bell className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const todayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-[#101828] dark:text-slate-50">Today&apos;s Agenda</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{todayLabel}</p>
        </div>
        {tasks.length === 0 && (
          <button
            type="button"
            onClick={onAddTask}
            className="text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:underline"
          >
            + Add your first task
          </button>
        )}
      </div>

      {/* 4 Compact Summary Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" data-testid="agenda-counters">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3.5 py-2.5 flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tasks</span>
          <span className="text-lg font-bold text-[#101828] dark:text-white tabular-nums">{summary.total}</span>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3.5 py-2.5 flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending</span>
          <span className="text-lg font-bold text-orange-600 dark:text-orange-400 tabular-nums">{summary.pending}</span>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3.5 py-2.5 flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">In Progress</span>
          <span className="text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">{summary.inProgress}</span>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3.5 py-2.5 flex items-baseline justify-between">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</span>
          <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary.completed}
          </span>
        </div>
      </div>

      {/* Compact Agenda Sections */}
      <div className="space-y-3">
        {renderSection('Overdue Tasks', summary.overdueTasks, {
          isOverdue: true,
          emptyText: 'No overdue tasks.',
        })}
        {renderSection('Due Today', summary.dueTodayTasks, {
          emptyText: 'No tasks due today.',
        })}
        {renderSection('Reminders Today', summary.reminderTodayTasks, {
          showReminderTime: true,
          emptyText: 'No reminders scheduled for today.',
        })}
      </div>
    </div>
  );
};
