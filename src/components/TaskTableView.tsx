import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  CheckCircle2,
  Copy,
  Edit3,
  LayoutList,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  IMPORTANCE_LEVELS,
  TASK_STATUSES,
  type Importance,
  type Task,
  type TaskLayoutMode,
  type TaskStatus,
} from '../types';
import {
  filterAndSortTasks,
  formatDateByPreference,
  isTaskOverdue,
  type TaskSortConfig,
} from '../utils/taskLogic';
import { Avatar } from './Avatar';
import { ImportanceLabel, ImportanceSelect, StatusSelect } from './StatusControls';

interface TaskTableViewProps {
  title: string;
  subtitle: string;
  tasks: Task[];
  initialProjectId?: string;
  onCreateTask: () => void;
  onSelectTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
}

const DEFAULT_COL_WIDTHS = {
  select: 36,
  sr: 56,
  task: 224,
  importance: 98,
  createdBy: 108,
  createdOn: 124,
  assignedTo: 132,
  dueDate: 112,
  status: 138,
  comments: 78,
  reminder: 104,
  actions: 116,
};

export const TaskTableView: React.FC<TaskTableViewProps> = ({
  title,
  subtitle,
  tasks,
  initialProjectId = 'ALL',
  onCreateTask,
  onSelectTask,
  onEditTask,
}) => {
  const {
    members,
    projects,
    settings,
    updateTask,
    duplicateTask,
    archiveTask,
    deleteTask,
    bulkUpdateTasks,
    bulkDeleteTasks,
  } = useWorkspace();

  const [layout, setLayout] = useState<TaskLayoutMode>('table');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectId);
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [importanceFilter, setImportanceFilter] = useState<Importance | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [sort, setSort] = useState<TaskSortConfig>({ field: 'serialNumber', direction: 'asc' });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');
  const [editingDueDateId, setEditingDueDateId] = useState<string | null>(null);
  const [colWidths, setColWidths] = useState(DEFAULT_COL_WIDTHS);

  const resizingRef = useRef<{ col: keyof typeof DEFAULT_COL_WIDTHS; startX: number; startW: number } | null>(null);

  const filteredTasks = useMemo(
    () =>
      filterAndSortTasks(
        tasks,
        {
          search,
          projectId: projectFilter,
          assigneeUid: assigneeFilter,
          importance: importanceFilter,
          status: statusFilter,
        },
        sort
      ),
    [tasks, search, projectFilter, assigneeFilter, importanceFilter, statusFilter, sort]
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);

  const toggleSort = (field: TaskSortConfig['field']) => {
    setSort((prev) =>
      prev.field === field
        ? { field, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: 'asc' }
    );
  };

  const startResize = (col: keyof typeof DEFAULT_COL_WIDTHS, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizingRef.current = { col, startX: e.clientX, startW: colWidths[col] };
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const delta = ev.clientX - resizingRef.current.startX;
      const nextWidth = Math.max(60, Math.min(480, resizingRef.current.startW + delta));
      setColWidths((prev) => ({ ...prev, [resizingRef.current!.col]: nextWidth }));
    };
    const onUp = () => {
      resizingRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const allSelected = filteredTasks.length > 0 && filteredTasks.every((t) => selectedIds.includes(t.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTasks.map((t) => t.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const commitInlineTitle = async (task: Task) => {
    const clean = editingTitleDraft.trim();
    setEditingTitleId(null);
    if (clean && clean !== task.title) {
      await updateTask(task.id, { title: clean });
    }
  };

  const renderSortIcon = (field: TaskSortConfig['field']) => {
    if (sort.field !== field) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sort.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#6366F1]" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#6366F1]" />
    );
  };

  const now = new Date();

  return (
    <div className="space-y-4">
      {/* Header & Layout Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">{title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {subtitle} · {filteredTasks.length} shown
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="hidden md:flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLayout('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                layout === 'table'
                  ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                layout === 'list'
                  ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              List
            </button>
          </div>

          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search tasks"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by task, assignee, description, or #number..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
          />
        </div>

        <select
          aria-label="Filter by project"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by team member"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Members</option>
          {members.map((m) => (
            <option key={m.uid} value={m.uid}>
              {m.displayName}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by importance"
          value={importanceFilter}
          onChange={(e) => setImportanceFilter(e.target.value as Importance | 'ALL')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Priorities</option>
          {IMPORTANCE_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'ALL')}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="ALL">All Statuses</option>
          {TASK_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl border border-[#6366F1]/30 bg-[#EEF2FF] dark:bg-[#6366F1]/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#4F46E5] dark:text-[#A5B4FC] tabular-nums">
            {selectedIds.length} task{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await bulkUpdateTasks(selectedIds, { status: 'Completed' });
                setSelectedIds([]);
              }}
              className="rounded-md bg-[#10B981] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap"
            >
              Mark Completed
            </button>
            <select
              aria-label="Bulk set importance"
              defaultValue=""
              onChange={async (e) => {
                if (!e.target.value) return;
                await bulkUpdateTasks(selectedIds, { importance: e.target.value as Importance });
                setSelectedIds([]);
                e.target.value = '';
              }}
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="">Set Priority...</option>
              {IMPORTANCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                await bulkUpdateTasks(selectedIds, { archived: true });
                setSelectedIds([]);
              }}
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={async () => {
                await bulkDeleteTasks(selectedIds);
                setSelectedIds([]);
              }}
              className="rounded-md bg-[#EF4444] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-500 hover:underline px-1.5"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] py-14 px-6 text-center">
          <p className="text-sm font-semibold text-[#101828] dark:text-slate-100">No tasks match this view</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Adjust your filters or create a new task to get started.
          </p>
          <button
            type="button"
            onClick={onCreateTask}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]"
          >
            <Plus className="w-4 h-4" />
            Create First Task
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Spreadsheet Table View */}
          {layout === 'table' && (
            <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left table-fixed min-w-[1440px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/70 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <th style={{ width: colWidths.select }} className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Select all visible tasks"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300 text-[#6366F1] focus:ring-[#6366F1]"
                        />
                      </th>
                      {(
                        [
                          { key: 'sr', label: 'Sr. No.', sortField: 'serialNumber' },
                          { key: 'task', label: 'Task', sortField: 'title' },
                          { key: 'importance', label: 'Importance', sortField: 'importance' },
                          { key: 'createdBy', label: 'Created By', sortField: null },
                          { key: 'createdOn', label: 'Created On', sortField: 'createdAt' },
                          { key: 'assignedTo', label: 'Assigned To', sortField: 'assignedToName' },
                          { key: 'dueDate', label: 'Due Date', sortField: 'dueDate' },
                          { key: 'status', label: 'Status', sortField: 'status' },
                          { key: 'comments', label: 'Comments', sortField: null },
                          { key: 'reminder', label: 'Reminder', sortField: null },
                          { key: 'actions', label: 'Actions', sortField: null },
                        ] as const
                      ).map((col) => (
                        <th
                          key={col.key}
                          style={{ width: colWidths[col.key] }}
                          className="relative px-3 py-2.5 select-none group"
                        >
                          {col.sortField ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(col.sortField)}
                              className="inline-flex items-center gap-1 hover:text-[#101828] dark:hover:text-white transition-colors whitespace-nowrap"
                            >
                              {col.label}
                              {renderSortIcon(col.sortField)}
                            </button>
                          ) : (
                            <span className="whitespace-nowrap">{col.label}</span>
                          )}
                          <span
                            role="separator"
                            aria-orientation="vertical"
                            aria-label={`Resize ${col.label} column`}
                            onMouseDown={(e) => startResize(col.key, e)}
                            className="absolute right-0 top-1.5 bottom-1.5 w-1.5 cursor-col-resize hover:bg-[#6366F1]/50 rounded"
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {filteredTasks.map((task) => {
                      const project = projectMap.get(task.projectId);
                      const assignee = memberMap.get(task.assignedTo);
                      const overdue = isTaskOverdue(task, now, settings.timezone);
                      const isSelected = selectedIds.includes(task.id);
                      const nextReminder = (task.reminders || []).find((r) => r.status !== 'dismissed');

                      return (
                        <tr
                          key={task.id}
                          className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors ${
                            isSelected ? 'bg-[#EEF2FF]/60 dark:bg-[#6366F1]/10' : ''
                          }`}
                        >
                          <td className="px-3 py-2.5 align-middle">
                            <input
                              type="checkbox"
                              aria-label={`Select task ${task.title}`}
                              checked={isSelected}
                              onChange={() => toggleSelectOne(task.id)}
                              className="rounded border-slate-300 text-[#6366F1] focus:ring-[#6366F1]"
                            />
                          </td>

                          <td className="px-3 py-2.5 align-middle font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {task.serialNumber}
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            {editingTitleId === task.id ? (
                              <input
                                type="text"
                                autoFocus
                                aria-label="Edit task title inline"
                                value={editingTitleDraft}
                                onChange={(e) => setEditingTitleDraft(e.target.value)}
                                onBlur={() => void commitInlineTitle(task)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitInlineTitle(task);
                                  if (e.key === 'Escape') setEditingTitleId(null);
                                }}
                                className="w-full rounded border border-[#6366F1] bg-white dark:bg-slate-900 px-2 py-1 text-xs text-[#101828] dark:text-white focus:outline-none"
                              />
                            ) : (
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectTask(task)}
                                    onDoubleClick={() => {
                                      setEditingTitleId(task.id);
                                      setEditingTitleDraft(task.title);
                                    }}
                                    className={`font-semibold text-left truncate hover:text-[#6366F1] transition-colors ${
                                      task.status === 'Completed'
                                        ? 'line-through text-slate-400'
                                        : 'text-[#101828] dark:text-slate-100'
                                    }`}
                                    title="Click to inspect, double-click to edit inline"
                                  >
                                    {task.title}
                                  </button>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {project ? (
                                    <span style={{ color: project.color }} className="font-medium">
                                      {project.name}
                                    </span>
                                  ) : (
                                    <span>General</span>
                                  )}
                                  {task.description && (
                                    <>
                                      <span className="mx-1" aria-hidden="true">·</span>
                                      <span>{task.description}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <ImportanceSelect
                              compact
                              value={task.importance}
                              ariaLabel={`Importance for ${task.title}`}
                              onChange={(next) => void updateTask(task.id, { importance: next })}
                            />
                          </td>

                          <td className="px-3 py-2.5 align-middle text-slate-600 dark:text-slate-300 truncate">
                            {task.createdByName}
                          </td>

                          <td className="px-3 py-2.5 align-middle text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatDateByPreference(task.createdAt, settings.dateFormat, settings.timezone, true)}
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Avatar name={task.assignedToName || 'U'} src={assignee?.photoURL} size="xs" />
                              <select
                                aria-label={`Assignee for ${task.title}`}
                                value={task.assignedTo}
                                onChange={(e) => void updateTask(task.id, { assignedTo: e.target.value })}
                                className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#6366F1] rounded py-0.5 truncate cursor-pointer"
                              >
                                <option value="" className="bg-white dark:bg-[#101828]">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.uid} value={m.uid} className="bg-white dark:bg-[#101828]">
                                    {m.displayName}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>

                          <td className="px-2.5 py-2.5 align-middle">
                            {editingDueDateId === task.id ? (
                              <input
                                type="date"
                                autoFocus
                                aria-label={`Due date for ${task.title}`}
                                value={task.dueDate}
                                onChange={(e) => {
                                  void updateTask(task.id, { dueDate: e.target.value });
                                  setEditingDueDateId(null);
                                }}
                                onBlur={() => setEditingDueDateId(null)}
                                className="w-full rounded border border-[#6366F1] bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs tabular-nums text-[#101828] dark:text-slate-100 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                aria-label={`Edit due date for ${task.title}`}
                                onClick={() => setEditingDueDateId(task.id)}
                                className={`w-full text-left rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 px-1.5 py-1 text-xs tabular-nums whitespace-nowrap transition-colors ${
                                  overdue ? 'text-[#EF4444] font-semibold' : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {task.dueDate
                                  ? formatDateByPreference(task.dueDate, settings.dateFormat, settings.timezone)
                                  : 'Set date'}
                              </button>
                            )}
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <StatusSelect
                              compact
                              value={task.status}
                              ariaLabel={`Status for ${task.title}`}
                              onChange={(next) => void updateTask(task.id, { status: next })}
                            />
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#6366F1] tabular-nums"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{task.commentCount || 0}</span>
                            </button>
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task)}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#6366F1] truncate max-w-full tabular-nums"
                            >
                              <Bell className={`w-3.5 h-3.5 shrink-0 ${nextReminder ? 'text-[#6366F1]' : 'text-slate-400'}`} />
                              <span className="truncate">
                                {nextReminder
                                  ? formatDateByPreference(nextReminder.triggerAt, settings.dateFormat, settings.timezone)
                                  : 'Set'}
                              </span>
                            </button>
                          </td>

                          <td className="px-3 py-2.5 align-middle">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                aria-label={`Edit "${task.title}"`}
                                onClick={() => onEditTask(task)}
                                className="p-1.5 rounded text-slate-400 hover:text-[#101828] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Duplicate "${task.title}"`}
                                onClick={() => void duplicateTask(task.id)}
                                className="p-1.5 rounded text-slate-400 hover:text-[#101828] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={task.archived ? `Restore "${task.title}"` : `Archive "${task.title}"`}
                                onClick={() => void archiveTask(task.id, !task.archived)}
                                className="p-1.5 rounded text-slate-400 hover:text-[#101828] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                {task.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete "${task.title}"`}
                                onClick={() => void deleteTask(task.id)}
                                className="p-1.5 rounded text-slate-400 hover:text-[#EF4444] hover:bg-[#FEF2F2] dark:hover:bg-[#EF4444]/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Desktop List View + Mobile Responsive Task Cards */}
          <div className={layout === 'list' ? 'space-y-2.5' : 'md:hidden space-y-3'}>
            {filteredTasks.map((task) => {
              const project = projectMap.get(task.projectId);
              const assignee = memberMap.get(task.assignedTo);
              const overdue = isTaskOverdue(task, now, settings.timezone);
              const isDone = task.status === 'Completed';

              return (
                <article
                  key={task.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        aria-label={`Toggle completion for "${task.title}"`}
                        onClick={() => void updateTask(task.id, { status: isDone ? 'Pending' : 'Completed' })}
                        className={`mt-0.5 shrink-0 ${isDone ? 'text-[#10B981]' : 'text-slate-300 hover:text-[#6366F1]'}`}
                      >
                        <CheckCircle2 className="w-5 h-5" />
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className={`text-left text-sm font-semibold leading-snug hover:text-[#6366F1] ${
                            isDone ? 'line-through text-slate-400' : 'text-[#101828] dark:text-slate-100'
                          }`}
                        >
                          <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">#{task.serialNumber}</span>
                          {task.title}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{project?.name || 'General'}</span>
                          <span aria-hidden="true">·</span>
                          <span className={overdue ? 'text-[#EF4444] font-semibold' : ''}>
                            {task.dueDate
                              ? formatDateByPreference(task.dueDate, settings.dateFormat, settings.timezone)
                              : 'No due date'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <ImportanceLabel value={task.importance} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit "${task.title}"`}
                        onClick={() => onEditTask(task)}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete "${task.title}"`}
                        onClick={() => void deleteTask(task.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Avatar name={task.assignedToName || 'U'} src={assignee?.photoURL} size="xs" />
                      <span className="text-xs text-slate-600 dark:text-slate-300">{task.assignedToName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusSelect
                        compact
                        value={task.status}
                        ariaLabel={`Card status for ${task.title}`}
                        onChange={(next) => void updateTask(task.id, { status: next })}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
