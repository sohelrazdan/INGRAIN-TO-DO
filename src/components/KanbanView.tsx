import React, { useState } from 'react';
import { Calendar, MessageSquare, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { TASK_STATUSES, type Task, type TaskStatus } from '../types';
import { formatDateByPreference } from '../utils/taskLogic';
import { Avatar } from './Avatar';
import { ImportanceLabel, STATUS_STYLES } from './StatusControls';

interface KanbanViewProps {
  onSelectTask: (task: Task) => void;
  onCreateTask: () => void;
}

export const KanbanView: React.FC<KanbanViewProps> = ({ onSelectTask, onCreateTask }) => {
  const { tasks, projects, members, settings, updateTask } = useWorkspace();
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);

  const activeTasks = tasks.filter((t) => !t.archived);
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const memberMap = new Map(members.map((m) => [m.uid, m]));

  const handleDrop = async (targetStatus: TaskStatus) => {
    setDragOverStatus(null);
    if (!draggedTaskId) return;
    const task = activeTasks.find((t) => t.id === draggedTaskId);
    setDraggedTaskId(null);
    if (task && task.status !== targetStatus) {
      await updateTask(task.id, { status: targetStatus });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">Kanban Board</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Drag and drop tasks across workflow columns or move via quick status selector
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateTask}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Task
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 -mx-1 px-1">
        {TASK_STATUSES.map((status) => {
          const columnTasks = activeTasks.filter((t) => t.status === status);
          const style = STATUS_STYLES[status];
          const isOver = dragOverStatus === status;

          return (
            <section
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStatus(status);
              }}
              onDragLeave={() => setDragOverStatus(null)}
              onDrop={() => void handleDrop(status)}
              aria-label={`${status} column`}
              className={`w-72 shrink-0 rounded-xl border p-3 flex flex-col max-h-[74vh] transition-colors ${
                isOver
                  ? 'border-[#6366F1] bg-[#EEF2FF]/50 dark:bg-[#6366F1]/10'
                  : 'border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/60'
              }`}
            >
              <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-slate-200/80 dark:border-slate-800">
                <h2 className={`text-xs font-bold ${style.text}`}>{status}</h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {columnTasks.length}
                </span>
              </div>

              <div className="space-y-2.5 overflow-y-auto flex-1 pr-0.5">
                {columnTasks.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-8 px-3 text-center text-xs text-slate-400">
                    Drop task here
                  </div>
                ) : (
                  columnTasks.map((task) => {
                    const project = projectMap.get(task.projectId);
                    const member = memberMap.get(task.assignedTo);
                    return (
                      <article
                        key={task.id}
                        draggable
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverStatus(null);
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-3.5 shadow-2xs cursor-grab active:cursor-grabbing hover:border-[#6366F1]/50 transition-colors space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate font-medium" style={project ? { color: project.color } : undefined}>
                            {project?.name || 'General'}
                          </span>
                          <ImportanceLabel value={task.importance} />
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectTask(task)}
                          className="text-left text-sm font-semibold text-[#101828] dark:text-slate-100 hover:text-[#6366F1] leading-snug block w-full"
                        >
                          {task.title}
                        </button>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                          <div className="flex items-center gap-2 tabular-nums">
                            {task.dueDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {formatDateByPreference(task.dueDate, settings.dateFormat, settings.timezone)}
                              </span>
                            )}
                            {task.commentCount > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <MessageSquare className="w-3 h-3" />
                                {task.commentCount}
                              </span>
                            )}
                          </div>
                          <Avatar name={task.assignedToName || 'U'} src={member?.photoURL} size="xs" />
                        </div>

                        {/* Accessible move dropdown for keyboard / touch users */}
                        <select
                          aria-label={`Move "${task.title}" to column`}
                          value={task.status}
                          onChange={(e) => void updateTask(task.id, { status: e.target.value as TaskStatus })}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                        >
                          {TASK_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              Move to: {st}
                            </option>
                          ))}
                        </select>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
