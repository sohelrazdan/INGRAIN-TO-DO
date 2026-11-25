import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CalendarMode, Task } from '../types';
import { formatDateByPreference, toDateYmdInTimezone } from '../utils/taskLogic';
import { ImportanceLabel } from './StatusControls';

interface CalendarViewProps {
  onSelectTask: (task: Task) => void;
  onCreateTaskForDate: (dateYmd: string) => void;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  onSelectTask,
  onCreateTaskForDate,
}) => {
  const { tasks, settings } = useWorkspace();
  const [mode, setMode] = useState<CalendarMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());

  const activeTasks = useMemo(() => tasks.filter((t) => !t.archived && t.dueDate), [tasks]);
  const todayYmd = toDateYmdInTimezone(new Date(), settings.timezone);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of activeTasks) {
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [activeTasks]);

  const navigate = (dir: -1 | 1) => {
    const next = new Date(anchorDate);
    if (mode === 'month') next.setMonth(next.getMonth() + dir);
    else if (mode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setAnchorDate(next);
  };

  const monthCells = useMemo(() => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const startOffset = first.getDay();
    const gridStart = addDays(first, -startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = addDays(gridStart, idx);
      return {
        date: d,
        ymd: toYmdLocal(d),
        inMonth: d.getMonth() === anchorDate.getMonth(),
      };
    });
  }, [anchorDate]);

  const weekCells = useMemo(() => {
    const startOfWeek = addDays(anchorDate, -anchorDate.getDay());
    return Array.from({ length: 7 }, (_, idx) => {
      const d = addDays(startOfWeek, idx);
      return { date: d, ymd: toYmdLocal(d) };
    });
  }, [anchorDate]);

  const dayYmd = toYmdLocal(anchorDate);
  const dayTasks = (tasksByDate.get(dayYmd) || []).sort((a, b) =>
    (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')
  );

  const headerTitle =
    mode === 'month'
      ? anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : mode === 'week'
      ? `${formatDateByPreference(weekCells[0].ymd, settings.dateFormat, settings.timezone)} – ${formatDateByPreference(weekCells[6].ymd, settings.dateFormat, settings.timezone)}`
      : anchorDate.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">Calendar</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">{headerTitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['day', 'week', 'month'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                  mode === m
                    ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => navigate(-1)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next period"
              onClick={() => navigate(1)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Month View */}
      {mode === 'month' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/70">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="px-2 py-2.5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthCells.map((cell) => {
              const items = tasksByDate.get(cell.ymd) || [];
              const isToday = cell.ymd === todayYmd;
              return (
                <div
                  key={cell.ymd}
                  className={`min-h-[96px] sm:min-h-[116px] p-1.5 sm:p-2 flex flex-col gap-1 ${
                    cell.inMonth ? '' : 'bg-slate-50/70 dark:bg-slate-900/40 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold tabular-nums w-6 h-6 inline-flex items-center justify-center rounded-full ${
                        isToday
                          ? 'bg-[#6366F1] text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add task on ${cell.ymd}`}
                      onClick={() => onCreateTaskForDate(cell.ymd)}
                      className="p-0.5 rounded text-slate-300 hover:text-[#6366F1] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-y-auto">
                    {items.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTask(t)}
                        className={`w-full text-left rounded px-1.5 py-0.5 text-[11px] font-medium truncate transition-colors ${
                          t.status === 'Completed'
                            ? 'bg-[#ECFDF5] text-[#059669] dark:bg-[#10B981]/15 dark:text-[#6EE7B7] line-through'
                            : t.importance === 'Urgent'
                            ? 'bg-[#FEF2F2] text-[#DC2626] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]'
                            : 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-[#A5B4FC]'
                        }`}
                      >
                        {t.dueTime ? `${t.dueTime} ` : ''}
                        {t.title}
                      </button>
                    ))}
                    {items.length > 3 && (
                      <div className="text-[10px] text-slate-400 px-1 tabular-nums">+{items.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Week View */}
      {mode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekCells.map((cell) => {
            const items = (tasksByDate.get(cell.ymd) || []).sort((a, b) =>
              (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59')
            );
            const isToday = cell.ymd === todayYmd;
            return (
              <div
                key={cell.ymd}
                className={`rounded-xl border p-3 bg-white dark:bg-[#101828] min-h-[240px] flex flex-col ${
                  isToday ? 'border-[#6366F1]' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-[11px] font-medium text-slate-400">
                      {cell.date.toLocaleDateString('en-US', { weekday: 'short' })}
                    </div>
                    <div className={`text-sm font-bold tabular-nums ${isToday ? 'text-[#6366F1]' : 'text-[#101828] dark:text-white'}`}>
                      {cell.date.getDate()}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Add task on ${cell.ymd}`}
                    onClick={() => onCreateTaskForDate(cell.ymd)}
                    className="p-1 rounded text-slate-400 hover:text-[#6366F1]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2 flex-1">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-slate-400 pt-2">No tasks</p>
                  ) : (
                    items.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTask(t)}
                        className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/70 p-2 hover:border-[#6366F1]/60 transition-colors"
                      >
                        <div className="text-[10px] font-mono text-slate-400 tabular-nums">{t.dueTime || 'All day'}</div>
                        <div className="text-xs font-semibold text-[#101828] dark:text-slate-100 line-clamp-2 mt-0.5">
                          {t.title}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {mode === 'day' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Schedule for {formatDateByPreference(dayYmd, settings.dateFormat, settings.timezone)} ({dayTasks.length})
            </span>
            <button
              type="button"
              onClick={() => onCreateTaskForDate(dayYmd)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#6366F1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4F46E5]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
          </div>
          {dayTasks.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No tasks scheduled for this date.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {dayTasks.map((t) => (
                <li key={t.id} className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <button type="button" onClick={() => onSelectTask(t)} className="text-left min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-[#6366F1] font-semibold w-14 shrink-0 tabular-nums">
                        {t.dueTime || 'All day'}
                      </span>
                      <span className="text-sm font-semibold text-[#101828] dark:text-slate-100 truncate">
                        {t.title}
                      </span>
                    </div>
                    <div className="pl-17 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {t.assignedToName} · {t.status}
                    </div>
                  </button>
                  <ImportanceLabel value={t.importance} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
