import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAgendaTasks,
  computeDashboardMetrics,
  computeNextRecurrence,
  computeProjectStats,
  computeReminderTriggerTime,
  extractMentions,
  filterAndSortTasks,
  formatDateByPreference,
  generateTasksCsv,
  isTaskOverdue,
  validateTaskInput,
} from './taskLogic';
import type { Project, Task, WorkspaceMember } from '../types';

const NOW = new Date('2026-11-24T10:30:00+05:30'); // 2026-11-24 10:30 IST

const MEMBERS: WorkspaceMember[] = [
  {
    uid: 'u1',
    workspaceId: 'ws1',
    displayName: 'Priya Sharma',
    role: 'admin',
    memberUids: ['u1', 'u2'],
    joinedAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    uid: 'u2',
    workspaceId: 'ws1',
    displayName: 'Arjun Nair',
    role: 'member',
    memberUids: ['u1', 'u2'],
    joinedAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
];

const PROJECTS: Project[] = [
  {
    id: 'p1',
    workspaceId: 'ws1',
    name: 'Q4 Launch',
    description: 'Release milestone',
    color: '#6366F1',
    deadline: '2026-12-01',
    ownerId: 'u1',
    memberUids: ['u1', 'u2'],
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
];

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    workspaceId: 'ws1',
    serialNumber: 1,
    title: 'Sample Task',
    description: '',
    projectId: 'p1',
    importance: 'Medium',
    status: 'Pending',
    createdBy: 'u1',
    createdByName: 'Priya Sharma',
    assignedTo: 'u1',
    assignedToName: 'Priya Sharma',
    dueDate: '2026-11-24',
    dueTime: '14:00',
    repeat: 'none',
    archived: false,
    completedAt: '',
    subtasks: [],
    attachments: [],
    reminders: [],
    commentCount: 0,
    memberUids: ['u1', 'u2'],
    createdAt: '2026-11-24T04:00:00Z',
    updatedAt: '2026-11-24T04:00:00Z',
    ...overrides,
  };
}

test('computeDashboardMetrics computes accurate live counts and completion rate', () => {
  const tasks: Task[] = [
    makeTask({ id: 't1', serialNumber: 1, status: 'Completed', completedAt: '2026-11-24T05:00:00Z', importance: 'High' }),
    makeTask({ id: 't2', serialNumber: 2, status: 'In Progress', dueDate: '2026-11-24', dueTime: '16:00', importance: 'Urgent' }),
    makeTask({ id: 't3', serialNumber: 3, status: 'Pending', dueDate: '2026-11-22', dueTime: '09:00', importance: 'High' }),
    makeTask({ id: 't4', serialNumber: 4, status: 'Not Started', archived: true }), // excluded from active
  ];

  const metrics = computeDashboardMetrics(tasks, MEMBERS, NOW, 'Asia/Kolkata');
  assert.equal(metrics.totalTasks, 3);
  assert.equal(metrics.completedTasks, 1);
  assert.equal(metrics.inProgressTasks, 1);
  assert.equal(metrics.pendingTasks, 1);
  assert.equal(metrics.overdueTasks, 1);
  assert.equal(metrics.highPriorityTasks, 2);
  assert.equal(metrics.completionRate, 33);
  assert.equal(metrics.weeklySeries.length, 7);
});

test('isTaskOverdue respects timezone, due time, and terminal states', () => {
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-23', status: 'Pending' }), NOW, 'Asia/Kolkata'), true);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-24', dueTime: '09:00', status: 'In Progress' }), NOW, 'Asia/Kolkata'), true);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-24', dueTime: '14:00', status: 'In Progress' }), NOW, 'Asia/Kolkata'), false);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-20', status: 'Completed' }), NOW, 'Asia/Kolkata'), false);
});

