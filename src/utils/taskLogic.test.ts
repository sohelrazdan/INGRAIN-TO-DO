import test from 'node:test';
import assert from 'node:assert/strict';
import type { Task } from '../types.ts';
import {
  computeAgendaSummary,
  filterTasks,
  formatDateShort,
  isTaskOverdue,
  migrateImportance,
  migrateStatus,
} from './taskLogic.ts';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'tsk_1',
    serialNumber: 1,
    title: 'Prepare monthly invoice sheet',
    importance: 'Medium',
    createdBy: 'emp_1',
    createdByName: 'Asha',
    createdOn: '2026-11-24T09:00:00.000Z',
    assignedTo: 'emp_2',
    assignedToName: 'Rohan',
    dueDate: '2026-11-25',
    status: 'Pending',
    completedAt: '',
    reminderAt: '',
    reminderSent: false,
    updatedAt: '2026-11-24T09:00:00.000Z',
    ...overrides,
  };
}

test('migrateImportance maps legacy priorities safely without data loss', () => {
  assert.equal(migrateImportance('Urgent'), 'High');
  assert.equal(migrateImportance('High'), 'High');
  assert.equal(migrateImportance('Medium'), 'Medium');
  assert.equal(migrateImportance('Normal'), 'Medium');
  assert.equal(migrateImportance('Low'), 'Low');
  assert.equal(migrateImportance(''), 'Medium');
});

test('migrateStatus maps legacy statuses safely without data loss', () => {
  assert.equal(migrateStatus('Not Started'), 'Pending');
  assert.equal(migrateStatus('Awaiting Approval'), 'Pending');
  assert.equal(migrateStatus('Pending'), 'Pending');
  assert.equal(migrateStatus('In Progress'), 'In Progress');
  assert.equal(migrateStatus('On Hold'), 'On Hold');
  assert.equal(migrateStatus('Cancelled'), 'On Hold');
  assert.equal(migrateStatus('Completed'), 'Completed');
});

test('isTaskOverdue flags past due dates only for incomplete tasks', () => {
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-24', status: 'Pending' }), '2026-11-25'), true);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-25', status: 'Pending' }), '2026-11-25'), false);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '2026-11-20', status: 'Completed' }), '2026-11-25'), false);
  assert.equal(isTaskOverdue(makeTask({ dueDate: '', status: 'Pending' }), '2026-11-25'), false);
});

test('computeAgendaSummary calculates 4 counters and buckets overdue, due today, and reminders today', () => {
  const now = new Date(2026, 10, 25, 10, 0, 0); // 2026-11-25 local
  const tasks: Task[] = [
    makeTask({ id: 't1', serialNumber: 1, dueDate: '2026-11-23', status: 'Pending' }),
    makeTask({ id: 't2', serialNumber: 2, dueDate: '2026-11-25', status: 'In Progress' }),
    makeTask({
      id: 't3',
      serialNumber: 3,
      dueDate: '2026-11-28',
      status: 'Pending',
      reminderAt: new Date(2026, 10, 25, 15, 30, 0).toISOString(),
    }),
    makeTask({ id: 't4', serialNumber: 4, dueDate: '2026-11-25', status: 'Completed' }),
  ];

  const summary = computeAgendaSummary(tasks, now);
  assert.equal(summary.total, 4);
  assert.equal(summary.pending, 2);
  assert.equal(summary.inProgress, 1);
  assert.equal(summary.completed, 1);
  assert.equal(summary.overdueTasks.length, 1);
  assert.equal(summary.overdueTasks[0].id, 't1');
  assert.equal(summary.dueTodayTasks.length, 1);
  assert.equal(summary.dueTodayTasks[0].id, 't2');
  assert.equal(summary.reminderTodayTasks.length, 1);
  assert.equal(summary.reminderTodayTasks[0].id, 't3');
});

test('filterTasks filters by search, employee, importance, status, and date', () => {
  const tasks: Task[] = [
    makeTask({ id: 't1', title: 'Audit payroll', importance: 'High', status: 'Pending', assignedTo: 'emp_2', dueDate: '2026-11-25' }),
    makeTask({ id: 't2', title: 'Order toner', importance: 'Low', status: 'Completed', assignedTo: 'emp_3', dueDate: '2026-11-26' }),
  ];

  const filtered = filterTasks(tasks, {
    search: 'payroll',
    employeeId: 'emp_2',
    importance: 'High',
    status: 'Pending',
    dueDate: '2026-11-25',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 't1');
});

test('formatDateShort formats YYYY-MM-DD cleanly to DD/MM/YYYY', () => {
  assert.equal(formatDateShort('2026-11-25'), '25/11/2026');
  assert.equal(formatDateShort(''), '—');
});
