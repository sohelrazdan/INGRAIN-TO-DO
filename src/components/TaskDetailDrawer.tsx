import React, { useMemo, useState } from 'react';
import {
  Archive,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { REMINDER_PRESETS, type RepeatRule, type Task, type TaskReminderItem } from '../types';
import { computeReminderTriggerTime, formatDateByPreference, toDateYmdInTimezone } from '../utils/taskLogic';
import { Avatar } from './Avatar';
import { ImportanceSelect, StatusSelect } from './StatusControls';

interface TaskDetailDrawerProps {
  task: Task | null;
  onClose: () => void;
  onEditFull: (task: Task) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({ task, onClose, onEditFull }) => {
  const {
    members,
    projects,
    comments,
    activities,
    settings,
    updateTask,
    duplicateTask,
    archiveTask,
    deleteTask,
    addComment,
    snoozeTaskReminder,
    uploadAttachment,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const [commentBody, setCommentBody] = useState('');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [reminderPreset, setReminderPreset] = useState<TaskReminderItem['preset']>('15m');
  const [reminderRecurrence, setReminderRecurrence] = useState<RepeatRule>('none');

  const taskComments = useMemo(
    () => (task ? comments.filter((c) => c.taskId === task.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [comments, task]
  );

  const taskActivities = useMemo(
    () => (task ? activities.filter((a) => a.taskId === task.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []),
    [activities, task]
  );

  if (!task) return null;

  const project = projects.find((p) => p.id === task.projectId);
  const completedSubtasks = (task.subtasks || []).filter((s) => s.completed).length;

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    await addComment(task.id, commentBody);
    setCommentBody('');
  };

  const handleToggleSubtask = async (subId: string) => {
    const next = (task.subtasks || []).map((s) => (s.id === subId ? { ...s, completed: !s.completed } : s));
    await updateTask(task.id, { subtasks: next }, 'updated checklist item');
  };

  const handleAddSubtask = async () => {
    const clean = subtaskInput.trim();
    if (!clean) return;
    const next = [
      ...(task.subtasks || []),
      { id: `st_${Date.now().toString(36)}`, title: clean.slice(0, 160), completed: false },
    ].slice(0, 50);
    setSubtaskInput('');
    await updateTask(task.id, { subtasks: next }, `added subtask "${clean.slice(0, 60)}"`);
  };

  const handleAddReminder = async () => {
    const presetMeta = REMINDER_PRESETS.find((p) => p.preset === reminderPreset) || REMINDER_PRESETS[2];
    const triggerAt = computeReminderTriggerTime(
      task.dueDate || toDateYmdInTimezone(new Date(), settings.timezone),
      task.dueTime || '17:00',
      presetMeta.offsetMinutes ?? 15
    );
    const id = `rem_${Date.now().toString(36)}`;
    const newReminder: TaskReminderItem = {
      id,
      preset: reminderPreset,
      label: presetMeta.label,
      triggerAt,
      recurrence: reminderRecurrence,
      status: 'scheduled',
      dedupeKey: `${task.id}_${id}_${triggerAt}`,
    };
    const next: TaskReminderItem[] = [...(task.reminders || []), newReminder].slice(0, 10);
    await updateTask(task.id, { reminders: next }, `scheduled reminder (${presetMeta.label})`);
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const att = await uploadAttachment(file);
    await updateTask(
      task.id,
      { attachments: [...(task.attachments || []), att].slice(0, 20) },
      `attached file "${att.name}"`
    );
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Task details for ${task.title}`}
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#101828] h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-mono font-semibold text-[#6366F1]">#{task.serialNumber}</span>
            <span aria-hidden="true">·</span>
            <span>{project?.name || 'General'}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEditFull(task)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Edit
            </button>
            <button
              type="button"
              aria-label="Duplicate task"
              onClick={() => void duplicateTask(task.id)}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={task.archived ? 'Restore task' : 'Archive task'}
              onClick={() => {
                void archiveTask(task.id, !task.archived);
                onClose();
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Archive className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Delete task"
              onClick={() => {
                void deleteTask(task.id);
                onClose();
              }}
              className="p-2 rounded-lg text-slate-500 hover:text-[#EF4444] hover:bg-[#FEF2F2] dark:hover:bg-[#EF4444]/10"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Close task detail panel"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Title & Description */}
          <div>
            <h2 className="text-lg font-bold text-[#101828] dark:text-slate-50 leading-snug">{task.title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {task.description || 'No additional description provided.'}
            </p>
            <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Created by <strong className="text-slate-700 dark:text-slate-200">{task.createdByName}</strong> on{' '}
              {formatDateByPreference(task.createdAt, settings.dateFormat, settings.timezone, true)}
              {task.completedAt && (
                <>
                  {' '}· Completed on{' '}
                  <strong className="text-[#10B981]">
                    {formatDateByPreference(task.completedAt, settings.dateFormat, settings.timezone, true)}
                  </strong>
                </>
              )}
            </div>
          </div>

          {/* Core Editable Metadata Grid */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-200 dark:border-slate-800">
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">Status</span>
              <StatusSelect
                value={task.status}
                ariaLabel={`Change status for ${task.title}`}
                onChange={(next) => void updateTask(task.id, { status: next })}
              />
            </div>
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">Importance</span>
              <ImportanceSelect
                value={task.importance}
                ariaLabel={`Change importance for ${task.title}`}
                onChange={(next) => void updateTask(task.id, { importance: next })}
              />
            </div>
            <div>
              <label htmlFor="drawer-assignee" className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Assigned To
              </label>
              <select
                id="drawer-assignee"
                value={task.assignedTo}
                onChange={(e) => void updateTask(task.id, { assignedTo: e.target.value })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-[#101828] dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="drawer-duedate" className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                Due Date
              </label>
              <input
                id="drawer-duedate"
                type="date"
                value={task.dueDate}
                onChange={(e) => void updateTask(task.id, { dueDate: e.target.value })}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-[#101828] dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          {/* Subtasks */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Subtasks &amp; Checklist ({completedSubtasks}/{(task.subtasks || []).length})
              </h3>
            </div>
            {(task.subtasks || []).length > 0 && (
              <ul className="space-y-2">
                {task.subtasks.map((st) => (
                  <li key={st.id} className="flex items-center gap-2.5 text-sm">
                    <button
                      type="button"
                      onClick={() => void handleToggleSubtask(st.id)}
                      aria-label={`Toggle subtask ${st.title}`}
                      className={`shrink-0 ${st.completed ? 'text-[#10B981]' : 'text-slate-300 dark:text-slate-600'}`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <span className={st.completed ? 'line-through text-slate-400 text-xs' : 'text-slate-700 dark:text-slate-200 text-xs'}>
                      {st.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Add checklist item"
                value={subtaskInput}
                onChange={(e) => setSubtaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddSubtask();
                  }
                }}
                placeholder="Add checklist item..."
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleAddSubtask()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Reminders & Quick Snooze */}
          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#6366F1]" />
                Reminders ({(task.reminders || []).length})
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void snoozeTaskReminder(task.id, 10)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#6366F1] px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
                >
                  Snooze 10m
                </button>
                <button
                  type="button"
                  onClick={() => void snoozeTaskReminder(task.id, 60)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#6366F1] px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
                >
                  Snooze 1h
                </button>
              </div>
            </div>
            {(task.reminders || []).length > 0 && (
              <ul className="space-y-1.5">
                {task.reminders.map((rem) => (
                  <li
                    key={rem.id}
                    className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-900/70"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#101828] dark:text-slate-100">{rem.label}</span>
                      <span className="text-slate-500 dark:text-slate-400 ml-2 tabular-nums">
                        {formatDateByPreference(rem.triggerAt, settings.dateFormat, settings.timezone, true)}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete reminder ${rem.label}`}
                      onClick={() =>
                        void updateTask(
                          task.id,
                          { reminders: task.reminders.filter((r) => r.id !== rem.id) },
                          'removed a reminder'
                        )
                      }
                      className="text-slate-400 hover:text-[#EF4444]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Quick reminder preset"
                value={reminderPreset}
                onChange={(e) => setReminderPreset(e.target.value as TaskReminderItem['preset'])}
                className="flex-1 min-w-[140px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              >
                {REMINDER_PRESETS.filter((p) => p.preset !== 'custom').map((p) => (
                  <option key={p.preset} value={p.preset}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Quick reminder recurrence"
                value={reminderRecurrence}
                onChange={(e) => setReminderRecurrence(e.target.value as RepeatRule)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-[#101828] dark:text-slate-100"
              >
                <option value="none">Once</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <button
                type="button"
                onClick={() => void handleAddReminder()}
                className="rounded-lg bg-[#EEF2FF] dark:bg-[#6366F1]/20 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] dark:text-[#A5B4FC] whitespace-nowrap"
              >
                Schedule
              </button>
            </div>
          </div>

          {/* Attachments */}
          <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                Attachments ({(task.attachments || []).length})
              </h3>
              <label className="cursor-pointer text-xs font-semibold text-[#6366F1] hover:underline">
                Upload File
                <input type="file" className="hidden" onChange={handleAttachFile} />
              </label>
            </div>
            {(task.attachments || []).length > 0 && (
              <ul className="space-y-1.5">
                {task.attachments.map((att) => (
                  <li key={att.id} className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-900/70">
                    <a
                      href={att.url}
                      download={att.name}
                      className="font-medium text-[#6366F1] hover:underline truncate"
                    >
                      {att.name}
                    </a>
                    <span className="text-slate-400 tabular-nums shrink-0">
                      {Math.max(1, Math.round(att.size / 1024))} KB
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Comments & Activity Tabs */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 w-fit mb-4" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'comments'}
                onClick={() => setActiveTab('comments')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === 'comments'
                    ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Comments ({taskComments.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'activity'}
                onClick={() => setActiveTab('activity')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  activeTab === 'activity'
                    ? 'bg-white dark:bg-[#101828] text-[#101828] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Activity ({taskActivities.length})
              </button>
            </div>

            {activeTab === 'comments' ? (
              <div className="space-y-4">
                {taskComments.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    No comments yet. Mention teammates with @name to notify them.
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {taskComments.map((c) => (
                      <li key={c.id} className="flex items-start gap-3">
                        <Avatar name={c.authorName} src={c.authorPhoto} size="sm" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#101828] dark:text-slate-100">{c.authorName}</span>
                            <span className="text-slate-400 tabular-nums">
                              {formatDateByPreference(c.createdAt, settings.dateFormat, settings.timezone, true)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {c.body}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Quick @mention insert buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  <span className="text-[11px] text-slate-400 mr-1">Mention:</span>
                  {members.map((m) => (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() =>
                        setCommentBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${m.displayName.split(' ')[0]} `)
                      }
                      className="text-[11px] font-medium text-[#6366F1] hover:underline px-1.5 py-0.5 rounded bg-[#EEF2FF] dark:bg-[#6366F1]/15"
                    >
                      @{m.displayName.split(' ')[0]}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCommentSubmit} className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Write a task comment"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Write an update or @mention a teammate..."
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
                  />
                  <button
                    type="submit"
                    aria-label="Post comment"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Post
                  </button>
                </form>
              </div>
            ) : (
              <ul className="space-y-3">
                {taskActivities.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    Activity history will appear here as this task is updated.
                  </p>
                ) : (
                  taskActivities.map((act) => (
                    <li key={act.id} className="flex items-start gap-3 text-xs">
                      <Avatar name={act.actorName} src={act.actorPhoto} size="xs" />
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong className="text-[#101828] dark:text-slate-100">{act.actorName}</strong> {act.action}
                          {act.oldValue && act.newValue && (
                            <>
                              {' '}from <span className="line-through text-slate-400">{act.oldValue}</span> to{' '}
                              <strong className="text-[#6366F1]">{act.newValue}</strong>
                            </>
                          )}
                        </p>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateByPreference(act.createdAt, settings.dateFormat, settings.timezone, true)}
                        </div>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