test('classifyAgendaTasks sorts chronological timeline and computes daily progress', () => {
  const tasks: Task[] = [
    makeTask({ id: 't1', dueDate: '2026-11-24', dueTime: '15:00', status: 'In Progress' }),
    makeTask({ id: 't2', dueDate: '2026-11-24', dueTime: '11:00', status: 'Pending' }),
    makeTask({ id: 't3', dueDate: '2026-11-24', dueTime: '09:30', status: 'Completed', completedAt: '2026-11-24T04:00:00Z' }),
    makeTask({ id: 't4', dueDate: '2026-11-22', dueTime: '10:00', status: 'Pending', importance: 'Urgent' }),
    makeTask({ id: 't5', dueDate: '2026-11-27', dueTime: '10:00', status: 'Not Started' }),
  ];

  const agenda = classifyAgendaTasks(tasks, NOW, 'Asia/Kolkata');
  assert.equal(agenda.overdue.length, 1);
  assert.equal(agenda.dueToday.length, 2);
  assert.equal(agenda.completedToday.length, 1);
  assert.equal(agenda.upcomingDeadlines.length, 1);
  assert.equal(agenda.dailyTotalCount, 3);
  assert.equal(agenda.dailyCompletedCount, 1);
  assert.equal(agenda.dailyProgressPercent, 33);
  assert.deepEqual(
    agenda.chronologicalTimeline.map((t) => t.id),
    ['t3', 't2', 't1']
  );
});

test('computeReminderTriggerTime and computeNextRecurrence calculate exact offsets', () => {
  const trigger = computeReminderTriggerTime('2026-11-24', '14:00', 30);
  const diffMinutes = (new Date('2026-11-24T14:00:00').getTime() - new Date(trigger).getTime()) / 60_000;
  assert.equal(diffMinutes, 30);

  assert.equal(computeNextRecurrence('2026-11-24', 'daily'), '2026-11-25');
  assert.equal(computeNextRecurrence('2026-11-24', 'weekly'), '2026-12-01');
  assert.equal(computeNextRecurrence('2026-11-24', 'monthly'), '2026-12-24');
});

test('formatDateByPreference formats DD/MM/YYYY default and supports alternate formats', () => {
  assert.equal(formatDateByPreference('2026-11-24', 'DD/MM/YYYY', 'Asia/Kolkata'), '24/11/2026');
  assert.equal(formatDateByPreference('2026-11-24', 'MM/DD/YYYY', 'Asia/Kolkata'), '11/24/2026');
  assert.equal(formatDateByPreference('2026-11-24', 'YYYY-MM-DD', 'Asia/Kolkata'), '2026-11-24');
});

test('filterAndSortTasks filters by importance and sorts descending by priority rank', () => {
  const tasks = [
    makeTask({ id: 't1', title: 'Low item', importance: 'Low' }),
    makeTask({ id: 't2', title: 'Urgent API Fix', importance: 'Urgent' }),
    makeTask({ id: 't3', title: 'High Review', importance: 'High' }),
  ];

  const sorted = filterAndSortTasks(
    tasks,
    { search: '', projectId: 'ALL', assigneeUid: 'ALL', importance: 'ALL', status: 'ALL' },
    { field: 'importance', direction: 'desc' }
  );
  assert.deepEqual(
    sorted.map((t) => t.importance),
    ['Urgent', 'High', 'Low']
  );
});

test('extractMentions extracts unique @handles cleanly', () => {
  assert.deepEqual(extractMentions('Looping @Priya and @arjun.nair plus @priya again'), ['priya', 'arjun.nair']);
});

test('computeProjectStats calculates completion percentage accurately', () => {
  const stats = computeProjectStats(PROJECTS[0], [
    makeTask({ id: 't1', projectId: 'p1', status: 'Completed' }),
    makeTask({ id: 't2', projectId: 'p1', status: 'Pending' }),
  ]);
  assert.deepEqual(stats, { total: 2, completed: 1, progress: 50 });
});

test('generateTasksCsv outputs Excel BOM and neutralizes formula injection', () => {
  const csv = generateTasksCsv([makeTask({ title: '=HYPERLINK("bad")', dueDate: '2026-11-24' })], PROJECTS);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes(`"'=HYPERLINK(""bad"")"`));
  assert.ok(csv.includes('"24/11/2026"'));
});

test('validateTaskInput rejects empty titles and enforces 200-char ceiling', () => {
  assert.equal(validateTaskInput({ title: '   ' }).valid, false);
  assert.equal(validateTaskInput({ title: 'a'.repeat(201) }).valid, false);
  assert.equal(validateTaskInput({ title: 'Ship v1.0' }).valid, true);
});
