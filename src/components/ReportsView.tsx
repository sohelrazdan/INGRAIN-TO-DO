import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  computeDashboardMetrics,
  computeProjectStats,
  formatDateByPreference,
  generateTasksCsv,
  isTaskOverdue,
} from '../utils/taskLogic';

const IMPORTANCE_COLORS: Record<string, string> = {
  Urgent: '#EF4444',
  High: '#F97316',
  Medium: '#F59E0B',
  Low: '#3B82F6',
  Normal: '#64748B',
};

export const ReportsView: React.FC = () => {
  const { tasks, projects, members, settings, activeWorkspace, pushToast } = useWorkspace();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');

  const filteredTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.archived) return false;
        if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
        return true;
      }),
    [tasks, projectFilter]
  );

  const now = new Date();
  const metrics = useMemo(
    () => computeDashboardMetrics(filteredTasks, members, now, settings.timezone),
    [filteredTasks, members, settings.timezone]
  );

  const overdueList = useMemo(
    () => filteredTasks.filter((t) => isTaskOverdue(t, now, settings.timezone)),
    [filteredTasks, settings.timezone]
  );

  const handleExportCsv = () => {
    const csv = generateTasksCsv(filteredTasks, projects, settings.dateFormat, settings.timezone);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `itask-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Excel-compatible CSV exported', 'success');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6 print-full-width">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Reports &amp; Productivity Analytics
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {activeWorkspace?.name} · Generated {formatDateByPreference(now.toISOString(), settings.dateFormat, settings.timezone, true)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize ${
                  period === p
                    ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter report by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101828] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101828] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Task Completion Rate</div>
          <div className="mt-1.5 text-2xl font-bold text-[#10B981] tabular-nums">{metrics.completionRate}%</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {metrics.completedTasks} completed of {metrics.totalTasks}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Pending vs. Completed</div>
          <div className="mt-1.5 text-2xl font-bold text-[#101828] dark:text-white tabular-nums">
            {metrics.pendingTasks} / {metrics.completedTasks}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {metrics.inProgressTasks} currently in progress
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Overdue Tasks</div>
          <div className="mt-1.5 text-2xl font-bold text-[#EF4444] tabular-nums">{metrics.overdueTasks}</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {metrics.totalTasks > 0 ? Math.round((metrics.overdueTasks / metrics.totalTasks) * 100) : 0}% of active backlog
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Reporting Window</div>
          <div className="mt-1.5 text-2xl font-bold text-[#6366F1] capitalize">{period}</div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {metrics.highPriorityTasks} open Urgent/High items
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-4">
            Tasks by Importance
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byImportance} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="importance" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="count" name="Tasks" radius={[4, 4, 0, 0]} maxBarSize={32}>
                  {metrics.byImportance.map((item) => (
                    <Cell key={item.importance} fill={IMPORTANCE_COLORS[item.importance] || '#6366F1'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-4">
            Tasks by Team Member
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byMember} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="total" name="Assigned" fill="#C7D2FE" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="completed" name="Completed" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Project-wise Progress & Overdue Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-4">
            Project-Wise Progress
          </h2>
          <div className="space-y-4">
            {projects.map((p) => {
              const s = computeProjectStats(p, filteredTasks);
              return (
                <div key={p.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                    <span className="font-semibold text-[#101828] dark:text-slate-100">{p.name}</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {s.completed}/{s.total} ({s.progress}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${s.progress}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-4 tabular-nums">
            Overdue Task Analysis ({overdueList.length})
          </h2>
          {overdueList.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              Zero overdue tasks in the selected scope.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {overdueList.map((t) => (
                <li key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101828] dark:text-slate-100 truncate">{t.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">{t.assignedToName} · {t.importance}</div>
                  </div>
                  <span className="font-mono text-[#EF4444] font-semibold tabular-nums shrink-0">
                    {formatDateByPreference(t.dueDate, settings.dateFormat, settings.timezone)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
