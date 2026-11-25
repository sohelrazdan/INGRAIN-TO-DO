import React, { useMemo } from 'react';
import { Bell, CalendarDays, CheckCircle2, Circle, Clock, Edit3, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { Task } from '../types';
import { classifyAgendaTasks, formatDateByPreference, toDateYmdInTimezone } from '../utils/taskLogic';
import { ImportanceLabel } from './StatusControls';

interface AgendaViewProps {
  onSelectTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onQuickAddToday: () => void;
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  onSelectTask,
  onEditTask,
  onQuickAddToday,
}) => {
  const { tasks, settings, updateTask, snoozeTaskReminder } = useWorkspace();

  const now = new Date();
  const agenda = useMemo(() => classifyAgendaTasks(tasks, now, settings.timezone), [tasks, settings.timezone]);
  const tomorrowYmd = toDateYmdInTimezone(new Date(now.getTime() + 86_400_000), settings.timezone);

  const renderTaskRow = (task: Task, showReschedule = true) => {
    const isDone = task.status === 'Completed';
    return (
      <li key={task.id} className="py-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            aria-label={`Mark "${task.title}" as ${isDone ? 'pending' : 'completed'}`}
            onClick={() => void updateTask(task.id, { status: isDone ? 'Pending' : 'Completed' })}
            className={`mt-0.5 shrink-0 ${isDone ? 'text-[#10B981]' : 'text-slate-300 hover:text-[#6366F1]'}`}
          >
            {isDone ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectTask(task)}
              className={`text-left text-sm font-semibold hover:text-[#6366F1] transition-colors ${
                isDone ? 'line-through text-slate-400' : 'text-[#101828] dark:text-slate-100'
              }`}
            >
              {task.title}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{task.dueDate ? formatDateByPreference(task.dueDate, settings.dateFormat, settings.timezone) : 'No date'}</span>
              {task.dueTime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{task.dueTime}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{task.assignedToName}</span>
              <span aria-hidden="true">·</span>
              <ImportanceLabel value={task.importance} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pl-8 sm:pl-0 shrink-0">
          {!isDone && showReschedule && (
            <button
              type="button"
              onClick={() => void updateTask(task.id, { dueDate: tomorrowYmd })}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Tomorrow
            </button>
          )}
          {!isDone && (
            <button
              type="button"
              onClick={() => void snoozeTaskReminder(task.id, 60)}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Snooze 1h
            </button>
          )}
          <button
            type="button"
            aria-label={`Edit "${task.title}"`}
            onClick={() => onEditTask(task)}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Daily Completion Progress Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
              Today&apos;s Agenda
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {formatDateByPreference(agenda.todayYmd, settings.dateFormat, settings.timezone)} ·{' '}
              {agenda.dailyCompletedCount} of {agenda.dailyTotalCount} daily tasks completed
            </p>
          </div>
          <button
            type="button"
            onClick={onQuickAddToday}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add for Today
          </button>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-medium mb-1.5 tabular-nums">
            <span className="text-slate-600 dark:text-slate-300">Daily completion progress</span>
            <span className="font-bold text-[#6366F1]">{agenda.dailyProgressPercent}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#10B981] transition-all duration-300"
              style={{ width: `${agenda.dailyProgressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Overdue Alert Section */}
      {agenda.overdue.length > 0 && (
        <section className="rounded-xl border border-[#EF4444]/30 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EF4444]/20 bg-[#FEF2F2]/60 dark:bg-[#EF4444]/10 flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#DC2626] dark:text-[#FCA5A5] tabular-nums">
              Overdue Tasks ({agenda.overdue.length})
            </h2>
            <span className="text-[11px] text-[#DC2626]/80 dark:text-[#FCA5A5]/80">Requires immediate attention</span>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {agenda.overdue.map((t) => renderTaskRow(t, true))}
          </ul>
        </section>
      )}

      {/* Chronological Timeline for Today */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#6366F1]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Chronological Timeline ({agenda.chronologicalTimeline.length})
            </h2>
          </div>
        </div>
        {agenda.chronologicalTimeline.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No tasks scheduled specifically for today yet.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {agenda.chronologicalTimeline.map((t) => renderTaskRow(t, true))}
          </ul>
        )}
      </section>

      {/* Secondary Grid: Reminders Today, High Priority, Upcoming Deadlines, Completed Today */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#6366F1]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Reminders Scheduled Today ({agenda.remindersToday.length})
            </h2>
          </div>
          {agenda.remindersToday.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">No reminders scheduled for today.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {agenda.remindersToday.map(({ task, reminder }) => (
                <li key={reminder.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <button type="button" onClick={() => onSelectTask(task)} className="text-left min-w-0">
                    <div className="text-sm font-medium text-[#101828] dark:text-slate-100 truncate hover:text-[#6366F1]">
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {reminder.label} · {formatDateByPreference(reminder.triggerAt, settings.dateFormat, settings.timezone, true)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void snoozeTaskReminder(task.id, 10)}
                    className="text-xs font-medium text-[#6366F1] hover:underline whitespace-nowrap"
                  >
                    Snooze 10m
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Upcoming Deadlines (Next 7 Days · {agenda.upcomingDeadlines.length})
            </h2>
          </div>
          {agenda.upcomingDeadlines.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">No upcoming deadlines in the next 7 days.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {agenda.upcomingDeadlines.map((t) => renderTaskRow(t, false))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              High Priority Focus ({agenda.highPriority.length})
            </h2>
          </div>
          {agenda.highPriority.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">No open Urgent or High priority tasks.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {agenda.highPriority.slice(0, 5).map((t) => renderTaskRow(t, true))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Completed Today ({agenda.completedToday.length})
            </h2>
          </div>
          {agenda.completedToday.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 dark:text-slate-400">Tasks completed today will appear here.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {agenda.completedToday.map((t) => renderTaskRow(t, false))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
