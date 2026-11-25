import React from 'react';
import {
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock,
  Minus,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { IMPORTANCE_LEVELS, TASK_STATUSES, type Importance, type TaskStatus } from '../types';

export const IMPORTANCE_STYLES: Record<Importance, { text: string; bg: string; ring: string }> = {
  Urgent: {
    text: 'text-[#DC2626] dark:text-[#FCA5A5]',
    bg: 'bg-[#FEF2F2] dark:bg-[#EF4444]/15',
    ring: 'border-[#EF4444]/25',
  },
  High: {
    text: 'text-[#EA580C] dark:text-[#FDBA74]',
    bg: 'bg-[#FFF7ED] dark:bg-[#F97316]/15',
    ring: 'border-[#F97316]/25',
  },
  Medium: {
    text: 'text-[#D97706] dark:text-[#FCD34D]',
    bg: 'bg-[#FFFBEB] dark:bg-[#F59E0B]/15',
    ring: 'border-[#F59E0B]/25',
  },
  Low: {
    text: 'text-[#2563EB] dark:text-[#93C5FD]',
    bg: 'bg-[#EFF6FF] dark:bg-[#3B82F6]/15',
    ring: 'border-[#3B82F6]/25',
  },
  Normal: {
    text: 'text-slate-600 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800',
    ring: 'border-slate-300 dark:border-slate-700',
  },
};

export const STATUS_STYLES: Record<TaskStatus, { text: string; bg: string; ring: string }> = {
  'Not Started': {
    text: 'text-slate-600 dark:text-slate-300',
    bg: 'bg-slate-100 dark:bg-slate-800',
    ring: 'border-slate-200 dark:border-slate-700',
  },
  Pending: {
    text: 'text-[#D97706] dark:text-[#FCD34D]',
    bg: 'bg-[#FFFBEB] dark:bg-[#F59E0B]/15',
    ring: 'border-[#F59E0B]/25',
  },
  'In Progress': {
    text: 'text-[#4F46E5] dark:text-[#A5B4FC]',
    bg: 'bg-[#EEF2FF] dark:bg-[#6366F1]/18',
    ring: 'border-[#6366F1]/25',
  },
  'On Hold': {
    text: 'text-[#7C3AED] dark:text-[#C4B5FD]',
    bg: 'bg-[#F5F3FF] dark:bg-[#8B5CF6]/15',
    ring: 'border-[#8B5CF6]/25',
  },
  'Awaiting Approval': {
    text: 'text-[#0284C7] dark:text-[#7DD3FC]',
    bg: 'bg-[#F0F9FF] dark:bg-[#0EA5E9]/15',
    ring: 'border-[#0EA5E9]/25',
  },
  Completed: {
    text: 'text-[#059669] dark:text-[#6EE7B7]',
    bg: 'bg-[#ECFDF5] dark:bg-[#10B981]/15',
    ring: 'border-[#10B981]/25',
  },
  Cancelled: {
    text: 'text-[#DC2626] dark:text-[#FCA5A5]',
    bg: 'bg-[#FEF2F2] dark:bg-[#EF4444]/15',
    ring: 'border-[#EF4444]/25',
  },
};

export const ImportanceLabel: React.FC<{ value: Importance }> = ({ value }) => {
  const s = IMPORTANCE_STYLES[value];
  const Icon =
    value === 'Urgent'
      ? AlertOctagon
      : value === 'High'
      ? ArrowUp
      : value === 'Medium'
      ? Minus
      : value === 'Low'
      ? ArrowDown
      : Circle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${s.text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {value}
    </span>
  );
};

export const StatusLabel: React.FC<{ value: TaskStatus }> = ({ value }) => {
  const s = STATUS_STYLES[value];
  const Icon =
    value === 'Completed'
      ? CheckCircle2
      : value === 'Cancelled'
      ? XCircle
      : value === 'On Hold'
      ? PauseCircle
      : value === 'Awaiting Approval'
      ? ShieldAlert
      : value === 'In Progress' || value === 'Pending'
      ? Clock
      : Circle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${s.text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {value}
    </span>
  );
};

export const ImportanceSelect: React.FC<{
  value: Importance;
  onChange: (next: Importance) => void;
  ariaLabel?: string;
  compact?: boolean;
}> = ({ value, onChange, ariaLabel = 'Task importance', compact = false }) => {
  const s = IMPORTANCE_STYLES[value];
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as Importance)}
      className={`rounded-md border font-semibold cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] ${
        s.bg
      } ${s.text} ${s.ring} ${compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'}`}
    >
      {IMPORTANCE_LEVELS.map((lvl) => (
        <option key={lvl} value={lvl} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
          {lvl}
        </option>
      ))}
    </select>
  );
};

export const StatusSelect: React.FC<{
  value: TaskStatus;
  onChange: (next: TaskStatus) => void;
  ariaLabel?: string;
  compact?: boolean;
}> = ({ value, onChange, ariaLabel = 'Task status', compact = false }) => {
  const s = STATUS_STYLES[value];
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as TaskStatus)}
      className={`rounded-md border font-semibold cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] ${
        s.bg
      } ${s.text} ${s.ring} ${compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-xs'}`}
    >
      {TASK_STATUSES.map((st) => (
        <option key={st} value={st} className="bg-white dark:bg-[#101828] text-[#101828] dark:text-slate-100">
          {st}
        </option>
      ))}
    </select>
  );
};
