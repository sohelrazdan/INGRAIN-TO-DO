import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckSquare, ListTodo, Moon, Plus, Settings, Sun, User, X } from 'lucide-react';
import { useApp } from './context/AppContext';
import type { NavTab, Task } from './types';
import { AddTaskModal } from './components/AddTaskModal';
import { AgendaView } from './components/AgendaView';
import { BrandMark } from './components/BrandMark';
import { CommentsPanel } from './components/CommentsPanel';
import { LoginView } from './components/LoginView';
import { NotificationDropdown } from './components/NotificationDropdown';
import { ReminderPopover } from './components/ReminderPopover';
import { SettingsView } from './components/SettingsView';
import { TaskTableView } from './components/TaskTableView';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'agenda', label: "Today's Agenda", icon: CalendarCheck },
  { id: 'all', label: 'All Tasks', icon: ListTodo },
  { id: 'mine', label: 'My Tasks', icon: CheckSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const { ready, user, tasks, theme, toggleTheme, toast, dismissToast } = useApp();

  const [activeTab, setActiveTab] = useState<NavTab>('agenda');
  const [showAddModal, setShowAddModal] = useState(false);
  const [commentsTaskId, setCommentsTaskId] = useState<string | null>(null);
  const [reminderTaskId, setReminderTaskId] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);

  const openTaskById = (taskId: string) => {
    if (!taskId) return;
    setActiveTab('all');
    setHighlightedTaskId(taskId);
    window.setTimeout(() => {
      setHighlightedTaskId((curr) => (curr === taskId ? null : curr));
    }, 5000);
  };

  // Always land on Today's Agenda after sign-in and clear modals on logout/account switch
  useEffect(() => {
    setActiveTab('agenda');
    setShowAddModal(false);
    setCommentsTaskId(null);
    setReminderTaskId(null);
    setHighlightedTaskId(null);
  }, [user?.id]);

  // Handle deep-link from push notification click (`/?task=<id>` or SW message)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const taskId = params.get('task');
    if (taskId) {
      openTaskById(taskId);
      const url = new URL(window.location.href);
      url.searchParams.delete('task');
      window.history.replaceState({}, '', url.pathname);
    }

    if ('serviceWorker' in navigator) {
      const onMsg = (event: MessageEvent) => {
        const data = event.data as { type?: string; taskId?: string };
        if (data?.type === 'ITASK_OPEN_TASK' && data.taskId) {
          openTaskById(data.taskId);
        }
      };
      navigator.serviceWorker.addEventListener('message', onMsg);
      return () => navigator.serviceWorker.removeEventListener('message', onMsg);
    }
  }, [user]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
        <BrandMark size="lg" />
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const activeCommentsTask: Task | null = commentsTaskId
    ? tasks.find((t) => t.id === commentsTaskId) || null
    : null;
  const activeReminderTask: Task | null = reminderTaskId
    ? tasks.find((t) => t.id === reminderTaskId) || null
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B1120] text-[#101828] dark:text-slate-100">
      {/* Slim Full-Width Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-13 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('agenda')}
            className="shrink-0 focus:outline-none"
            aria-label="Go to Today's Agenda"
          >
            <BrandMark size="sm" />
          </button>

          {/* Desktop 4-Item Primary Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#4F46E5]/20 dark:text-[#A5B4FC]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Controls: Employee Name, Notification Bell, Theme Toggle, Prominent Add Task Button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 text-xs font-semibold text-[#101828] dark:text-slate-100 max-w-[140px] sm:max-w-[200px]"
            title={`${user.name} (${user.role})`}
          >
            <User className="w-3.5 h-3.5 text-[#4F46E5] dark:text-[#818CF8] shrink-0" />
            <span className="truncate">{user.name}</span>
          </div>

          <NotificationDropdown onOpenTask={openTaskById} />

          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </button>
        </div>
      </header>

      {/* Main Content — Uses Full Screen Width */}
      <main className="flex-1 w-full px-3 sm:px-5 py-4 pb-20 md:pb-6">
        {activeTab === 'agenda' && (
          <AgendaView
            onOpenComments={(task) => setCommentsTaskId(task.id)}
            onOpenReminder={(task) => setReminderTaskId(task.id)}
            onAddTask={() => setShowAddModal(true)}
          />
        )}

        {activeTab === 'all' && (
          <TaskTableView
            mode="all"
            highlightedTaskId={highlightedTaskId}
            onOpenComments={(task) => setCommentsTaskId(task.id)}
            onOpenReminder={(task) => setReminderTaskId(task.id)}
          />
        )}

        {activeTab === 'mine' && (
          <TaskTableView
            mode="mine"
            highlightedTaskId={highlightedTaskId}
            onOpenComments={(task) => setCommentsTaskId(task.id)}
            onOpenReminder={(task) => setReminderTaskId(task.id)}
          />
        )}

        {activeTab === 'settings' && <SettingsView />}
      </main>

      {/* Mobile Floating Add Task Button */}
      <button
        type="button"
        aria-label="Add Task"
        onClick={() => setShowAddModal(true)}
        className="sm:hidden fixed right-4 bottom-18 z-40 w-12 h-12 rounded-full bg-[#4F46E5] text-white shadow-lg flex items-center justify-center hover:bg-[#4338CA] active:scale-95 transition-transform"
      >
        <Plus className="w-5 h-5" />
      </button>

      {/* Mobile Bottom 4-Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                active ? 'text-[#4F46E5] dark:text-[#818CF8]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.id === 'agenda' ? 'Agenda' : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Panels */}
      {showAddModal && <AddTaskModal onClose={() => setShowAddModal(false)} />}
      {activeCommentsTask && (
        <CommentsPanel task={activeCommentsTask} onClose={() => setCommentsTaskId(null)} />
      )}
      {activeReminderTask && (
        <ReminderPopover task={activeReminderTask} onClose={() => setReminderTaskId(null)} />
      )}

      {/* Toast Notice */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#101828] px-3.5 py-2.5 shadow-lg text-xs font-medium text-[#101828] dark:text-slate-100"
        >
          <span>{toast.message}</span>
          <button type="button" onClick={dismissToast} aria-label="Dismiss" className="text-slate-400 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
