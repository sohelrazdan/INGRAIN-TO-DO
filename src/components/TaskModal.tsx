import React, { useEffect, useState } from 'react';
import { Bell, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  IMPORTANCE_LEVELS,
  REMINDER_PRESETS,
  TASK_STATUSES,
  type Importance,
  type RepeatRule,
  type Subtask,
  type Task,
  type TaskAttachment,
  type TaskReminderItem,
  type TaskStatus,
} from '../types';
import { computeReminderTriggerTime, formatDateByPreference, toDateYmdInTimezone, validateTaskInput } from '../utils/taskLogic';

interface TaskModalProps {
  open: boolean;
  editingTask?: Task | null;
  defaultProjectId?: string;
  defaultDueDate?: string;
  onClose: () => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  editingTask,
  defaultProjectId = '',
  defaultDueDate = '',
  onClose,
}) => {
  const { user, members, projects, settings, createTask, updateTask, uploadAttachment } = useWorkspace();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [importance, setImportance] = useState<Importance>('Medium');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('17:00');
  const [status, setStatus] = useState<TaskStatus>('Not Started');
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [initialComment, setInitialComment] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [reminders, setReminders] = useState<TaskReminderItem[]>([]);
  const [reminderPreset, setReminderPreset] = useState<TaskReminderItem['preset']>('15m');
  const [reminderRecurrence, setReminderRecurrence] = useState<RepeatRule>('none');
  const [customReminderDateTime, setCustomReminderDateTime] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setProjectId(editingTask.projectId);
      setImportance(editingTask.importance);
      setAssignedTo(editingTask.assignedTo);
      setDueDate(editingTask.dueDate);
      setDueTime(editingTask.dueTime || '17:00');
      setStatus(editingTask.status);
      setRepeat(editingTask.repeat);
      setSubtasks(editingTask.subtasks || []);
      setAttachments(editingTask.attachments || []);
      setReminders(editingTask.reminders || []);
      setInitialComment('');
    } else {
      setTitle('');
      setDescription('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setImportance('Medium');
      setAssignedTo(user?.uid || members[0]?.uid || '');
      setDueDate(defaultDueDate || toDateYmdInTimezone(new Date(), settings.timezone));
      setDueTime('17:00');
      setStatus('Not Started');
      setRepeat('none');
      setSubtasks([]);
      setAttachments([]);
      setReminders([]);
      setInitialComment('');
      setCustomReminderDateTime('');
    }
  }, [open, editingTask, defaultProjectId, defaultDueDate, projects, members, user, settings.timezone]);

  if (!open) return null;

  const handleAddSubtask = () => {
    const clean = newSubtaskTitle.trim();
    if (!clean) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, title: clean.slice(0, 160), completed: false },
    ]);
    setNewSubtaskTitle('');
  };

  const handleAddReminder = () => {
    const presetMeta = REMINDER_PRESETS.find((p) => p.preset === reminderPreset) || REMINDER_PRESETS[2];
    if (reminderPreset === 'custom' && !customReminderDateTime) {
      setError('Choose a custom date and time before adding a custom reminder.');
      return;
    }
    setError('');
    const triggerAt = computeReminderTriggerTime(
      dueDate || toDateYmdInTimezone(new Date(), settings.timezone),
      dueTime || '17:00',
      presetMeta.offsetMinutes,
      customReminderDateTime || undefined
    );
    const id = `rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nextItem: TaskReminderItem = {
      id,
      preset: reminderPreset,
      label: reminderPreset === 'custom' ? 'Custom reminder' : presetMeta.label,
      triggerAt,
      recurrence: reminderRecurrence,
      status: 'scheduled',
      dedupeKey: `${editingTask?.id || 'new'}_${id}_${triggerAt}`,
    };
    setReminders((prev) => [...prev.slice(0, 9), nextItem]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: TaskAttachment[] = [];
      for (const f of files.slice(0, 5)) {
        uploaded.push(await uploadAttachment(f));
      }
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 20));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateTaskInput({ title, description });
    if (!validation.valid) {
      setError(validation.error || 'Please check your task details.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingTask) {
        await updateTask(editingTask.id, {
          title: title.trim(),
          description: description.trim(),
          projectId,
          importance,
          assignedTo,
          dueDate,
          dueTime,
          status,
          repeat,
          subtasks,
          attachments,
          reminders,
        });
      } else {
        await createTask({
          title,
          description,
          projectId,
          importance,
          assignedTo,
          dueDate,
          dueTime,
          status,
          repeat,
          subtasks,
          attachments,
          reminders,
          initialComment,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-heading"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] shadow-2xl my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 id="task-modal-heading" className="text-base font-bold text-[#101828] dark:text-slate-50">
              {editingTask ? `Edit Task #${editingTask.serialNumber}` : 'Create New Task'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Created by {editingTask ? editingTask.createdByName : user?.displayName} ·{' '}
              {formatDateByPreference(
                editingTask ? editingTask.createdAt : new Date().toISOString(),
                settings.dateFormat,
                settings.timezone,
                true
              )}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close task modal"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          {error && (
            <div className="rounded-lg border border-[#EF4444]/30 bg-[#FEF2F2] dark:bg-[#EF4444]/10 p-3 text-xs text-[#DC2626] dark:text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="task-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Task Name *
            </label>
            <input
              id="task-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Finalize Q4 architecture review"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
            />
          </div>

          <div>
            <label htmlFor="task-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Detailed Description
            </label>
            <textarea
              id="task-desc"
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add deliverables, links, acceptance criteria, or context..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-project" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Project / Category
              </label>
              <select
                id="task-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              >
                <option value="">General</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-assignee" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Assigned To
              </label>
              <select
                id="task-assignee"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.displayName} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-importance" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Importance
              </label>
              <select
                id="task-importance"
                value={importance}
                onChange={(e) => setImportance(e.target.value as Importance)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              >
                {IMPORTANCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Status
              </label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              >
                {TASK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Due Date
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-due-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Due Time
                </label>
                <input
                  id="task-due-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
                />
              </div>

              <div>
                <label htmlFor="task-repeat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Repeat Task
                </label>
                <select
                  id="task-repeat"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as RepeatRule)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
          </div>

          {/* Reminders Section (Multiple Reminders + Recurring) */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#6366F1]" />
                Reminders ({reminders.length})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                aria-label="Reminder timing"
                value={reminderPreset}
                onChange={(e) => setReminderPreset(e.target.value as TaskReminderItem['preset'])}
                className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100"
              >
                {REMINDER_PRESETS.map((p) => (
                  <option key={p.preset} value={p.preset}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Reminder recurrence"
                value={reminderRecurrence}
                onChange={(e) => setReminderRecurrence(e.target.value as RepeatRule)}
                className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100"
              >
                <option value="none">One-time</option>
                <option value="daily">Repeat daily</option>
                <option value="weekly">Repeat weekly</option>
                <option value="monthly">Repeat monthly</option>
              </select>
              <button
                type="button"
                onClick={handleAddReminder}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-[#EEF2FF] dark:bg-[#6366F1]/20 px-3 py-2 text-xs font-semibold text-[#4F46E5] dark:text-[#A5B4FC] hover:bg-[#E0E7FF] dark:hover:bg-[#6366F1]/30 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Reminder
              </button>
            </div>

            {reminderPreset === 'custom' && (
              <input
                type="datetime-local"
                aria-label="Custom reminder date and time"
                value={customReminderDateTime}
                onChange={(e) => setCustomReminderDateTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100 tabular-nums"
              />
            )}

            {reminders.length > 0 && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {reminders.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-[#101828] dark:text-slate-100">{r.label}</span>
                      <span className="text-slate-500 dark:text-slate-400 ml-2 tabular-nums">
                        {formatDateByPreference(r.triggerAt, settings.dateFormat, settings.timezone, true)}
                      </span>
                      {r.recurrence !== 'none' && (
                        <span className="text-[#6366F1] ml-2">· {r.recurrence}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove reminder ${r.label}`}
                      onClick={() => setReminders((prev) => prev.filter((item) => item.id !== r.id))}
                      className="text-slate-400 hover:text-[#EF4444] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Subtasks / Checklists */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Subtasks &amp; Checklist ({subtasks.length})
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="New subtask title"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Add a checklist step..."
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Add Step
              </button>
            </div>
            {subtasks.length > 0 && (
              <ul className="space-y-1.5">
                {subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-900/60 px-3 py-1.5 text-xs"
                  >
                    <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={st.completed}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((item) => (item.id === st.id ? { ...item, completed: !item.completed } : item))
                          )
                        }
                        className="rounded border-slate-300 text-[#6366F1] focus:ring-[#6366F1]"
                      />
                      <span className={st.completed ? 'line-through text-slate-400 truncate' : 'text-slate-700 dark:text-slate-200 truncate'}>
                        {st.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove subtask ${st.title}`}
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                      className="text-slate-400 hover:text-[#EF4444] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* File Attachments */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                File Attachments ({attachments.length})
              </span>
              <label className="cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                {uploading ? 'Uploading...' : 'Attach Files'}
                <input type="file" multiple className="hidden" onChange={handleFileChange} />
              </label>
            </div>
            {attachments.length > 0 && (
              <ul className="space-y-1.5">
                {attachments.map((att) => (
                  <li key={att.id} className="flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-slate-900/60">
                    <span className="truncate text-slate-700 dark:text-slate-200">{att.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove attachment ${att.name}`}
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      className="text-slate-400 hover:text-[#EF4444]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {!editingTask && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <label htmlFor="task-initial-comment" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Initial Comment (supports @name mentions)
              </label>
              <input
                id="task-initial-comment"
                type="text"
                value={initialComment}
                onChange={(e) => setInitialComment(e.target.value)}
                placeholder="Optional kickoff note for the team..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
              />
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="rounded-lg bg-[#6366F1] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] transition-colors disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
