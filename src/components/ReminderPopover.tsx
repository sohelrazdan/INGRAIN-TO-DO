import React, { useState } from 'react';
import { Bell, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Task } from '../types';
import { toDateTimeLocalValue } from '../utils/taskLogic';

interface ReminderPopoverProps {
  task: Task;
  onClose: () => void;
}

export const ReminderPopover: React.FC<ReminderPopoverProps> = ({ task, onClose }) => {
  const { updateTask, showToast } = useApp();
  const [value, setValue] = useState(toDateTimeLocalValue(task.reminderAt));
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const iso = value ? new Date(value).toISOString() : '';
    const res = await updateTask(task.id, { reminderAt: iso });
    setSaving(false);
    if (res.ok) {
      showToast(iso ? 'Reminder saved' : 'Reminder cleared', 'success');
      onClose();
    }
  };

  const handleClear = async () => {
    setSaving(true);
    const res = await updateTask(task.id, { reminderAt: '' });
    setSaving(false);
    if (res.ok) {
      showToast('Reminder cleared', 'info');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Set reminder for ${task.title}`}
    >
      <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[#4F46E5] shrink-0" />
            <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50 truncate">Set Reminder</h2>
          </div>
          <button
            type="button"
            aria-label="Close reminder dialog"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate font-medium">
            #{task.serialNumber} · {task.title}
          </p>

          <div>
            <label htmlFor="reminder-dt" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Reminder Date and Time
            </label>
            <input
              id="reminder-dt"
              type="datetime-local"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            {task.reminderAt ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleClear}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
