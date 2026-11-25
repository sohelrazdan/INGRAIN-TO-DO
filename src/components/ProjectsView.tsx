import React, { useState } from 'react';
import { Calendar, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { computeProjectStats, formatDateByPreference } from '../utils/taskLogic';
import { Avatar } from './Avatar';

interface ProjectsViewProps {
  onOpenProjectTasks: (projectId: string) => void;
}

const PROJECT_COLORS = ['#6366F1', '#10B981', '#F59E0B', '#EF4444', '#0EA5E9', '#8B5CF6', '#101828'];

export const ProjectsView: React.FC<ProjectsViewProps> = ({ onOpenProjectTasks }) => {
  const { projects, tasks, members, settings, createProject, deleteProject } = useWorkspace();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#6366F1');
  const [deadline, setDeadline] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createProject({ name, description, color, deadline });
    setName('');
    setDescription('');
    setColor('#6366F1');
    setDeadline('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Projects &amp; Categories
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {projects.length} active project{projects.length === 1 ? '' : 's'} in workspace
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] py-14 text-center">
          <FolderKanban className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#101828] dark:text-slate-100">No projects created yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Organize tasks by department, release milestone, or client engagement.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((proj) => {
            const stats = computeProjectStats(proj, tasks);
            return (
              <article
                key={proj.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 flex flex-col justify-between gap-4 hover:border-[#6366F1]/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: proj.color }}
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        onClick={() => onOpenProjectTasks(proj.id)}
                        className="text-left text-base font-bold text-[#101828] dark:text-slate-50 hover:text-[#6366F1] truncate"
                      >
                        {proj.name}
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete project ${proj.name}`}
                      onClick={() => void deleteProject(proj.id)}
                      className="p-1.5 rounded text-slate-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                    {proj.description || 'No project summary added.'}
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {stats.completed} / {stats.total} tasks completed
                      </span>
                      <span className="font-bold text-[#101828] dark:text-slate-100">{stats.progress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${stats.progress}%`, backgroundColor: proj.color }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex -space-x-1.5">
                      {members.slice(0, 4).map((m) => (
                        <Avatar key={m.uid} name={m.displayName} src={m.photoURL} size="xs" />
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {proj.deadline && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDateByPreference(proj.deadline, settings.dateFormat, settings.timezone)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenProjectTasks(proj.id)}
                        className="font-semibold text-[#6366F1] hover:underline"
                      >
                        View Tasks
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 id="create-project-title" className="text-base font-bold text-[#101828] dark:text-slate-50">
                Create Project
              </h2>
              <button
                type="button"
                aria-label="Close create project modal"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="proj-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Project Name *
                </label>
                <input
                  id="proj-name"
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Q1 Infrastructure Upgrade"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="proj-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description
                </label>
                <textarea
                  id="proj-desc"
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Scope and deliverables..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Project Colour
                </span>
                <div className="flex items-center gap-2">
                  {PROJECT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select color ${hex}`}
                      onClick={() => setColor(hex)}
                      className={`w-7 h-7 rounded-lg transition-transform ${
                        color === hex ? 'ring-2 ring-offset-2 ring-[#6366F1] scale-105' : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="proj-deadline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Project Deadline
                </label>
                <input
                  id="proj-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100 tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
