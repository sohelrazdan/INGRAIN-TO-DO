import type { Importance, Task, TaskStatus } from '../types.ts';

export function migrateImportance(raw: unknown): Importance {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'high' || val === 'urgent') return 'High';
  if (val === 'low') return 'Low';
  return 'Medium';
}

export function migrateStatus(raw: unknown): TaskStatus {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'in progress') return 'In Progress';
  if (val === 'on hold' || val === 'cancelled' || val === 'canceled') return 'On Hold';
  if (val === 'completed' || val === 'done') return 'Completed';
  return 'Pending';
}

export function getLocalYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateShort(raw: string): string {
  if (!raw) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '—';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

export function formatDateTimeShort(iso: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

export function toDateTimeLocalValue(iso: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function isTaskOverdue(task: Task, todayYmd: string = getLocalYmd()): boolean {
  if (!task.dueDate || task.status === 'Completed') return false;
  return task.dueDate < todayYmd;
}

export function isTaskDueToday(task: Task, todayYmd: string = getLocalYmd()): boolean {
  if (!task.dueDate || task.status === 'Completed') return false;
  return task.dueDate === todayYmd;
}

export function isReminderToday(task: Task, todayYmd: string = getLocalYmd()): boolean {
  if (!task.reminderAt || task.status === 'Completed') return false;
  const dt = new Date(task.reminderAt);
  if (Number.isNaN(dt.getTime())) return false;
  return getLocalYmd(dt) === todayYmd;
}

export interface AgendaSummary {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  overdueTasks: Task[];
  dueTodayTasks: Task[];
  reminderTodayTasks: Task[];
}

export function computeAgendaSummary(tasks: Task[], now: Date = new Date()): AgendaSummary {
  const todayYmd = getLocalYmd(now);

  let pending = 0;
  let inProgress = 0;
  let completed = 0;

  const overdueTasks: Task[] = [];
  const dueTodayTasks: Task[] = [];
  const reminderTodayTasks: Task[] = [];

  for (const task of tasks) {
    if (task.status === 'Pending') pending += 1;
    else if (task.status === 'In Progress') inProgress += 1;
    else if (task.status === 'Completed') completed += 1;

    if (isTaskOverdue(task, todayYmd)) {
      overdueTasks.push(task);
    } else if (isTaskDueToday(task, todayYmd)) {
      dueTodayTasks.push(task);
    }

    if (isReminderToday(task, todayYmd)) {
      reminderTodayTasks.push(task);
    }
  }

  overdueTasks.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  dueTodayTasks.sort((a, b) => a.serialNumber - b.serialNumber);
  reminderTodayTasks.sort((a, b) => a.reminderAt.localeCompare(b.reminderAt));

  return {
    total: tasks.length,
    pending,
    inProgress,
    completed,
    overdueTasks,
    dueTodayTasks,
    reminderTodayTasks,
  };
}

export interface TaskFilterParams {
  search: string;
  employeeId: string; // 'ALL' or employee id
  importance: Importance | 'ALL';
  status: TaskStatus | 'ALL';
  dueDate: string; // '' or YYYY-MM-DD
}

export function filterTasks(tasks: Task[], filters: TaskFilterParams): Task[] {
  const q = filters.search.trim().toLowerCase();
  return tasks.filter((task) => {
    if (filters.employeeId !== 'ALL') {
      if (task.assignedTo !== filters.employeeId && task.createdBy !== filters.employeeId) {
        return false;
      }
    }
    if (filters.importance !== 'ALL' && task.importance !== filters.importance) {
      return false;
    }
    if (filters.status !== 'ALL' && task.status !== filters.status) {
      return false;
    }
    if (filters.dueDate && task.dueDate !== filters.dueDate) {
      return false;
    }
    if (q) {
      const hay = `${task.serialNumber} ${task.title} ${task.createdByName} ${task.assignedToName} ${task.status} ${task.importance}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
