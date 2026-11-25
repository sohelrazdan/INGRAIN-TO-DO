import React, { useState } from 'react';
import { Building2, Mail, Plus, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatDateByPreference } from '../utils/taskLogic';
import { Avatar } from './Avatar';

export const TeamView: React.FC = () => {
  const {
    user,
    workspaces,
    activeWorkspace,
    members,
    invitations,
    tasks,
    settings,
    switchWorkspace,
    createWorkspace,
    inviteMember,
    updateMemberRole,
    removeMember,
    revokeInvitation,
  } = useWorkspace();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member');
  const [showNewWs, setShowNewWs] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');

  const currentMember = members.find((m) => m.uid === user?.uid);
  const isWorkspaceAdmin = currentMember?.role === 'admin' || activeWorkspace?.ownerId === user?.uid;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    await inviteMember(inviteEmail, inviteRole);
    setInviteEmail('');
    setInviteRole('member');
  };

  const handleCreateWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    await createWorkspace(wsName, wsDesc);
    setWsName('');
    setWsDesc('');
    setShowNewWs(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-slate-50">
            Team Members &amp; Workspaces
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {activeWorkspace?.name} · {members.length} member{members.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewWs(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Workspace
        </button>
      </div>

      {/* Workspaces Switcher Row */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
        <div className="flex items-center gap-2 mb-3">
          <Building2 className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Your Workspaces</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {workspaces.map((ws) => {
            const active = ws.id === activeWorkspace?.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => switchWorkspace(ws.id)}
                className={`text-left rounded-lg border p-3.5 transition-colors ${
                  active
                    ? 'border-[#6366F1] bg-[#EEF2FF]/60 dark:bg-[#6366F1]/15'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#101828] dark:text-slate-100 truncate">{ws.name}</span>
                  {active && <span className="text-[11px] font-semibold text-[#6366F1]">Active</span>}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                  {ws.description || 'Shared workspace'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Invite Team Member Form (Admins Only) */}
      {isWorkspaceAdmin && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5">
          <div className="flex items-center gap-2 mb-3">
            <UserPlus className="w-4 h-4 text-[#6366F1]" />
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100">Invite Team Member</h2>
          </div>
          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                aria-label="Teammate email address"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-[#101828] dark:text-slate-100"
              />
            </div>
            <select
              aria-label="Invited member role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'admin' | 'member')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#101828] dark:text-slate-100"
            >
              <option value="member">Team Member</option>
              <option value="admin">Workspace Admin</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5] whitespace-nowrap"
            >
              Send Invite
            </button>
          </form>
        </section>
      )}

      {/* Active Members Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#6366F1]" />
          <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
            Workspace Directory ({members.length})
          </h2>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {members.map((m) => {
            const assignedCount = tasks.filter((t) => !t.archived && t.assignedTo === m.uid).length;
            const completedCount = tasks.filter(
              (t) => !t.archived && t.assignedTo === m.uid && t.status === 'Completed'
            ).length;
            const isSelf = m.uid === user?.uid;

            return (
              <li key={m.uid} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={m.displayName} src={m.photoURL} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#101828] dark:text-slate-100 truncate">
                      {m.displayName} {isSelf && <span className="text-xs font-normal text-slate-400">(You)</span>}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {m.roleTitle || 'Team Member'} · {completedCount}/{assignedCount} tasks completed
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-12 sm:pl-0 shrink-0">
                  {isWorkspaceAdmin && !isSelf ? (
                    <select
                      aria-label={`Change role for ${m.displayName}`}
                      value={m.role}
                      onChange={(e) => void updateMemberRole(m.uid, e.target.value as 'admin' | 'member')}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-[#101828] dark:text-slate-100"
                    >
                      <option value="admin">Admin</option>
                      <option value="member">Member</option>
                    </select>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 capitalize">
                      <Shield className="w-3.5 h-3.5 text-[#6366F1]" />
                      {m.role}
                    </span>
                  )}

                  {isWorkspaceAdmin && !isSelf && (
                    <button
                      type="button"
                      aria-label={`Remove ${m.displayName}`}
                      onClick={() => void removeMember(m.uid)}
                      className="p-1.5 rounded text-slate-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-[#101828] dark:text-slate-100 tabular-nums">
              Pending Invitations ({invitations.length})
            </h2>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {invitations.map((inv) => (
              <li key={inv.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#101828] dark:text-slate-100">{inv.email}</div>
                  <div className="text-slate-500 dark:text-slate-400 capitalize tabular-nums mt-0.5">
                    Role: {inv.role} · Status: {inv.status} · Sent{' '}
                    {formatDateByPreference(inv.createdAt, settings.dateFormat, settings.timezone)}
                  </div>
                </div>
                {isWorkspaceAdmin && (
                  <button
                    type="button"
                    onClick={() => void revokeInvitation(inv.id)}
                    className="text-xs font-semibold text-[#EF4444] hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* New Workspace Modal */}
      {showNewWs && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-ws-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 id="create-ws-title" className="text-base font-bold text-[#101828] dark:text-slate-50">
                Create Workspace
              </h2>
              <button
                type="button"
                aria-label="Close workspace modal"
                onClick={() => setShowNewWs(false)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWs} className="space-y-4">
              <div>
                <label htmlFor="ws-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Workspace Name *
                </label>
                <input
                  id="ws-name"
                  type="text"
                  required
                  maxLength={100}
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="e.g., Operations & Finance"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ws-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description
                </label>
                <textarea
                  id="ws-desc"
                  rows={2}
                  maxLength={500}
                  value={wsDesc}
                  onChange={(e) => setWsDesc(e.target.value)}
                  placeholder="Team purpose or department..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-[#101828] dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewWs(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]"
                >
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
