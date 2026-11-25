import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, MessageSquare, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  IMPORTANCE_OPTIONS,
  STATUS_OPTIONS,
  type Importance,
  type Task,
  type TaskStatus,
} from '../types';
import {
  filterTasks,
  formatDateShort,
  formatDateTimeShort,
  getLocalYmd,
  isTaskOverdue,
} from '../utils/taskLogic';

interface TaskTableViewProps {
  mode: 'all' | 'mine';
  highlightedTaskId: string | null;
  onOpenComments: (task: Task) => void;
  onOpenReminder: (task: Task) => void;
}

const IMPORTANCE_CLASS: Record<Importance, string> = {
  High: 'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/50 dark:border-red-900',
  Medium: 'text-orange-700 bg-orange-50 border-orange-200 dark:text-orange-300 dark:bg-orange-950/50 dark:border-orange-900',
  Low: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-900',
};

const STATUS_CLASS: Record<TaskStatus, string> = {
  Pending: 'text-orange-700 bg-orange-50 border-orange-200 dark:text-orange-300 dark:bg-orange-950/50 dark:border-orange-900',
  'In Progress': 'text-blue-700 bg-blue-50 border-blue-200 dark:text-blue-300 dark:bg-blue-950/50 dark:border-blue-900',
  'On Hold': 'text-slate-700 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700',
  Completed: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-900',
};

