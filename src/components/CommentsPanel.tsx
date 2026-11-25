import React, { useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Task } from '../types';
import { formatDateTimeShort } from '../utils/taskLogic';

interface CommentsPanelProps {
  task: Task;
  onClose: () => void;
}

export const CommentsPanel: React.FC<CommentsPanelProps> = ({ task, onClose }) => {
  const { comments, addComment } = useApp();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const taskComments = comments.filter((c) => c.taskId === task.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    const res = await addComment(task.id, clean);
    setSending(false);
    if (res.ok) setDraft('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
      role="dialog"
      aria-modal="true"
      aria-label={`Comments for ${task.title}`}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#101828] h-full border-l border-slate-200 dark:border-slate-800 shadow-xl flex flex-col">
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] dark:text-[#818CF8]">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Comments · #{task.serialNumber}</span>
            </div>
            <h2 className="text-sm font-bold text-[#101828] dark:text-slate-50 truncate mt-0.5">{task.title}</h2>
          </div>
          <button
            type="button"
            aria-label="Close comments"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {taskComments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
              No comments yet. Add a note below.
            </p>
          ) : (
            taskComments.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/70 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#101828] dark:text-slate-100">{c.authorName}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDateTimeShort(c.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {c.body}
                </p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex gap-2">
          <input
            type="text"
            maxLength={1500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a comment..."
            aria-label="Write a comment"
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </div>
    </div>
  );
};
