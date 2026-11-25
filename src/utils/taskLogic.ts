import type {
  DateFormatPreference,
  Importance,
  Project,
  RepeatRule,
  Task,
  TaskReminderItem,
  TaskStatus,
  WorkspaceMember,
} from '../types';

export const IMPORTANCE_RANK: Record<Importance, number> = {
  Urgent: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Normal: 1,
};

export const STATUS_RANK: Record<TaskStatus, number> = {
  'In Progress': 1,
  Pending: 2,
  'Not Started': 3,
  'Awaiting Approval': 4,
  'On Hold': 5,
  Completed: 6,
  Cancelled: 7,
};

/**
 * Return local YYYY-MM-DD for a Date in the requested IANA timezone.
 */
export function toDateYmdInTimezone(date: Date, timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function isTaskOverdue(task: Task, now: Date = new Date(), timezone = 'Asia/Kolkata'): boolean {
  if (task.archived || task.status === 'Completed' || task.status === 'Cancelled') return false;
  if (!task.dueDate) return false;
  const todayYmd = toDateYmdInTimezone(now, timezone);
  if (task.dueDate < todayYmd) return true;
  if (task.dueDate === todayYmd && task.dueTime) {
    const nowTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return task.dueTime < nowTime;
  }
  return false;
}

export interface DashboardMetrics {
  totalTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  overdueTasks: number;
  highPriorityTasks: number;
  completionRate: number;
  upcomingRemindersCount: number;
  weeklySeries: Array<{ day: string; date: string; completed: number; created: number }>;
  byImportance: Array<{ importance: Importance; count: number }>;
  byStatus: Array<{ status: TaskStatus; count: number }>;
  byMember: Array<{ uid: string; name: string; total: number; completed: number; overdue: number }>;
}

export function computeDashboardMetrics(
  tasks: Task[],
  members: WorkspaceMember[],
  now: Date = new Date(),
  timezone = 'Asia/Kolkata'
): DashboardMetrics {
  const active = tasks.filter((t) => !t.archived);
  const totalTasks = active.length;
  const completedTasks = active.filter((t) => t.status === 'Completed').length;
  const inProgressTasks = active.filter((t) => t.status === 'In Progress').length;
  const pendingTasks = active.filter(
    (t) =>
      t.status === 'Pending' ||
      t.status === 'Not Started' ||
      t.status === 'On Hold' ||
      t.status === 'Awaiting Approval'
  ).length;
  const overdueTasks = active.filter((t) => isTaskOverdue(t, now, timezone)).length;
  const highPriorityTasks = active.filter(
    (t) => (t.importance === 'Urgent' || t.importance === 'High') && t.status !== 'Completed' && t.status !== 'Cancelled'
  ).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const nowMs = now.getTime();
  const upcomingRemindersCount = active.reduce((acc, task) => {
    const upcoming = (task.reminders || []).filter(
      (r) => (r.status === 'scheduled' || r.status === 'snoozed') && Date.parse(r.triggerAt) >= nowMs - 60_000
    ).length;
    return acc + upcoming;
  }, 0);

  // Weekly 7-day productivity overview
  const weeklySeries: DashboardMetrics['weeklySeries'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const ymd = toDateYmdInTimezone(d, timezone);
    const dayLabel = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(d);
    const completed = active.filter(
      (t) => t.completedAt && toDateYmdInTimezone(new Date(t.completedAt), timezone) === ymd
    ).length;
    const created = active.filter(
      (t) => t.createdAt && toDateYmdInTimezone(new Date(t.createdAt), timezone) === ymd
    ).length;
    weeklySeries.push({ day: dayLabel, date: ymd, completed, created });
  }

  const importanceOrder: Importance[] = ['Urgent', 'High', 'Medium', 'Low', 'Normal'];
  const byImportance = importanceOrder.map((importance) => ({
    importance,
    count: active.filter((t) => t.importance === importance).length,
  }));

  const statusOrder: TaskStatus[] = [
    'Not Started',
    'Pending',
    'In Progress',
    'On Hold',
    'Awaiting Approval',
    'Completed',
    'Cancelled',
  ];
  const byStatus = statusOrder.map((status) => ({
    status,
    count: active.filter((t) => t.status === status).length,
  }));

  const memberMap = new Map<string, { uid: string; name: string; total: number; completed: number; overdue: number }>();
  for (const m of members) {
    memberMap.set(m.uid, { uid: m.uid, name: m.displayName, total: 0, completed: 0, overdue: 0 });
  }
  for (const t of active) {
    const uid = t.assignedTo || 'unassigned';
    const name = t.assignedToName || 'Unassigned';
    const entry = memberMap.get(uid) ?? { uid, name, total: 0, completed: 0, overdue: 0 };
    entry.total += 1;
    if (t.status === 'Completed') entry.completed += 1;
    if (isTaskOverdue(t, now, timezone)) entry.overdue += 1;
    memberMap.set(uid, entry);
  }

  return {
    totalTasks,
    pendingTasks,
    inProgressTasks,
    completedTasks,
    overdueTasks,
    highPriorityTasks,
    completionRate,
    upcomingRemindersCount,
    weeklySeries,
    byImportance,
    byStatus,
    byMember: Array.from(memberMap.values()).filter((m) => m.total > 0 || members.some((mem) => mem.uid === m.uid)),
  };
}

export interface AgendaBuckets {
  todayYmd: string;
  dueToday: Task[];
  overdue: Task[];
  remindersToday: Array<{ task: Task; reminder: TaskReminderItem }>;
  highPriority: Task[];
  upcomingDeadlines: Task[];
  completedToday: Task[];
  chronologicalTimeline: Task[];
  dailyTotalCount: number;
  dailyCompletedCount: number;
  dailyProgressPercent: number;
}

export function classifyAgendaTasks(
  tasks: Task[],
  now: Date = new Date(),
  timezone = 'Asia/Kolkata'
): AgendaBuckets {
  const active = tasks.filter((t) => !t.archived && t.status !== 'Cancelled');
  const todayYmd = toDateYmdInTimezone(now, timezone);
  const nextWeekYmd = toDateYmdInTimezone(new Date(now.getTime() + 7 * 86_400_000), timezone);

  const overdue = active
    .filter((t) => isTaskOverdue(t, now, timezone))
    .sort((a, b) => (a.dueDate + (a.dueTime || '23:59')).localeCompare(b.dueDate + (b.dueTime || '23:59')));

  const dueToday = active
    .filter((t) => t.dueDate === todayYmd && t.status !== 'Completed')
    .sort((a, b) => (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59'));

  const completedToday = active
    .filter(
      (t) =>
        t.status === 'Completed' &&
        ((t.completedAt && toDateYmdInTimezone(new Date(t.completedAt), timezone) === todayYmd) || t.dueDate === todayYmd)
    )
    .sort((a, b) => (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt));

  const remindersToday: Array<{ task: Task; reminder: TaskReminderItem }> = [];
  for (const task of active) {
    for (const reminder of task.reminders || []) {
      if (reminder.status === 'dismissed') continue;
      const triggerYmd = toDateYmdInTimezone(new Date(reminder.triggerAt), timezone);
      if (triggerYmd === todayYmd) {
        remindersToday.push({ task, reminder });
      }
    }
  }
  remindersToday.sort((a, b) => a.reminder.triggerAt.localeCompare(b.reminder.triggerAt));

  const highPriority = active
    .filter((t) => (t.importance === 'Urgent' || t.importance === 'High') && t.status !== 'Completed')
    .sort((a, b) => IMPORTANCE_RANK[b.importance] - IMPORTANCE_RANK[a.importance]);

  const upcomingDeadlines = active
    .filter((t) => t.dueDate > todayYmd && t.dueDate <= nextWeekYmd && t.status !== 'Completed')
    .sort((a, b) => (a.dueDate + (a.dueTime || '23:59')).localeCompare(b.dueDate + (b.dueTime || '23:59')));

  // Chronological timeline combines today's scheduled tasks + completed today
  const seen = new Set<string>();
  const chronologicalTimeline: Task[] = [];
  for (const t of [...dueToday, ...completedToday.filter((c) => c.dueDate === todayYmd)]) {
    if (!seen.has(t.id)) {
      seen.add(t.id);
      chronologicalTimeline.push(t);
    }
  }
  chronologicalTimeline.sort((a, b) => (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59'));

  const dailyTotalCount = dueToday.length + completedToday.length;
  const dailyCompletedCount = completedToday.length;
  const dailyProgressPercent =
    dailyTotalCount > 0 ? Math.round((dailyCompletedCount / dailyTotalCount) * 100) : 0;

  return {
    todayYmd,
    dueToday,
    overdue,
    remindersToday,
    highPriority,
    upcomingDeadlines,
    completedToday,
    chronologicalTimeline,
    dailyTotalCount,
    dailyCompletedCount,
    dailyProgressPercent,
  };
}

export function computeReminderTriggerTime(
  dueDate: string,
  dueTime: string,
  offsetMinutes: number | null,
  customIso?: string
): string {
  if (offsetMinutes === null && customIso) {
    const parsed = new Date(customIso);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  const baseDateStr = dueDate || new Date().toISOString().slice(0, 10);
  const baseTimeStr = dueTime || '09:00';
  const base = new Date(`${baseDateStr}T${baseTimeStr}:00`);
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + 15 * 60_000).toISOString();
  }
  const triggerMs = base.getTime() - (offsetMinutes ?? 0) * 60_000;
  return new Date(triggerMs).toISOString();
}

export function computeNextRecurrence(dateYmdOrIso: string, rule: RepeatRule): string {
  if (rule === 'none' || !dateYmdOrIso) return dateYmdOrIso;
  const isYmdOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateYmdOrIso);
  const date = isYmdOnly ? new Date(`${dateYmdOrIso}T00:00:00Z`) : new Date(dateYmdOrIso);
  if (Number.isNaN(date.getTime())) return dateYmdOrIso;

  if (rule === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  if (rule === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  if (rule === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);

  return isYmdOnly ? date.toISOString().slice(0, 10) : date.toISOString();
}

export function formatDateByPreference(
  isoOrYmd: string,
  format: DateFormatPreference = 'DD/MM/YYYY',
  timezone = 'Asia/Kolkata',
  includeTime = false
): string {
  if (!isoOrYmd) return '—';
  const isYmd = /^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd);
  let y: string;
  let m: string;
  let d: string;
  let timeStr = '';

  if (isYmd) {
    [y, m, d] = isoOrYmd.split('-');
  } else {
    const parsed = new Date(isoOrYmd);
    if (Number.isNaN(parsed.getTime())) return isoOrYmd;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: includeTime ? '2-digit' : undefined,
        minute: includeTime ? '2-digit' : undefined,
        hour12: false,
      }).formatToParts(parsed);
      y = parts.find((p) => p.type === 'year')?.value ?? '2026';
      m = parts.find((p) => p.type === 'month')?.value ?? '01';
      d = parts.find((p) => p.type === 'day')?.value ?? '01';
      if (includeTime) {
        const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
        const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
        timeStr = ` ${hh}:${mm}`;
      }
    } catch {
      const iso = parsed.toISOString();
      [y, m, d] = iso.slice(0, 10).split('-');
      if (includeTime) timeStr = ` ${iso.slice(11, 16)}`;
    }
  }

  let datePart = `${d}/${m}/${y}`;
  if (format === 'MM/DD/YYYY') datePart = `${m}/${d}/${y}`;
  if (format === 'YYYY-MM-DD') datePart = `${y}-${m}-${d}`;

  return `${datePart}${timeStr}`;
}

export interface TaskFilterState {
  search: string;
  projectId: string;
  assigneeUid: string;
  importance: Importance | 'ALL';
  status: TaskStatus | 'ALL';
}

export interface TaskSortConfig {
  field: 'serialNumber' | 'title' | 'importance' | 'createdAt' | 'dueDate' | 'status' | 'assignedToName';
  direction: 'asc' | 'desc';
}

export function filterAndSortTasks(
  tasks: Task[],
  filters: TaskFilterState,
  sort: TaskSortConfig
): Task[] {
  const q = filters.search.trim().toLowerCase();
  const filtered = tasks.filter((t) => {
    if (filters.projectId && filters.projectId !== 'ALL' && t.projectId !== filters.projectId) return false;
    if (filters.assigneeUid && filters.assigneeUid !== 'ALL' && t.assignedTo !== filters.assigneeUid) return false;
    if (filters.importance !== 'ALL' && t.importance !== filters.importance) return false;
    if (filters.status !== 'ALL' && t.status !== filters.status) return false;
    if (q) {
      const haystack = `${t.serialNumber} ${t.title} ${t.description} ${t.assignedToName} ${t.createdByName} ${t.status} ${t.importance}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const dir = sort.direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    switch (sort.field) {
      case 'serialNumber':
        return (a.serialNumber - b.serialNumber) * dir;
      case 'importance':
        return (IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance]) * dir;
      case 'status':
        return (STATUS_RANK[a.status] - STATUS_RANK[b.status]) * dir;
      case 'dueDate': {
        const av = a.dueDate ? `${a.dueDate}T${a.dueTime || '23:59'}` : '9999-12-31T23:59';
        const bv = b.dueDate ? `${b.dueDate}T${b.dueTime || '23:59'}` : '9999-12-31T23:59';
        return av.localeCompare(bv) * dir;
      }
      case 'createdAt':
        return a.createdAt.localeCompare(b.createdAt) * dir;
      case 'assignedToName':
        return (a.assignedToName || '').localeCompare(b.assignedToName || '') * dir;
      case 'title':
      default:
        return a.title.localeCompare(b.title) * dir;
    }
  });
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_.\-]+)/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 20);
}

export function computeProjectStats(project: Project, tasks: Task[]) {
  const projectTasks = tasks.filter((t) => !t.archived && t.projectId === project.id);
  const total = projectTasks.length;
  const completed = projectTasks.filter((t) => t.status === 'Completed').length;
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, progress };
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function generateTasksCsv(
  tasks: Task[],
  projects: Project[],
  dateFormat: DateFormatPreference = 'DD/MM/YYYY',
  timezone = 'Asia/Kolkata'
): string {
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const headers = [
    'Sr. No.',
    'Task',
    'Description',
    'Project',
    'Importance',
    'Status',
    'Created By',
    'Created On',
    'Assigned To',
    'Due Date',
    'Due Time',
    'Completed On',
    'Subtasks Done',
    'Comments',
  ];

  const rows = tasks.map((t) => {
    const subDone = (t.subtasks || []).filter((s) => s.completed).length;
    const subTotal = (t.subtasks || []).length;
    return [
      t.serialNumber,
      t.title,
      t.description,
      projectMap.get(t.projectId) || 'General',
      t.importance,
      t.status,
      t.createdByName,
      formatDateByPreference(t.createdAt, dateFormat, timezone, true),
      t.assignedToName || 'Unassigned',
      t.dueDate ? formatDateByPreference(t.dueDate, dateFormat, timezone) : '',
      t.dueTime || '',
      t.completedAt ? formatDateByPreference(t.completedAt, dateFormat, timezone, true) : '',
      subTotal > 0 ? `${subDone}/${subTotal}` : '0/0',
      t.commentCount || 0,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prefix UTF-8 BOM for seamless Microsoft Excel compatibility
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function validateTaskInput(input: { title: string; description?: string }): { valid: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { valid: false, error: 'Task title is required.' };
  if (title.length > 200) return { valid: false, error: 'Task title must be 200 characters or fewer.' };
  if (input.description && input.description.length > 5000) {
    return { valid: false, error: 'Description must be 5,000 characters or fewer.' };
  }
  return { valid: true };
}