export const TaskTableView: React.FC<TaskTableViewProps> = ({
  mode,
  highlightedTaskId,
  onOpenComments,
  onOpenReminder,
}) => {
  const { user, employees, tasks, comments, updateTask, deleteTask } = useApp();
  const activeEmployees = useMemo(() => employees.filter((e) => e.active), [employees]);

  const [search, setSearch] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [importanceFilter, setImportanceFilter] = useState<Importance | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');
  const [editingDateId, setEditingDateId] = useState<string | null>(null);

  const baseTasks = useMemo(() => {
    if (mode === 'mine' && user) {
      return tasks.filter((t) => t.assignedTo === user.id || t.createdBy === user.id);
    }
    return tasks;
  }, [mode, tasks, user]);

  const filteredTasks = useMemo(
    () =>
      filterTasks(baseTasks, {
        search,
        employeeId: employeeFilter,
        importance: importanceFilter,
        status: statusFilter,
        dueDate: dateFilter,
      }),
    [baseTasks, search, employeeFilter, importanceFilter, statusFilter, dateFilter]
  );

  const commentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of comments) {
      map.set(c.taskId, (map.get(c.taskId) || 0) + 1);
    }
    return map;
  }, [comments]);

  const todayYmd = getLocalYmd();
  const hasFilters = Boolean(
    search || employeeFilter !== 'ALL' || importanceFilter !== 'ALL' || statusFilter !== 'ALL' || dateFilter
  );

  const clearFilters = () => {
    setSearch('');
    setEmployeeFilter('ALL');
    setImportanceFilter('ALL');
    setStatusFilter('ALL');
    setDateFilter('');
  };

  const canEditTask = (task: Task) =>
    user?.role === 'Admin' || task.createdBy === user?.id || task.assignedTo === user?.id || !task.assignedTo;

  const canDeleteTask = (task: Task) => user?.role === 'Admin' || task.createdBy === user?.id;

  const commitTitle = async (task: Task) => {
    const clean = editingTitleDraft.trim();
    setEditingTitleId(null);
    if (clean && clean !== task.title) {
      await updateTask(task.id, { title: clean });
    }
  };

  return (
    <div className="space-y-3">
      {/* Header + Compact Search & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-lg font-bold tracking-tight text-[#101828] dark:text-slate-50">
            {mode === 'mine' ? 'My Tasks' : 'All Tasks'}
          </h1>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search tasks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            />
          </div>

          <select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by importance"
            value={importanceFilter}
            onChange={(e) => setImportanceFilter(e.target.value as Importance | 'ALL')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Importance</option>
            {IMPORTANCE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'ALL')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Status</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter by due date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 tabular-nums"
          />

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-3 h-3" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Desktop Excel-Style Full-Width 11-Column Table */}
      <div className="hidden md:block rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="px-2.5 py-2.5 w-14 whitespace-nowrap">Sr. No.</th>
              <th className="px-2.5 py-2.5 min-w-[220px]">Task</th>
              <th className="px-2.5 py-2.5 w-28 whitespace-nowrap">Importance</th>
              <th className="px-2.5 py-2.5 w-28 whitespace-nowrap">Created By</th>
              <th className="px-2.5 py-2.5 w-32 whitespace-nowrap">Created On</th>
              <th className="px-2.5 py-2.5 w-36 whitespace-nowrap">Assigned To</th>
              <th className="px-2.5 py-2.5 w-28 whitespace-nowrap">Due Date</th>
              <th className="px-2.5 py-2.5 w-32 whitespace-nowrap">Status</th>
              <th className="px-2.5 py-2.5 w-20 whitespace-nowrap text-center">Comments</th>
              <th className="px-2.5 py-2.5 w-32 whitespace-nowrap">Reminder</th>
              <th className="px-2.5 py-2.5 w-20 whitespace-nowrap text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {hasFilters ? 'No tasks match your filters.' : 'No tasks yet. Click Add Task to create one.'}
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => {
                const editable = canEditTask(task);
                const deletable = canDeleteTask(task);
                const overdue = isTaskOverdue(task, todayYmd);
                const count = commentCounts.get(task.id) || 0;
                const isHighlighted = highlightedTaskId === task.id;

                return (
                  <tr
                    key={task.id}
                    data-task-id={task.id}
                    className={`transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                        : overdue
                        ? 'bg-red-50/25 dark:bg-red-950/10 hover:bg-red-50/50 dark:hover:bg-red-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {/* 1. Sr. No. */}
                    <td className="px-2.5 py-2 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {task.serialNumber}
                    </td>

                    {/* 2. Task (inline editable) */}
                    <td className="px-2.5 py-2">
                      {editingTitleId === task.id ? (
                        <input
                          type="text"
                          autoFocus
                          maxLength={200}
                          aria-label="Edit task name"
                          value={editingTitleDraft}
                          onChange={(e) => setEditingTitleDraft(e.target.value)}
                          onBlur={() => void commitTitle(task)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void commitTitle(task);
                            if (e.key === 'Escape') setEditingTitleId(null);
                          }}
                          className="w-full rounded border border-[#4F46E5] bg-white dark:bg-slate-900 px-2 py-1 text-xs text-[#101828] dark:text-white focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={!editable}
                          onClick={() => {
                            if (!editable) return;
                            setEditingTitleId(task.id);
                            setEditingTitleDraft(task.title);
                          }}
                          title={editable ? 'Click to edit task name' : task.title}
                          className={`w-full text-left font-medium truncate block rounded px-1 py-0.5 -mx-1 ${
                            editable ? 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-text' : 'cursor-default'
                          } ${
                            task.status === 'Completed'
                              ? 'line-through text-slate-400'
                              : overdue
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-[#101828] dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </button>
                      )}
                      {task.status === 'Completed' && task.completedAt && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                          Completed {formatDateTimeShort(task.completedAt)}
                        </div>
                      )}
                    </td>

                    {/* 3. Importance */}
                    <td className="px-2.5 py-2">
                      <select
                        aria-label={`Importance for ${task.title}`}
                        disabled={!editable}
                        value={task.importance}
                        onChange={(e) => void updateTask(task.id, { importance: e.target.value as Importance })}
                        className={`w-full rounded-md border px-2 py-1 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#4F46E5] disabled:opacity-60 disabled:cursor-not-allowed ${IMPORTANCE_CLASS[task.importance]}`}
                      >
                        {IMPORTANCE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* 4. Created By */}
                    <td className="px-2.5 py-2 text-slate-600 dark:text-slate-300 truncate max-w-[120px]">
                      {task.createdByName}
                    </td>

                    {/* 5. Created On */}
                    <td className="px-2.5 py-2 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTimeShort(task.createdOn)}
                    </td>

                    {/* 6. Assigned To */}
                    <td className="px-2.5 py-2">
                      <select
                        aria-label={`Assigned to for ${task.title}`}
                        disabled={!editable}
                        value={task.assignedTo}
                        onChange={(e) => void updateTask(task.id, { assignedTo: e.target.value })}
                        className="w-full rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 bg-transparent px-1.5 py-1 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#4F46E5] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="" className="bg-white dark:bg-[#101828]">
                          Unassigned
                        </option>
                        {activeEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id} className="bg-white dark:bg-[#101828]">
                            {emp.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* 7. Due Date (inline editable) */}
                    <td className="px-2.5 py-2">
                      {editingDateId === task.id && editable ? (
                        <input
                          type="date"
                          autoFocus
                          aria-label={`Due date for ${task.title}`}
                          value={task.dueDate}
                          onChange={(e) => {
                            void updateTask(task.id, { dueDate: e.target.value });
                            setEditingDateId(null);
                          }}
                          onBlur={() => setEditingDateId(null)}
                          className="w-full rounded border border-[#4F46E5] bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs tabular-nums text-[#101828] dark:text-slate-100 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={!editable}
                          aria-label={`Edit due date for ${task.title}`}
                          onClick={() => editable && setEditingDateId(task.id)}
                          className={`w-full text-left rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 px-1.5 py-1 text-xs tabular-nums whitespace-nowrap disabled:cursor-default ${
                            overdue
                              ? 'font-semibold text-red-600 dark:text-red-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {task.dueDate ? formatDateShort(task.dueDate) : 'Set date'}
                        </button>
                      )}
                    </td>

                    {/* 8. Status */}
                    <td className="px-2.5 py-2">
                      <select
                        aria-label={`Status for ${task.title}`}
                        disabled={!editable}
                        value={task.status}
                        onChange={(e) => void updateTask(task.id, { status: e.target.value as TaskStatus })}
                        className={`w-full rounded-md border px-2 py-1 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#4F46E5] disabled:opacity-60 disabled:cursor-not-allowed ${STATUS_CLASS[task.status]}`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* 9. Comments */}
                    <td className="px-2.5 py-2 text-center">
                      <button
                        type="button"
                        aria-label={`Comments for ${task.title}`}
                        onClick={() => onOpenComments(task)}
                        className="inline-flex items-center justify-center gap-1 rounded px-2 py-1 text-slate-600 dark:text-slate-300 hover:text-[#4F46E5] hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{count}</span>
                      </button>
                    </td>

                    {/* 10. Reminder */}
                    <td className="px-2.5 py-2">
                      <button
                        type="button"
                        disabled={!editable}
                        aria-label={`Reminder for ${task.title}`}
                        onClick={() => onOpenReminder(task)}
                        className={`inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-xs tabular-nums whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 ${
                          task.reminderAt
                            ? 'text-[#4F46E5] dark:text-[#818CF8] font-medium'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5 shrink-0" />
                        <span>{task.reminderAt ? formatDateTimeShort(task.reminderAt) : 'Set'}</span>
                      </button>
                    </td>

                    {/* 11. Actions */}
                    <td className="px-2.5 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {editable && task.status !== 'Completed' && (
                          <button
                            type="button"
                            aria-label={`Complete ${task.title}`}
                            title="Mark Completed"
                            onClick={() => void updateTask(task.id, { status: 'Completed' })}
                            className="p-1 rounded text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {deletable && (
                          <button
                            type="button"
                            aria-label={`Delete ${task.title}`}
                            title="Delete task"
                            onClick={() => void deleteTask(task.id)}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Cards */}
      <div className="md:hidden space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {hasFilters ? 'No tasks match your filters.' : 'No tasks yet. Tap + to add a task.'}
          </div>
        ) : (
          filteredTasks.map((task) => {
            const editable = canEditTask(task);
            const deletable = canDeleteTask(task);
            const overdue = isTaskOverdue(task, todayYmd);
            const count = commentCounts.get(task.id) || 0;

            return (
              <div
                key={task.id}
                className={`rounded-lg border p-3 bg-white dark:bg-[#101828] space-y-2.5 ${
                  highlightedTaskId === task.id
                    ? 'border-[#4F46E5] ring-1 ring-[#4F46E5]'
                    : overdue
                    ? 'border-red-300 dark:border-red-900'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                      <span>#{task.serialNumber}</span>
                      <span>·</span>
                      <span>By {task.createdByName}</span>
                    </div>
                    <p
                      className={`text-sm font-semibold mt-0.5 ${
                        task.status === 'Completed'
                          ? 'line-through text-slate-400'
                          : overdue
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-[#101828] dark:text-slate-50'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.status === 'Completed' && task.completedAt && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                        Completed {formatDateTimeShort(task.completedAt)}
                      </div>
                    )}
                  </div>

                  {deletable && (
                    <button
                      type="button"
                      aria-label={`Delete ${task.title}`}
                      onClick={() => void deleteTask(task.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label={`Importance for ${task.title}`}
                    disabled={!editable}
                    value={task.importance}
                    onChange={(e) => void updateTask(task.id, { importance: e.target.value as Importance })}
                    className={`rounded-md border px-2 py-1 text-xs font-semibold ${IMPORTANCE_CLASS[task.importance]}`}
                  >
                    {IMPORTANCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
                        {opt}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Status for ${task.title}`}
                    disabled={!editable}
                    value={task.status}
                    onChange={(e) => void updateTask(task.id, { status: e.target.value as TaskStatus })}
                    className={`rounded-md border px-2 py-1 text-xs font-semibold ${STATUS_CLASS[task.status]}`}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate">{task.assignedToName || 'Unassigned'}</span>
                    {task.dueDate && (
                      <span className={`tabular-nums ${overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''}`}>
                        · Due {formatDateShort(task.dueDate)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenComments(task)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {count}
                    </button>
                    <button
                      type="button"
                      disabled={!editable}
                      onClick={() => onOpenReminder(task)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 ${
                        task.reminderAt ? 'text-[#4F46E5] dark:text-[#818CF8]' : 'text-slate-500'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
