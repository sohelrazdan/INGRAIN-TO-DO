import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Circle,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import type { NavView, Task } from '../types';
import { classifyAgendaTasks, computeDashboardMetrics, formatDateByPreference } from '../utils/taskLogic';
import { ImportanceLabel } from './StatusControls';

interface DashboardViewProps {
  onNavigate: (view: NavView) => void;
  onQuickAdd: () => void;
  onSelectTask: (task: Task) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onQuickAdd,
  onSelectTask,
}) => {
  const { user, tasks, members, settings, updateTask } = useWorkspace();

  const now = new Date();
  const greeting = useMemo(() => {
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: settings.timezone,
        hour: '2-digit',
        hour12: false,
      }).format(now)
    );
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [settings.timezone]);

  const formattedTodayHeader = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: settings.timezone,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      return now.toDateString();
    }
  }, [settings.timezone]);

  const metrics = useMemo(
    () => computeDashboardMetrics(tasks, members, now, settings.timezone),
    [tasks, members, settings.timezone]
  );

  const agenda = useMemo(
    () => classifyAgendaTasks(tasks, now, settings.timezone),
    [tasks, settings.timezone]
  );

  const upcomingReminders = useMemo(() => {
    const nowMs = Date.now();
    const list: Array<{ task: Task; label: string; triggerAt: string; id: string }> = [];
    for (const t of tasks) {
      if (t.archived || t.status === 'Completed' || t.status === 'Cancelled') continue;
      for (const r of t.reminders || []) {
        if (r.status === 'scheduled' || r.status === 'snoozed') {
          if (Date.parse(r.triggerAt) >= nowMs - 3_600_000) {
            list.push({ task: t, label: r.label, triggerAt: r.triggerAt, id: r.id });
          }
        }
      }
    }
    return list.sort((a, b) => a.triggerAt.localeCompare(b.triggerAt)).slice(0, 5);
  }, [tasks]);

  const donutData = [
    { name: 'Completed', value: metrics.completedTasks, color: '#10B981' },
    { name: 'In Progress', value: metrics.inProgressTasks, color: '#6366F1' },
    { name: 'Pending', value: metrics.pendingTasks, color: '#F59E0B' },
  ].filter((d) => d.value > 0);

  const kpis: Array<{
    label: string;
    value: number;
    targetView: NavView;
    accentClass: string;
  }> = [
    { label: 'Total Tasks', value: metrics.totalTasks, targetView: 'all-tasks', accentClass: 'text-[#101828] dark:text-white' },
    { label: 'Pending', value: metrics.pendingTasks, targetView: 'all-tasks', accentClass: 'text-[#D97706] dark:text-[#FBBF24]' },
    { label: 'In Progress', value: metrics.inProgressTasks, targetView: 'kanban', accentClass: 'text-[#6366F1] dark:text-[#818CF8]' },
    { label: 'Completed', value: metrics.completedTasks, targetView: 'completed', accentClass: 'text-[#10B981] dark:text-[#34D399]' },
    { label: 'Overdue', value: metrics.overdueTasks, targetView: 'overdue', accentClass: 'text-[#EF4444] dark:text-[#F87171]' },
    { label: 'High Priority', value: metrics.highPriorityTasks, targetView: 'all-tasks', accentClass: 'text-[#EA580C] dark:text-[#FB923C]' },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{formattedTodayHeader}</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101828] dark:text-slate-50 mt-1 text-balance">
            {greeting}, {user?.displayName.split(' ')[0] || 'there'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onQuickAdd}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4F46E5] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Quick Add Task
        </button>
      </div>

      {/* Live 6-Metric KPI Grid (Single-Elevation, Hairline Borders, Tabular Figures) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3" data-testid="dashboard-kpis">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.targetView)}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 hover:border-[#6366F1]/50 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className={`mt-2 text-2xl font-bold tabular-nums ${kpi.accentClass}`}>{kpi.value}</div>
          </button>
        ))}
      </div>

      {/* Analytics Row: Weekly Productivity + Completion Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
                Weekly Productivity Overview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tasks created versus completed over the past 7 days
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#C7D2FE]" aria-hidden="true" />
                  Created
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#6366F1]" aria-hidden="true" />
                  Completed
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-[#6366F1] hover:underline whitespace-nowrap"
              >
                View Reports
              </button>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.weeklySeries} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid rgba(148,163,184,0.25)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="created" name="Created" fill="#C7D2FE" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="completed" name="Completed" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
              Task Completion Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {metrics.completedTasks} of {metrics.totalTasks} active tasks completed
            </p>
          </div>

          <div className="relative h-44 w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData.length > 0 ? donutData : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={72}
                  paddingAngle={2}
                  stroke="none"
                >
                  {(donutData.length > 0 ? donutData : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]).map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-[#101828] dark:text-white tabular-nums">
                {metrics.completionRate}%
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Completed</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
            <span>Done: {metrics.completedTasks}</span>
            <span>Active: {metrics.inProgressTasks}</span>
            <span>Pending: {metrics.pendingTasks}</span>
          </div>
        </section>
      </div>

      {/* Today's Agenda Preview + Upcoming Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#6366F1]" />
              <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
                Today&apos;s Agenda
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#6366F1] hover:underline"
            >
              Open Agenda
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {agenda.chronologicalTimeline.length === 0 && agenda.overdue.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">All clear for today</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Schedule a task for today or review upcoming deadlines.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...agenda.overdue.slice(0, 2), ...agenda.chronologicalTimeline].slice(0, 6).map((task) => {
                const isDone = task.status === 'Completed';
                const isOver = agenda.overdue.some((o) => o.id === task.id);
                return (
                  <li key={task.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        aria-label={`Mark "${task.title}" ${isDone ? 'pending' : 'completed'}`}
                        onClick={() =>
                          void updateTask(task.id, { status: isDone ? 'Pending' : 'Completed' })
                        }
                        className={`shrink-0 ${isDone ? 'text-[#10B981]' : 'text-slate-300 hover:text-[#6366F1]'}`}
                      >
                        {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className="text-left min-w-0"
                      >
                        <div
                          className={`text-sm font-medium truncate ${
                            isDone ? 'line-through text-slate-400' : 'text-[#101828] dark:text-slate-100 hover:text-[#6366F1]'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {isOver ? (
                            <span className="text-[#EF4444] font-medium">
                              Overdue ({formatDateByPreference(task.dueDate, settings.dateFormat, settings.timezone)})
                            </span>
                          ) : (
                            <span>{task.dueTime || 'Anytime today'}</span>
                          )}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{task.assignedToName}</span>
                        </div>
                      </button>
                    </div>
                    <ImportanceLabel value={task.importance} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#6366F1]" />
              <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
                Upcoming Reminders
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-xs font-semibold text-[#6366F1] hover:underline"
            >
              Manage
            </button>
          </div>

          {upcomingReminders.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No upcoming reminders</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Add reminders on any task to receive scheduled push notifications.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingReminders.map((item) => (
                <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectTask(item.task)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-sm font-medium text-[#101828] dark:text-slate-100 hover:text-[#6366F1] truncate">
                      {item.task.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {item.label} · {formatDateByPreference(item.triggerAt, settings.dateFormat, settings.timezone, true)}
                    </div>
                  </button>
                  <ImportanceLabel value={item.task.importance} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
